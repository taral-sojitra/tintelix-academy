import { describe, expect, it } from "vitest";
import { createShell } from "./shell";

const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");

describe("the laptop and the network", () => {
  it("starts a laptop that knows the server by name", () => {
    const laptop = createShell({ machine: "laptop" });
    expect(laptop.machine).toBe("laptop");
    expect(laptop.prompt()).toBe("dev@laptop:~$ ");
    const ls = laptop.run("ls -l ~/.ssh").stdout.split("\n");
    expect(ls[0]).toBe("total 12");
    expect(ls.slice(1, 4).map((l) => [l.slice(0, 10), l.split(" ").at(-1)])).toEqual([
      ["-rw-------", "id_ed25519"],
      ["-rw-r--r--", "id_ed25519.pub"],
      ["-rw-r--r--", "known_hosts"],
    ]);
    expect(laptop.run("ls -ld ~/.ssh").stdout.slice(0, 10)).toBe("drwx------");
    expect(laptop.run("cat /etc/hosts").stdout).toBe(lines("127.0.0.1 localhost", "127.0.1.1 laptop", "198.51.100.24 shop-server"));
    expect(laptop.run("ls ~").stdout).toBe("Downloads  projects\n");
    expect(laptop.run("cat ~/.ssh/known_hosts").stdout.split("\n").filter(Boolean)).toHaveLength(2);
    const server = laptop.reach("shop-server")!;
    expect(server.address).toBe("198.51.100.24");
    expect(server.shell.machine).toBe("server");
    expect(laptop.reach("198.51.100.24")!.shell).toBe(server.shell);
    expect(laptop.reach("api.tintelix.app")!.shell).toBe(server.shell);
    expect(laptop.reach("nosuch")).toBeNull();
    expect(laptop.reach("laptop")!.shell).toBe(laptop);
    const onServer = createShell();
    expect(onServer.reach("shop-server")!.shell).toBe(onServer);
    expect(onServer.reach("localhost")!.shell).toBe(onServer);
  });

  it("keeps the laptop's own processes", () => {
    const ps = createShell({ machine: "laptop" }).run("ps -e -o pid,comm").stdout;
    expect(ps).toContain("gnome-terminal-");
    expect(ps).not.toContain("nginx");
    expect(createShell({ machine: "laptop" }).run("systemctl status nginx").stderr).toContain("could not be found");
  });

  it("puts the laptop's public key in the server's authorized_keys", () => {
    const laptop = createShell({ machine: "laptop" });
    const server = createShell();
    expect(server.run("cat ~/.ssh/authorized_keys").stdout).toBe(laptop.run("cat ~/.ssh/id_ed25519.pub").stdout);
    expect(server.run("ls -ld ~/.ssh").stdout.slice(0, 10)).toBe("drwx------");
    expect(server.run("cat /etc/ssh/sshd_config.d/60-cloudimg-settings.conf").stdout).toBe("PasswordAuthentication no\n");
    expect(server.run("cat /etc/nginx/sites-enabled/shop-api").stdout).toContain("proxy_pass http://127.0.0.1:3000;");
    for (const p of ["ssh", "scp", "ssh-keygen", "ssh-copy-id", "ping", "ss", "curl"]) expect([p, server.run(`ls /usr/bin/${p}`).exit, laptop.run(`ls /usr/bin/${p}`).exit]).toEqual([p, 0, 0]);
    expect(server.run("ls -l /usr/bin/ssh").stdout).toContain(" 846888 ");
  });

  it("names each machine's address with hostname -I", () => {
    expect(createShell().run("hostname -I").stdout).toBe("10.0.1.25 \n");
    expect(createShell({ machine: "laptop" }).run("hostname -I").stdout).toBe("192.168.1.23 \n");
  });

  it("starts a fresh login on the same files", () => {
    const sh = createShell();
    sh.run("x=1; cd /tmp; touch /tmp/kept; alias hi='echo hi'");
    sh.login();
    expect(sh.run('echo "[$x]"; pwd; ls /tmp/kept').stdout).toBe(lines("[]", "/home/dev", "/tmp/kept"));
    expect(sh.run("hi").exit).toBe(127);
    expect(sh.run("type ll").stdout).toContain("aliased");
  });

  it("keeps two machines' clocks together", () => {
    const laptop = createShell({ machine: "laptop" });
    const server = laptop.reach("shop-server")!.shell;
    laptop.run("sleep 90");
    server.syncClock(laptop);
    expect(server.now).toBe(laptop.now);
    server.run("sleep 30");
    laptop.syncClock(server);
    expect(laptop.now).toBe(server.now);
  });
});
