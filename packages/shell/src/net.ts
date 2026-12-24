/**
 * The network as the practice machines see it: the sockets the server's services hold (made from its live
 * processes, so a stopped service stops listening) and how far away other machines are. The numbers are fixed, so
 * every learner sees the same; the spec's "fixed numbers for ping and ss".
 */
import type { Shell } from "./shell";

export interface Socket {
  state: "LISTEN" | "ESTAB";
  recvQ: number;
  sendQ: number;
  local: string;
  localPort: number;
  peer: string;
  peerPort: number | "*";
  users: { name: string; pid: number; fd: number }[];
  /** Who owns the processes: ss -p shows them only to their owner and root. */
  owner: string;
}

/** The TCP sockets open on a machine, listeners first, in the order ss lists them here. */
export function sockets(sh: Shell): Socket[] {
  const procs = [...sh.procs.values()];
  const main = (unit: string, comm: string) => procs.find((p) => p.unit === unit && p.comm === comm && p.ppid === 1);
  const out: Socket[] = [];
  const listen = (local: string, port: number, backlog: number, users: Socket["users"], owner: string) =>
    out.push({ state: "LISTEN", recvQ: 0, sendQ: backlog, local, localPort: port, peer: local.startsWith("[") ? "[::]" : "0.0.0.0", peerPort: "*", users, owner });
  const sshd = main("ssh.service", "sshd");
  const nginx = main("nginx.service", "nginx");
  const node = main("shop-api.service", "node");
  const pg = main("postgresql@16-main.service", "postgres");
  const nginxUsers = (fd: number) => (nginx ? [...procs.filter((p) => p.ppid === nginx.pid && p.comm === "nginx"), nginx].sort((a, b) => b.pid - a.pid).map((p) => ({ name: "nginx", pid: p.pid, fd })) : []);
  if (sshd) listen("0.0.0.0", 22, 128, [{ name: "sshd", pid: sshd.pid, fd: 3 }], "root");
  if (nginx) listen("0.0.0.0", 80, 511, nginxUsers(6), "root");
  if (node) listen("127.0.0.1", 3000, 511, [{ name: "node", pid: node.pid, fd: 19 }], node.user);
  if (pg) listen("127.0.0.1", 5432, 200, [{ name: "postgres", pid: pg.pid, fd: 7 }], "postgres");
  if (sshd) listen("[::]", 22, 128, [{ name: "sshd", pid: sshd.pid, fd: 4 }], "root");
  if (nginx) listen("[::]", 80, 511, nginxUsers(7), "root");
  if (pg) listen("[::1]", 5432, 200, [{ name: "postgres", pid: pg.pid, fd: 6 }], "postgres");
  // dev's own ssh session, the one the laptop opened at 09:55.
  const session = sh.procs.get(1466);
  if (session && sh.procs.get(1402)) out.push({ state: "ESTAB", recvQ: 0, sendQ: 0, local: "10.0.1.25", localPort: 22, peer: "203.0.113.50", peerPort: 51822, users: [{ name: "sshd", pid: 1466, fd: 4 }, { name: "sshd", pid: 1402, fd: 4 }], owner: "dev" });
  return out;
}

/** The port names /etc/services gives, as ss shows them without -n. */
export const SERVICES: Record<number, string> = { 22: "ssh", 80: "http", 443: "https", 5432: "postgresql" };

/**
 * Lays rows out as iproute2's ss does: each column as wide as its widest cell (header included), the address
 * right-aligned before its port. On a terminal the spare width up to 80 is shared out from the last column back,
 * and a column that would pass 80 starts the next screen line.
 */
export function ssLayout(header: string[], rows: string[][], tty: boolean, netid: boolean): string[] {
  const align = netid ? ["L", "L", "L", "L", "R", "L", "R", "L", "L"] : ["L", "L", "L", "R", "L", "R", "L", "L"];
  const delim = netid ? ["", " ", " ", " ", " ", "", " ", "", ""] : ["", " ", " ", " ", "", " ", "", ""];
  const all = [header, ...rows];
  const n = align.length;
  const width: number[] = [];
  let first = true;
  for (let i = 0; i < n; i++) {
    const max = Math.max(...all.map((r) => (r[i] ?? "").length));
    width.push(max ? max + (first ? 0 : delim[i]!.length) : 0);
    if (max) first = false;
  }
  if (tty) {
    const W = 80;
    let eol = -1;
    let len = 0;
    let cols = 0;
    for (let i = 0; i < n; i++) {
      if (!width[i]) continue;
      cols++;
      len += width[i]!;
      const last = width.slice(i + 1).every((w) => !w);
      if (!last && len < W) continue;
      if (len === W) {
        eol = i;
        len = cols = 0;
        continue;
      }
      let c = i;
      if (len > W) {
        len -= width[i]!;
        c = i - 1;
        cols--;
      }
      const pad = W - len;
      const spacing = Math.floor(pad / cols);
      let rem = pad % cols;
      for (let t = c; t > eol; t--) {
        if (!width[t]) continue;
        width[t]! += spacing;
        if (rem) {
          width[t]!++;
          rem--;
        }
      }
      eol = c;
      len = cols = 0;
      i = c;
    }
  }
  return all.map((r) => {
    let line = "";
    let firstCol = true;
    for (let i = 0; i < n; i++) {
      if (!width[i]) continue;
      const d = firstCol ? "" : delim[i]!;
      const w = width[i]! - d.length;
      const cell = r[i] ?? "";
      line += d + (align[i] === "R" ? cell.padStart(w) : cell.padEnd(w));
      firstCol = false;
    }
    return line;
  });
}

/** How a machine answers a ping from `from`: its round trip in ms and TTL, unreachable, or silent. */
export function pingReply(from: Shell, address: string, seq: number): { ms: number; ttl: number } | "unreachable" | "silent" {
  // A fixed wobble from the address and sequence number: the same ping prints the same times every time.
  let h = seq * 2654435761;
  for (const c of address) h = Math.imul(h ^ c.charCodeAt(0), 2246822519) >>> 0;
  const wobble = 0.85 + ((h >>> 0) % 1000) / 1000 * 0.3;
  const own = from.ownAddresses();
  if (address.startsWith("127.") || own.includes(address)) return { ms: 0.035 * wobble, ttl: 64 };
  if (from.machine === "server") {
    if (address === "10.0.1.1") return { ms: 0.31 * wobble, ttl: 64 };
    if (address.startsWith("10.0.1.")) return "unreachable";
    if (address === "1.1.1.1") return { ms: 1.21 * wobble, ttl: 58 };
    if (address.startsWith("10.") || address.startsWith("192.168.") || address.startsWith("172.16.")) return "silent";
    return { ms: 12 * wobble, ttl: 52 };
  }
  if (address === "192.168.1.1") return { ms: 2.1 * wobble, ttl: 64 };
  if (address.startsWith("192.168.1.")) return "unreachable";
  if (address === "198.51.100.24") return { ms: 18.4 * wobble, ttl: 52 };
  if (address === "1.1.1.1") return { ms: 11.8 * wobble, ttl: 57 };
  if (address.startsWith("10.") || address.startsWith("192.168.") || address.startsWith("172.16.")) return "silent";
  return { ms: 24 * wobble, ttl: 54 };
}

/** The name a reply's address has: /etc/hosts first, then the DNS names this network knows; null when none. */
export function reverseName(sh: Shell, address: string): string | null {
  const hosts = sh.fs.lstat("/etc/hosts")?.content ?? "";
  for (const line of hosts.split("\n")) {
    const [addr, name] = line.replace(/#.*/, "").trim().split(/\s+/);
    if (addr === address && name) return name;
  }
  return address === "1.1.1.1" ? "one.one.one.one" : null;
}
