/**
 * How ssh, scp and ssh-copy-id reach another machine, as OpenSSH 9.6 does it (captured in this session): ~/.ssh/config
 * and -o options (the first value wins), the destination's name and port, the host key checked against hashed
 * known_hosts lines (asking about a new one), and public key login, with the server's sshd taking only keys in the
 * user's ~/.ssh/authorized_keys: Ubuntu's cloud image turns password login off.
 */
import { sha256, utf8 } from "@tintelix/api";
import { question } from "../ask";
import type { CommandContext } from "../commands/types";
import { AbortLine } from "../interp";
import type { Shell } from "../shell";
import { accounts } from "../users";
import { fingerprint, hashHost, hostMatches, HOST_KEY, publicBlob, publicLine, readPrivate, readPublic } from "./keys";

/** Where a connection goes and how, after the command line, -o options and ~/.ssh/config are merged. */
export interface Target {
  user: string;
  /** The name the server is reached by (HostName, or the destination as typed). */
  hostName: string;
  port: number;
  /** Key files named with -i, -o IdentityFile or IdentityFile, ~ expanded. */
  identityFiles: string[];
  identitiesOnly: boolean;
  /** StrictHostKeyChecking: ask (the default), accept-new, no or yes. */
  strict: string;
}

/** The ssh options this practice ssh understands; any other name is "Bad configuration option", as ssh says. */
const KNOWN = new Map(
  ["HostName", "User", "Port", "IdentityFile", "IdentitiesOnly", "StrictHostKeyChecking", "UserKnownHostsFile", "ConnectTimeout", "BatchMode", "LogLevel", "PasswordAuthentication", "PubkeyAuthentication", "ServerAliveInterval", "ForwardAgent", "Compression", "AddKeysToAgent", "RequestTTY", "SendEnv", "HashKnownHosts", "GSSAPIAuthentication", "Include", "Host", "Match"].map((k) => [k.toLowerCase(), k]),
);

/** Reads `Key value` or `Key=value`; null for a line that isn't one. */
function option(line: string): [string, string] | null {
  const m = line.trim().match(/^([A-Za-z]+)(?:\s*=\s*|\s+)(.*)$/);
  return m ? [m[1]!.toLowerCase(), m[2]!.trim().replace(/^"(.*)"$/, "$1")] : null;
}

/** Turns a Host pattern into a test: * and ? wildcards, ! to negate. */
const hostPattern = (pattern: string, host: string) => {
  const neg = pattern.startsWith("!");
  const p = neg ? pattern.slice(1) : pattern;
  const ok = new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`, "i").test(host);
  return neg ? !ok : ok;
};

/** The settings ~/.ssh/config gives `host`: each key from the first Host block that matches and sets it. */
export function readConfig(text: string, host: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let applies = true;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const kv = option(line);
    if (!kv) continue;
    const [key, value] = kv;
    if (key === "host") {
      const pats = value.split(/\s+/);
      applies = pats.some((p) => !p.startsWith("!") && hostPattern(p, host)) && !pats.some((p) => p.startsWith("!") && !hostPattern(p, host));
      continue;
    }
    if (!applies) continue;
    // IdentityFile adds up; every other key keeps its first value.
    if (key === "identityfile") out.set(key, [...(out.get(key) ?? []), value]);
    else if (!out.has(key)) out.set(key, [value]);
  }
  return out;
}

/** -o options, checked as ssh checks them; a bad name prints ssh's error and gives null. */
export function readOptions(ctx: CommandContext, list: string[]): Map<string, string[]> | null {
  const out = new Map<string, string[]>();
  for (const o of list) {
    const kv = option(o);
    if (!kv || !KNOWN.has(kv[0])) {
      ctx.err(`command-line: line 0: Bad configuration option: ${(kv?.[0] ?? o).toLowerCase()}\n`);
      return null;
    }
    if (kv[0] === "identityfile") out.set(kv[0], [...(out.get(kv[0]) ?? []), kv[1]]);
    else if (!out.has(kv[0])) out.set(kv[0], [kv[1]]);
  }
  return out;
}

/**
 * The target a destination names: the command line first (-l, -p, -i, -o), then ~/.ssh/config. `user@host` in the
 * destination wins over -l, as in ssh. Null after printing an error.
 */
export function target(ctx: CommandContext, destination: string, given: { user?: string; port?: string; identity?: string[]; options: Map<string, string[]> }): Target {
  const sh = ctx.shell;
  const at = destination.lastIndexOf("@");
  const typedUser = at >= 0 ? destination.slice(0, at) : undefined;
  const host = (at >= 0 ? destination.slice(at + 1) : destination).toLowerCase();
  const read = sh.fs.read(`${sh.home()}/.ssh/config`, sh.who());
  const config = read.ok ? readConfig(read.content, host) : new Map<string, string[]>();
  const pick = (key: string) => given.options.get(key)?.[0] ?? config.get(key)?.[0];
  const tilde = (p: string) => p.replace(/^~(?=\/|$)/, sh.home()).replace(/%d/g, sh.home()).replace(/%u/g, sh.user);
  const files = [...(given.identity ?? []), ...(given.options.get("identityfile") ?? []), ...(config.get("identityfile") ?? [])].map(tilde);
  return {
    user: typedUser ?? given.user ?? pick("user") ?? sh.user,
    hostName: (pick("hostname") ?? host).replace(/%h/g, host).toLowerCase(),
    port: Number(given.port ?? pick("port") ?? 22),
    identityFiles: files.map((f) => sh.resolve(f)),
    identitiesOnly: /^yes$/i.test(pick("identitiesonly") ?? "no"),
    strict: (pick("stricthostkeychecking") ?? "ask").toLowerCase(),
  };
}

/** The name a host key is filed under: the host, or [host]:port when the port isn't 22. */
const keyName = (t: Target) => (t.port === 22 ? t.hostName : `[${t.hostName}]:${t.port}`);

const UNPROTECTED = (path: string, mode: number) =>
  `@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions 0${(mode & 0o777).toString(8)} for '${path}' are too open.\nIt is required that your private key files are NOT accessible by others.\nThis private key will be ignored.\nLoad key "${path}": bad permissions\n`;

/** Whether the machine's sshd is running: its listener, PID 601 or one systemd started again. */
const sshdRunning = (server: Shell) => [...server.procs.values()].some((p) => p.unit === "ssh.service" && p.comm === "sshd" && p.ppid === 1);

/**
 * Connects to a target and, once in, runs `then` with the server's shell. Prints ssh's errors and returns 255 when it
 * can't; asks about an unknown host key at the prompt and goes on when it's answered.
 */
export function connect(ctx: CommandContext, t: Target, then: (server: Shell) => number, opts: { program: string } = { program: "ssh" }): number {
  const sh = ctx.shell;
  const address = sh.resolveHost(t.hostName);
  if (!address) {
    ctx.err(`ssh: Could not resolve hostname ${t.hostName}: Name or service not known\n`);
    return 255;
  }
  const reached = sh.reach(t.hostName);
  if (reached?.shell === sh) {
    ctx.note(`This practice ssh connects the laptop to the server; you're already on ${sh.host}.`);
    return 255;
  }
  if (!reached) {
    ctx.err(`ssh: connect to host ${t.hostName} port ${t.port}: Connection timed out\n`);
    return 255;
  }
  const server = reached.shell;
  server.syncClock(sh);
  if (t.port !== 22 || !sshdRunning(server)) {
    ctx.err(`ssh: connect to host ${t.hostName} port ${t.port}: Connection refused\n`);
    return 255;
  }
  return checkHostKey(ctx, t, address, () => authenticate(ctx, t, server, then), opts.program);
}

/** Checks the server's host key against ~/.ssh/known_hosts: known goes on, unknown asks (or follows StrictHostKeyChecking). */
function checkHostKey(ctx: CommandContext, t: Target, address: string, go: () => number, program: string): number {
  const sh = ctx.shell;
  const who = sh.who();
  const path = `${sh.home()}/.ssh/known_hosts`;
  const read = sh.fs.read(path, who);
  const lines = read.ok ? read.content.split("\n") : [];
  const hostKey = publicBlob(HOST_KEY.pub);
  const hostLine = publicLine(HOST_KEY).split(" ").slice(0, 2).join(" ");
  const same = (line: string) => {
    const key = readPublic(line.split(" ").slice(1).join(" "));
    return !!key && key.blob.length === hostKey.length && key.blob.every((b, i) => b === hostKey[i]);
  };
  const name = keyName(t);
  if (lines.some((l) => l && hostMatches(l.split(" ")[0]!, name) && same(l))) return go();
  const add = () => {
    if (!sh.fs.lstat(`${sh.home()}/.ssh`)) sh.fs.mkdir(`${sh.home()}/.ssh`, who, sh.now, 0o077);
    const salt = sha256(utf8(`known_hosts ${name} ${lines.length}`)).slice(0, 20);
    const text = read.ok ? read.content : "";
    sh.fs.write(path, `${text}${text && !text.endsWith("\n") ? "\n" : ""}${hashHost(name, salt)} ${hostLine}\n`, who, sh.now, { umask: 0o022 });
    ctx.err(`Warning: Permanently added '${name}' (ED25519) to the list of known hosts.\n`);
  };
  if (t.strict === "accept-new" || t.strict === "no" || t.strict === "off") {
    add();
    return go();
  }
  if (t.strict === "yes") {
    ctx.err(`No ED25519 host key is known for ${name} and you have requested strict checking.\nHost key verification failed.\n`);
    return 255;
  }
  if (!(ctx.tty && sh.interactive() && ctx.stdin === null)) {
    ctx.err("Host key verification failed.\n");
    ctx.note(`${program} asks on the terminal whether to trust a server it hasn't met, and nobody can answer here. Connect once by hand first, or add -o StrictHostKeyChecking=accept-new.`);
    return 255;
  }
  const fp = fingerprint(hostKey);
  const others = lines.map((l, i) => [l, i + 1] as const).filter(([l]) => l && same(l));
  const shown = t.port === 22 ? `${t.hostName} (${address})` : `[${t.hostName}]:${t.port} ([${address}]:${t.port})`;
  ctx.err(`The authenticity of host '${shown}' can't be established.\nED25519 key fingerprint is ${fp}.\n`);
  ctx.err(others.length ? `This host key is known by the following other names/addresses:\n${others.map(([l, n]) => `    ~/.ssh/known_hosts:${n}: ${l.startsWith("|1|") ? "[hashed name]" : l.split(" ")[0]}\n`).join("")}` : "This key is not known by any other names.\n");
  const answer = (line: string | null): number => {
    const a = (line ?? "").trim();
    if (/^yes$/i.test(a) || a === fp) {
      add();
      return go();
    }
    if (line === null || /^no$/i.test(a)) {
      ctx.err("Host key verification failed.\n");
      return 255;
    }
    return question(ctx, program, "Please type 'yes', 'no' or the fingerprint: ", answer, { stream: "err" });
  };
  return question(ctx, program, "Are you sure you want to continue connecting (yes/no/[fingerprint])? ", answer, { stream: "err" });
}

/** The key files ssh offers: those named, or the default ones in ~/.ssh when none named exists. */
function identities(ctx: CommandContext, t: Target): string[] {
  const sh = ctx.shell;
  const named = t.identityFiles.filter((p) => {
    if (sh.fs.lstat(p)) return true;
    ctx.err(`Warning: Identity file ${p} not accessible: No such file or directory.\n`);
    return false;
  });
  if (named.length) return named;
  return ["id_rsa", "id_ecdsa", "id_ecdsa_sk", "id_ed25519", "id_ed25519_sk"].map((n) => `${sh.home()}/.ssh/${n}`).filter((p) => sh.fs.lstat(p));
}

/** Logs in with the first key the server's sshd accepts, or prints ssh's Permission denied. */
function authenticate(ctx: CommandContext, t: Target, server: Shell, then: (server: Shell) => number): number {
  const sh = ctx.shell;
  const who = sh.who();
  const acc = accounts(server.fs);
  const home = acc.home(t.user);
  const owner = acc.who(t.user);
  const allowed: Uint8Array[] = [];
  if (home && owner) {
    const keys = server.fs.read(`${home}/.ssh/authorized_keys`, owner);
    if (keys.ok) for (const l of keys.content.split("\n")) if (readPublic(l)) allowed.push(readPublic(l)!.blob);
  }
  for (const path of identities(ctx, t)) {
    const node = sh.fs.lookup(path, who);
    if (!node.ok) continue;
    if (who.uid !== 0 && node.node.mode & 0o077) {
      ctx.err(UNPROTECTED(path, node.node.mode));
      continue;
    }
    const read = sh.fs.read(path, who);
    if (!read.ok) {
      ctx.err(`Load key "${path}": Permission denied\n`);
      continue;
    }
    const key = readPrivate(read.content);
    if (!key) {
      ctx.err(`Load key "${path}": invalid format\n`);
      continue;
    }
    const blob = publicBlob(key.pub);
    if (allowed.some((a) => a.length === blob.length && a.every((b, i) => b === blob[i]))) return then(server);
  }
  ctx.err(`${t.user}@${t.hostName}: Permission denied (publickey).\n`);
  return 255;
}

/** Stops a line that would open an ssh session in the middle of it: the rest of the line can't wait for the session. */
export function wholeLineOnly(ctx: CommandContext): void {
  const sh = ctx.shell;
  if (sh.wholeLine && sh.funcDepth === 0) return;
  throw new AbortLine("", 1, "ssh opens a session on the server only when it's the whole line here: the rest of the line would wait until you logged out. Run ssh on a line of its own, or give it the command to run: ssh shop-server 'cmd'.");
}
