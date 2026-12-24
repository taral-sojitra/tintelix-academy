import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");

/** The reply times in ping's output, and the rtt line they should give. */
function stats(out: string): { times: number[]; rtt: string } {
  const times = [...out.matchAll(/time=([\d.]+) ms/g)].map((m) => Number(m[1]));
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  const mdev = Math.sqrt(times.reduce((a, b) => a + b * b, 0) / times.length - avg * avg);
  return { times, rtt: `rtt min/avg/max/mdev = ${Math.min(...times).toFixed(3)}/${avg.toFixed(3)}/${Math.max(...times).toFixed(3)}/${mdev.toFixed(3)} ms` };
}

describe("ping", () => {
  it("pings with fixed numbers, as iputils prints them", () => {
    const sh = createShell();
    const r = sh.run("ping -c 3 localhost");
    const out = r.stdout.split("\n");
    expect(out[0]).toBe("PING localhost (127.0.0.1) 56(84) bytes of data.");
    for (let i = 1; i <= 3; i++) expect(out[i]).toMatch(new RegExp(`^64 bytes from localhost \\(127\\.0\\.0\\.1\\): icmp_seq=${i} ttl=64 time=0\\.0[0-9]{2} ms$`));
    expect(out.slice(4)).toEqual(["", "--- localhost ping statistics ---", "3 packets transmitted, 3 received, 0% packet loss, time 2030ms", stats(r.stdout).rtt, ""]);
    expect(r.exit).toBe(0);
    expect(sh.run("ping -c 3 localhost").stdout).toBe(r.stdout);
    const num = sh.run("ping -c 2 1.1.1.1").stdout.split("\n");
    expect(num[0]).toBe("PING 1.1.1.1 (1.1.1.1) 56(84) bytes of data.");
    expect(num[1]).toMatch(/^64 bytes from 1\.1\.1\.1: icmp_seq=1 ttl=58 time=1\.[0-9]{2} ms$/);
    expect(num[5]).toBe("2 packets transmitted, 2 received, 0% packet loss, time 1020ms");
  });

  it("moves the clock a second a packet", () => {
    const sh = createShell();
    const before = sh.now;
    sh.run("ping -c 4 1.1.1.1");
    expect(sh.now - before).toBe(3);
  });

  it("names an address nobody has, a name it can't find and a missing target", () => {
    const sh = createShell();
    const r = sh.run("ping -c 2 10.0.1.99");
    expect(outcome(r)).toEqual([
      lines("PING 10.0.1.99 (10.0.1.99) 56(84) bytes of data.", "From 10.0.1.25 icmp_seq=1 Destination Host Unreachable", "From 10.0.1.25 icmp_seq=2 Destination Host Unreachable", "", "--- 10.0.1.99 ping statistics ---", "2 packets transmitted, 0 received, +2 errors, 100% packet loss, time 1020ms", ""),
      "",
      1,
    ]);
    expect(outcome(sh.run("ping -c 1 nosuch.invalid"))).toEqual(["", "ping: nosuch.invalid: Name or service not known\n", 2]);
    expect(outcome(sh.run("ping"))).toEqual(["", "ping: usage error: Destination address required\n", 1]);
    const q = sh.run("ping -q -c 2 localhost").stdout.split("\n");
    expect([q[0], q[1], q[2]]).toEqual(["PING localhost (127.0.0.1) 56(84) bytes of data.", "", "--- localhost ping statistics ---"]);
  });

  it("stops after 10 replies without -c, as Ctrl+C would", () => {
    const r = createShell().run("ping 1.1.1.1");
    expect(r.stdout.match(/icmp_seq=/g)).toHaveLength(10);
    expect(r.stdout).toContain("ms\n^C\n--- 1.1.1.1 ping statistics ---\n10 packets transmitted, 10 received");
    expect(notes(r)).toBe("ping keeps going until you press Ctrl+C; the practice terminal stopped it after 10 replies, as Ctrl+C would. Give -c to say how many: ping -c 4 host.\n");
  });

  it("reaches the server from the laptop by name, over the internet", () => {
    const out = createShell({ machine: "laptop" }).run("ping -c 1 shop-server").stdout.split("\n");
    expect(out[0]).toBe("PING shop-server (198.51.100.24) 56(84) bytes of data.");
    expect(out[1]).toMatch(/^64 bytes from shop-server \(198\.51\.100\.24\): icmp_seq=1 ttl=52 time=1[0-9]\.[0-9] ms$/);
  });
});

describe("ss", () => {
  const PIPE = [
    "State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess",
    "LISTEN 0      128          0.0.0.0:22        0.0.0.0:*          ",
    "LISTEN 0      511          0.0.0.0:80        0.0.0.0:*          ",
    "LISTEN 0      511        127.0.0.1:3000      0.0.0.0:*          ",
    "LISTEN 0      200        127.0.0.1:5432      0.0.0.0:*          ",
    "LISTEN 0      128             [::]:22           [::]:*          ",
    "LISTEN 0      511             [::]:80           [::]:*          ",
    "LISTEN 0      200            [::1]:5432         [::]:*          ",
  ];

  it("lists listening ports in ss's columns, measured over every row", () => {
    const sh = createShell();
    expect(sh.run("ss -tln | cat").stdout).toBe(lines(...PIPE));
    const tty = sh.run("ss -tln").stdout.split("\n").slice(0, -1);
    expect(tty.every((l) => l.length === 80)).toBe(true);
    expect(tty[0]).toBe("State    Recv-Q   Send-Q     Local Address:Port     Peer Address:Port  Process  ");
    expect(tty[3]).toBe("LISTEN   0        511            127.0.0.1:3000          0.0.0.0:*              ");
  });

  it("names ports without -n, and lists connections without -l", () => {
    const sh = createShell();
    expect(sh.run("ss -tl | cat").stdout.split("\n")[1]).toBe("LISTEN 0      128          0.0.0.0:ssh             0.0.0.0:*          ");
    expect(sh.run("ss -tn | cat").stdout).toBe(lines("State Recv-Q Send-Q Local Address:Port Peer Address:Port Process", "ESTAB 0      0          10.0.1.25:22   203.0.113.50:51822       "));
    const all = sh.run("ss");
    expect(all.stdout.split("\n")[0]).toMatch(/^Netid/);
    expect(notes(all)).toContain("unix sockets");
  });

  it("shows processes to root only, and wraps them past 80 columns at the terminal", () => {
    const sh = createShell();
    expect(sh.run("ss -tlnp | cat").stdout).toBe(lines(...PIPE));
    const root = sh.run("sudo ss -tlnp | cat").stdout.split("\n");
    expect(root[3]).toBe('LISTEN 0      511        127.0.0.1:3000      0.0.0.0:*    users:(("node",pid=812,fd=19))                                              ');
    expect(root[2]).toContain('users:(("nginx",pid=703,fd=6),("nginx",pid=702,fd=6),("nginx",pid=701,fd=6))');
    const tty = sh.run("sudo ss -tlnp").stdout.split("\n").slice(0, -1);
    expect(tty.every((l) => l.length === 160)).toBe(true);
  });

  it("follows the API as it stops and starts (Review Focus 5)", () => {
    const sh = createShell();
    sh.run("sudo systemctl stop shop-api");
    expect(sh.run("ss -tln").stdout).not.toContain(":3000");
    sh.run("sudo systemctl start shop-api");
    expect(sh.run("sudo ss -tlnp | grep 3000").stdout).toContain('users:(("node",pid=2041,fd=19))');
  });

  it("has no UDP listeners, and filters by port", () => {
    const sh = createShell();
    expect(sh.run("ss -uln | cat").stdout).toBe("State Recv-Q Send-Q Local Address:Port Peer Address:PortProcess\n");
    expect(sh.run("ss -tln 'sport = :5432' | cat").stdout.split("\n").filter(Boolean)).toHaveLength(3);
  });
});

describe("netstat", () => {
  it("isn't installed, and points to ss", () => {
    const r = createShell().run("netstat -tlnp");
    expect(outcome(r)).toEqual(["", "bash: netstat: command not found\n", 127]);
    expect(notes(r)).toBe("netstat comes from net-tools, which Ubuntu no longer installs; ss shows the same: ss -tlnp is the old netstat -tlnp.\n");
  });
});

describe("ss -H", () => {
  it("leaves out the header line", () => {
    expect(createShell().run("ss -tlnH | wc -l").stdout).toBe("7\n");
  });
});
