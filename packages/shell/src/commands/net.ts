/**
 * ping (iputils 20240117) and ss (iproute2 6.1.0), worded as they print on Ubuntu 24.04 (captured in this session),
 * with the fixed numbers and sockets in ../net.ts.
 */
import { pingReply, reverseName, SERVICES, sockets, ssLayout, type Socket } from "../net";
import type { Command } from "./types";

const ping: Command = {
  name: "ping",
  summary: "sends echo requests to a host and times each reply",
  spec: {
    flags: { q: "quiet: only the summary", n: "show addresses, not names" },
    values: { c: "how many requests to send, then stop", i: "seconds between requests", W: "seconds to wait for each reply", w: "stop after this many seconds" },
    operand: { label: "host", note: (w) => `the machine to ping: ${w}` },
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    const host = operands[0];
    if (!host) {
      ctx.err("ping: usage error: Destination address required\n");
      return 1;
    }
    const address = sh.resolveHost(host);
    if (!address) {
      ctx.err(`ping: ${host}: Name or service not known\n`);
      return 2;
    }
    const numeric = flags.has("n") || host === address;
    const forever = !values.has("c");
    const count = forever ? 10 : Math.max(1, Number(values.get("c")) || 1);
    const quiet = flags.has("q");
    const from = (addr: string) => {
      if (numeric) return addr;
      const name = reverseName(sh, addr);
      return name ? `${name} (${addr})` : addr;
    };
    let out = `PING ${host} (${address}) 56(84) bytes of data.\n`;
    const times: number[] = [];
    let errors = 0;
    for (let seq = 1; seq <= count; seq++) {
      const reply = pingReply(sh, address, seq);
      if (reply === "unreachable") {
        errors++;
        if (!quiet) out += `From ${sh.ownAddresses()[2]} icmp_seq=${seq} Destination Host Unreachable\n`;
      } else if (reply !== "silent") {
        times.push(reply.ms);
        // iputils' precision: whole ms from 100, one decimal from 10, two from 1, three below.
        const shown = reply.ms >= 100 ? reply.ms.toFixed(0) : reply.ms >= 10 ? reply.ms.toFixed(1) : reply.ms >= 1 ? reply.ms.toFixed(2) : reply.ms.toFixed(3);
        if (!quiet) out += `64 bytes from ${from(address)}: icmp_seq=${seq} ttl=${reply.ttl} time=${shown} ms\n`;
      }
    }
    sh.advance(count - 1);
    if (forever && ctx.tty) out += "^C\n";
    else out += "\n";
    const loss = Math.round(((count - times.length) / count) * 100);
    out += `--- ${host} ping statistics ---\n${count} packets transmitted, ${times.length} received, ${errors ? `+${errors} errors, ` : ""}${loss}% packet loss, time ${(count - 1) * 1000 + 10 * count}ms\n`;
    if (times.length) {
      // Each time as printed: the summary works from the same rounded values.
      const shownTimes = [...out.matchAll(/time=([\d.]+) ms/g)].map((m) => Number(m[1]));
      const used = shownTimes.length ? shownTimes : times;
      const avg = used.reduce((a, b) => a + b, 0) / used.length;
      const mdev = Math.sqrt(Math.max(0, used.reduce((a, b) => a + b * b, 0) / used.length - avg * avg));
      out += `rtt min/avg/max/mdev = ${Math.min(...used).toFixed(3)}/${avg.toFixed(3)}/${Math.max(...used).toFixed(3)}/${mdev.toFixed(3)} ms\n`;
    } else out += "\n";
    ctx.out(out);
    if (forever) ctx.note("ping keeps going until you press Ctrl+C; the practice terminal stopped it after 10 replies, as Ctrl+C would. Give -c to say how many: ping -c 4 host.");
    return times.length ? 0 : 1;
  },
};

/** A socket's address cell, with the colon its port follows. */
const addr = (a: string) => `${a}:`;

const ss: Command = {
  name: "ss",
  summary: "lists network sockets: the ports programs listen on and the connections open",
  spec: {
    flags: { t: "TCP sockets", u: "UDP sockets", l: "listening sockets only", a: "listening and connected sockets", n: "port numbers, not service names", p: "the process using each socket", s: "a summary of socket counts", x: "unix sockets", H: "no header line" },
    long: { "no-header": "H", tcp: "t", udp: "u", listening: "l", all: "a", numeric: "n", processes: "p" },
    operand: { label: "filter", note: () => "a filter: sport = :3000 keeps sockets on local port 3000" },
  },
  run(ctx, flags, operands) {
    const sh = ctx.shell;
    if (flags.has("s")) {
      ctx.note("ss -s counts every socket the kernel keeps, which this practice server doesn't track; ss -tan lists the TCP ones.");
      return 0;
    }
    const types = ["t", "u", "x"].filter((f) => flags.has(f));
    const netid = types.length !== 1;
    const tcp = !types.length || types.includes("t");
    let list = tcp ? sockets(sh) : [];
    list = list.filter((s) => (flags.has("a") ? true : flags.has("l") ? s.state === "LISTEN" : s.state !== "LISTEN"));
    const filter = operands.join(" ").match(/^\(?\s*([sd])port\s*(?:=|==|eq)?\s*:(\w+)\s*\)?$/);
    if (operands.length && !filter) {
      ctx.note("This practice ss reads one filter, on a port: ss -tln 'sport = :3000'.");
      return 1;
    }
    if (filter) {
      const want = filter[2]!;
      list = list.filter((s) => {
        const port = filter[1] === "s" ? s.localPort : s.peerPort;
        return String(port) === want || SERVICES[port as number] === want;
      });
    }
    const port = (p: number | "*") => (p === "*" || flags.has("n") ? String(p) : (SERVICES[p] ?? String(p)));
    const me = sh.who();
    const users = (s: Socket) => (flags.has("p") && (me.uid === 0 || s.owner === sh.user) ? ` users:(${s.users.map((u) => `("${u.name}",pid=${u.pid},fd=${u.fd})`).join(",")})` : "");
    const header = ["State", "Recv-Q", "Send-Q", "Local Address:", "Port", "Peer Address:", "Port", "Process"];
    const rows = list.map((s) => [s.state, String(s.recvQ), String(s.sendQ), addr(s.local), port(s.localPort), addr(s.peer), port(s.peerPort), users(s)]);
    const lines = ssLayout(netid ? ["Netid", ...header] : header, netid ? rows.map((r) => ["tcp", ...r]) : rows, ctx.tty, netid);
    ctx.out((flags.has("H") ? lines.slice(1) : lines).map((l) => `${l}\n`).join(""));
    if (!types.length) ctx.note("A real server lists dozens of unix sockets here too (programs talking on the same machine); ss -t keeps to TCP.");
    return 0;
  },
};

export const NET: Command[] = [ping, ss];
