/**
 * OpenSSH's client tools on the practice machines, worded as OpenSSH_9.6p1 Ubuntu-3ubuntu13.20 prints them (captured
 * in this session): ssh-keygen here; ssh, scp and ssh-copy-id with the connection rules in ../ssh/client.ts.
 */
import { question } from "../ask";
import { connect, readOptions, target, wholeLineOnly, type Target } from "../ssh/client";
import { strftime } from "./time";
import { fingerprint, fingerprintDigest, hostMatches, keyFiles, publicBlob, publicLine, randomart, readPrivate, readPublic } from "../ssh/keys";
import type { Shell } from "../shell";
import { accounts } from "../users";
import { ERROR_TEXT } from "./basic";
import type { Command, CommandContext } from "./types";

/** The absolute, tidied path of a file a tool was given: ./deploy and ~/.ssh//deploy are both /home/dev/.ssh/deploy. */
const abs = (sh: Shell, path: string) => sh.fs.normalize(sh.cwd, path.replace(/^~(?=\/|$)/, sh.home()));

/** ssh-keygen -l's line for a public key blob and comment. */
const listLine = (blob: Uint8Array, comment: string) => `256 ${fingerprint(blob)} ${comment} (ED25519)\n`;

/** The blob a key file holds: a private key's public half, or the first line of a public key file. */
function keysIn(text: string): { blob: Uint8Array; comment: string }[] {
  const priv = readPrivate(text);
  if (priv) return [{ blob: publicBlob(priv.pub), comment: priv.comment }];
  return text
    .split("\n")
    .map((l) => readPublic(l))
    .filter((k): k is { blob: Uint8Array; comment: string } => !!k);
}

const sshKeygen: Command = {
  name: "ssh-keygen",
  summary: "makes a key pair for ssh, and reads or lists keys",
  spec: {
    flags: { q: "say nothing but errors", l: "show the fingerprint of the key in the file", y: "print the public key a private key file holds" },
    values: { t: "the type of key to make", f: "the file to write or read the key in", N: "the passphrase ('' for none)", C: "a comment saved with the key (yours@your-machine by default)", R: "the host to forget from ~/.ssh/known_hosts", b: "the number of bits in the key" },
    operand: { label: "argument" },
  },
  run(ctx, flags, _operands, values) {
    const sh = ctx.shell;
    const who = sh.who();
    const ssh = `${sh.home()}/.ssh`;
    if (values.has("R")) return forget(ctx, values.get("R")!);
    if (flags.has("l") || flags.has("y")) {
      const file = values.get("f");
      if (!file) {
        ctx.err("ssh-keygen: -f is needed to say which key file\n");
        return 255;
      }
      const read = sh.fs.read(abs(sh, file), who);
      if (!read.ok) {
        ctx.err(`ssh-keygen: ${file}: ${ERROR_TEXT[read.error.code]}\n`);
        return 255;
      }
      if (flags.has("y")) {
        const key = readPrivate(read.content);
        if (!key) {
          ctx.err(`Load key "${file}": invalid format\n`);
          return 255;
        }
        ctx.out(publicLine(key));
        return 0;
      }
      const keys = keysIn(read.content);
      if (!keys.length) {
        ctx.err(`${file} is not a public key file.\n`);
        return 255;
      }
      ctx.out(keys.map((k) => listLine(k.blob, k.comment)).join(""));
      return 0;
    }
    const type = values.get("t") ?? "ed25519";
    if (type !== "ed25519") {
      if (["rsa", "ecdsa", "ecdsa-sk", "ed25519-sk", "dsa"].includes(type)) {
        ctx.note("This practice ssh-keygen makes ed25519 keys only, the type OpenSSH makes by default: ssh-keygen -t ed25519.");
        return 1;
      }
      ctx.err(`unknown key type ${type}\n`);
      return 255;
    }
    const quiet = flags.has("q");
    const say = (text: string) => {
      if (!quiet) ctx.out(text);
    };
    // ssh-keygen makes ~/.ssh first, whichever file it writes.
    if (!sh.fs.lstat(ssh)) {
      sh.fs.mkdir(ssh, who, sh.now, 0o077);
      say(`Created directory '${ssh}'.\n`);
    }
    say("Generating public/private ed25519 key pair.\n");
    const comment = values.get("C") ?? `${sh.user}@${sh.host}`;
    const write = (path: string): number => {
      const where = abs(sh, path);
      const files = keyFiles(sh.host, where, comment);
      const priv = sh.fs.write(where, files.priv, who, sh.now, { umask: 0o177 });
      if (!priv.ok) {
        ctx.err(`Saving key "${path}" failed: ${ERROR_TEXT[priv.error.code]}\n`);
        return 255;
      }
      sh.fs.chmod(where, who, 0o600);
      sh.fs.write(`${where}.pub`, files.pub, who, sh.now, { umask: 0o133 });
      sh.fs.chmod(`${where}.pub`, who, 0o644);
      if (!quiet) {
        const blob = keysIn(files.pub)[0]!.blob;
        say(`Your identification has been saved in ${path}\nYour public key has been saved in ${path}.pub\nThe key fingerprint is:\n${fingerprint(blob)} ${comment}\nThe key's randomart image is:\n`);
        say(`${randomart(fingerprintDigest(blob)).join("\n")}\n`);
      }
      return 0;
    };
    // After the file: the passphrase, unless -N gave it. A typed one isn't kept by this practice tool.
    const passphrase = (path: string): number => {
      if (values.has("N")) return values.get("N") === "" ? write(path) : refuse();
      return question(
        ctx,
        "ssh-keygen",
        "Enter passphrase (empty for no passphrase): ",
        (first) => {
          if (first) return refuse();
          return question(ctx, "ssh-keygen", "Enter same passphrase again: ", (again) => (again ? refuse() : write(path)), { secret: true });
        },
        { secret: true },
      );
    };
    const refuse = () => {
      ctx.note("This practice ssh-keygen keeps no passphrases: press Enter for none, or use -N ''. On your own laptop a passphrase protects the key if the laptop is stolen, and ssh-agent saves you typing it each time.");
      return 1;
    };
    const chosen = (path: string): number => {
      if (!sh.fs.lstat(abs(sh, path))) return passphrase(path);
      ctx.out(`${path} already exists.\n`);
      return question(ctx, "ssh-keygen", "Overwrite (y/n)? ", (yes) => (yes !== null && /^y/i.test(yes.trim()) ? passphrase(path) : 1));
    };
    const file = values.get("f");
    if (file !== undefined) return chosen(file);
    const fallback = `${ssh}/id_ed25519`;
    return question(ctx, "ssh-keygen", `Enter file in which to save the key (${fallback}): `, (typed) => chosen(typed?.trim() ? typed.trim() : fallback));
  },
};

/** ssh-keygen -R: removes a host's lines from ~/.ssh/known_hosts, keeping the old file as known_hosts.old. */
function forget(ctx: CommandContext, host: string): number {
  const sh = ctx.shell;
  const who = sh.who();
  const path = `${sh.home()}/.ssh/known_hosts`;
  const read = sh.fs.read(path, who);
  const text = read.ok ? read.content : "";
  const kept: string[] = [];
  const found: number[] = [];
  text.split("\n").forEach((line, i) => {
    if (!line) return;
    const names = line.split(" ")[0] ?? "";
    if (hostMatches(names, host)) found.push(i + 1);
    else kept.push(line);
  });
  if (!found.length) {
    ctx.out(`Host ${host} not found in ${path}\n`);
    return 0;
  }
  ctx.out(found.map((n) => `# Host ${host} found: line ${n}\n`).join(""));
  sh.fs.write(`${path}.old`, text, who, sh.now, { umask: 0o022 });
  sh.fs.write(path, kept.map((l) => `${l}\n`).join(""), who, sh.now, { umask: 0o022 });
  ctx.out(`${path} updated.\nOriginal contents retained as ${path}.old\n`);
  return 0;
}

const USAGE = `usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]
           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]
           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]
           [-J destination] [-L address] [-l login_name] [-m mac_spec]
           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]
           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]
           destination [command [argument ...]]
       ssh [-Q query_option]
`;

/** The message of the day a 24.04 cloud server shows at an interactive login, with the time it is there. */
function motd(server: Shell): string {
  const when = strftime("%a %b %e %H:%M:%S UTC %Y", server.now);
  return [
    "Welcome to Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-1018-aws x86_64)",
    "",
    " * Documentation:  https://help.ubuntu.com",
    " * Management:     https://landscape.canonical.com",
    " * Support:        https://ubuntu.com/pro",
    "",
    ` System information as of ${when}`,
    "",
    "  System load:  0.08              Processes:             118",
    "  Usage of /:   23.4% of 28.89GB   Users logged in:       1",
    "  Memory usage: 31%               IPv4 address for ens5: 10.0.1.25",
    "  Swap usage:   0%",
    "",
    "Last login: Sat Oct 31 18:02:44 2026 from 203.0.113.50",
    "",
  ].join("\n");
}

/** A context for running a command on the server whose output and errors reach this terminal. */
export function remoteContext(ctx: CommandContext, server: Shell, tty: boolean): CommandContext {
  return { shell: server, stdin: ctx.stdin, input: ctx.input ?? null, out: (t) => ctx.out(t), err: (t) => ctx.err(t), note: (t) => ctx.note(t), mark: (t) => ctx.out(t), tty, page: (_n, t) => ctx.out(t) };
}

/** Runs `bash -c command` on the server after a fresh login, as sshd does for ssh host command. */
export function runRemote(ctx: CommandContext, server: Shell, command: string, tty = false, user?: string): number {
  const sh = ctx.shell;
  server.login(user);
  const status = server.runProgram(["bash", "-c", command], remoteContext(ctx, server, tty)) ?? 127;
  sh.syncClock(server);
  return status;
}

const ssh: Command = {
  name: "ssh",
  summary: "logs in to another machine, or runs one command there",
  spec: {
    flags: { q: "quiet: no warnings", t: "give the command a terminal", T: "no terminal", v: "print debugging lines", A: "forward your ssh agent", X: "forward X11", C: "compress" },
    values: { i: "the private key file to log in with", p: "the port sshd listens on (22)", l: "the user to log in as", o: "an option, as in ~/.ssh/config: Key=value", F: "a config file other than ~/.ssh/config" },
    repeat: ["o", "i"],
    permute: false,
    operand: { label: "destination", note: (w, _c, i) => (i === 0 ? `the machine to reach: [user@]host (${w})` : "the command to run there") },
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    if (!operands.length) {
      ctx.err(USAGE);
      return 255;
    }
    for (const f of ["v", "A", "X"]) if (flags.has(f)) ctx.note(`This practice ssh ignores -${f}.`);
    const options = readOptions(ctx, values.get("o")?.split("\n") ?? []);
    if (!options) return 255;
    const t: Target = target(ctx, operands[0]!, { user: values.get("l"), port: values.get("p"), identity: values.get("i")?.split("\n"), options });
    const command = operands.slice(1).join(" ");
    if (!command && ctx.stdin === null) wholeLineOnly(ctx);
    return connect(ctx, t, (server) => {
      if (command) return runRemote(ctx, server, command, flags.has("t"), t.user);
      if (ctx.stdin !== null) {
        // Commands piped in run there one after another, with no terminal.
        ctx.err("Pseudo-terminal will not be allocated because stdin is not a terminal.\n");
        return runRemote(ctx, server, ctx.stdin, false, t.user);
      }
      server.login(t.user);
      server.sshSession = true;
      ctx.out(motd(server));
      sh.remote = { shell: server, host: t.hostName };
      return 0;
    });
  },
};

// ---- scp -----------------------------------------------------------------------------------------------------------

const SCP_USAGE = `usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]
           [-i identity_file] [-J destination] [-l limit] [-o ssh_option]
           [-P port] [-S program] [-X sftp_option] source ... target
`;

/** OpenSSH's progress meter sizes: four digits, then a unit once the number reaches 10000. */
function meterSize(bytes: number): string {
  const units = " KMGT";
  let i = 0;
  for (; bytes >= 10000 && i < 4; i++) bytes = Math.floor((bytes + 512) / 1024);
  return `${String(bytes).padStart(4)}${units[i]}${i ? "B" : " "}`;
}

/** OpenSSH's progress meter rate, one decimal and a unit. */
function meterRate(bytes: number): string {
  const units = " KMGT";
  let b = bytes * 100;
  let i = 0;
  for (; b >= 100 * 1000 && i < 4; i++) b = Math.floor((b + 512) / 1024);
  if (i === 0) {
    i++;
    b = Math.floor((b + 512) / 1024);
  }
  return `${String(Math.floor((b + 5) / 100)).padStart(3)}.${Math.floor((b + 5) / 10) % 10}${units[i]}${i ? "B" : " "}`;
}

/** The line scp's meter ends on for one file, on an 80-column terminal. The rate is a fixed figure. */
const meterLine = (name: string, size: number) => `${name.padEnd(45)} 100% ${meterSize(size)} ${meterRate(655360)}/s   00:00    \n`;

/** One side of a copy: a machine, the user on it and an absolute path. */
interface Side {
  shell: Shell;
  who: ReturnType<Shell["who"]>;
  path: string;
  /** The path as typed, for scp's messages. */
  shown: string;
}

/** `[user@]host:path`, when the word has a colon before any slash. */
function remoteSpec(word: string): { dest: string; path: string } | null {
  const colon = word.indexOf(":");
  if (colon <= 0) return null;
  const slash = word.indexOf("/");
  if (slash >= 0 && slash < colon) return null;
  return { dest: word.slice(0, colon), path: word.slice(colon + 1) };
}

/** A path on the server as sftp reads it: relative to the user's home, with ~ meaning home. */
const remotePath = (server: Shell, path: string) => {
  const home = server.home();
  const p = path.replace(/^~(?=\/|$)/, home);
  return p.startsWith("/") ? p : `${home}/${p || "."}`.replace(/\/\.$/, "");
};

/** Copies `from` to `to` (a file, or with recursive a folder and all inside); prints the meter for each file. */
function copy(ctx: CommandContext, from: Side, to: Side, recursive: boolean, upload: boolean): number {
  const found = from.shell.fs.lookup(from.path, from.who);
  if (!found.ok) {
    if (upload) {
      ctx.err(`scp: stat local "${from.shown}": ${ERROR_TEXT[found.error.code]}\n`);
      return 255;
    }
    ctx.err(`scp: ${from.shown}: ${ERROR_TEXT[found.error.code]}\n`);
    return 1;
  }
  const name = from.path.slice(from.path.lastIndexOf("/") + 1);
  const target = to.shell.fs.lookup(to.path, to.who);
  const dest = target.ok && target.node.kind === "dir" ? `${to.path.replace(/\/$/, "")}/${name}` : to.path;
  const failed = (why: string) => {
    ctx.err(`scp: ${why}\n${upload ? `scp: failed to upload file ${from.shown} to ${to.shown}\n` : ""}`);
    return 1;
  };
  if (found.node.kind === "dir") {
    if (!recursive) return failed(upload ? `local "${from.shown}" is not a regular file` : `download ${from.shown}: not a regular file`);
    if (!to.shell.fs.lstat(dest)) {
      const made = to.shell.fs.mkdir(dest, to.who, to.shell.now, 0o022);
      if (!made.ok) return failed(`mkdir ${dest}: ${ERROR_TEXT[made.error.code]}`);
    }
    for (const [child] of [...found.node.children!].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const status = copy(ctx, { ...from, path: `${from.path}/${child}`, shown: `${from.shown}/${child}` }, { ...to, path: dest, shown: dest }, true, upload);
      if (status) return status;
    }
    return 0;
  }
  const read = from.shell.fs.read(from.path, from.who);
  if (!read.ok) return failed(upload ? `open local "${from.shown}": ${ERROR_TEXT[read.error.code]}` : `${from.shown}: ${ERROR_TEXT[read.error.code]}`);
  const fresh = !to.shell.fs.lstat(dest);
  const wrote = to.shell.fs.write(dest, read.content, to.who, to.shell.now, { umask: 0o022 });
  if (!wrote.ok) return failed(upload ? `dest open "${dest}": ${ERROR_TEXT[wrote.error.code]}` : `open local "${dest}": ${ERROR_TEXT[wrote.error.code]}`);
  if (fresh) to.shell.fs.chmod(dest, to.who, found.node.mode & 0o777 & ~0o022);
  if (ctx.tty) ctx.out(meterLine(name, new TextEncoder().encode(read.content).length));
  return 0;
}

const scp: Command = {
  name: "scp",
  summary: "copies files between machines over ssh",
  spec: {
    flags: { r: "copy folders and everything in them", q: "no progress meter", p: "keep the files' times and modes", C: "compress" },
    values: { P: "the port sshd listens on (22)", i: "the private key file to log in with", o: "an ssh option: Key=value" },
    repeat: ["o", "i"],
    operand: { label: "path", note: (w) => (remoteSpec(w) ? `on ${remoteSpec(w)!.dest}: ${remoteSpec(w)!.path || "your home folder there"}` : "on this machine") },
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    if (operands.length < 2) {
      ctx.err(SCP_USAGE);
      return 1;
    }
    const options = readOptions(ctx, values.get("o")?.split("\n") ?? []);
    if (!options) return 255;
    const to = operands.at(-1)!;
    const froms = operands.slice(0, -1);
    const remoteTo = remoteSpec(to);
    const remoteFroms = froms.map(remoteSpec);
    const remote = remoteTo ?? remoteFroms.find((r) => r);
    if (!remote) {
      ctx.note("Both paths are on this machine, so scp would copy as cp does: use cp here.");
      return 1;
    }
    if (remoteTo && remoteFroms.some((r) => r)) {
      ctx.note("This practice scp copies between this machine and one other, not between two remote ones.");
      return 1;
    }
    const t = target(ctx, remote.dest, { port: values.get("P"), identity: values.get("i")?.split("\n"), options });
    const quiet = flags.has("q");
    const out: CommandContext = quiet ? { ...ctx, tty: false } : ctx;
    let connected = false;
    const status = connect(
      ctx,
      t,
      (server) => {
        connected = true;
        server.login(t.user);
        const here = (path: string): Side => ({ shell: sh, who: sh.who(), path: sh.resolve(path), shown: path });
        const there = (path: string): Side => ({ shell: server, who: server.who(), path: remotePath(server, path), shown: path || "." });
        let result = 0;
        for (let k = 0; k < froms.length; k++) {
          const r = remoteTo ? copy(out, here(froms[k]!), there(remoteTo.path), flags.has("r"), true) : copy(out, there(remoteFroms[k]!.path), here(to), flags.has("r"), false);
          if (r) result = r;
          if (r === 255) break;
        }
        sh.syncClock(server);
        return result;
      },
      { program: "scp" },
    );
    if (status === 255 && !connected && !sh.waiting()) ctx.err("scp: Connection closed\n");
    return status;
  },
};

// ---- ssh-copy-id ---------------------------------------------------------------------------------------------------

const COPY_ID_USAGE = `Usage: /usr/bin/ssh-copy-id [-h|-?|-f|-n|-s|-x] [-i [identity_file]] [-p port] [-F alternative ssh_config file] [-t target_path] [[-o <ssh -o options>] ...] [user@]hostname
\t-f: force mode -- copy keys without trying to check if they are already installed
\t-n: dry run    -- no keys are actually copied
\t-s: use sftp   -- use sftp instead of executing remote-commands. Can be useful if the remote only allows sftp
\t-x: debug      -- enables -x in this shell, for debugging
\t-h|-?: print this help
`;

const sshCopyId: Command = {
  name: "ssh-copy-id",
  summary: "adds your public key to a server's ~/.ssh/authorized_keys, so you can log in with it",
  spec: {
    flags: { f: "add the key without checking whether it's there already", n: "dry run: show what would be added" },
    values: { i: "the key file to install (its .pub)", p: "the port sshd listens on (22)", o: "an ssh option: Key=value" },
    repeat: ["o"],
    operand: { label: "destination", note: (w) => `the machine to install the key on: [user@]host (${w})` },
  },
  run(ctx, flags, operands, values) {
    const sh = ctx.shell;
    const me = "/usr/bin/ssh-copy-id";
    if (operands.length !== 1) {
      ctx.err(COPY_ID_USAGE);
      return 1;
    }
    let file = values.get("i");
    if (file !== undefined) {
      if (!file.endsWith(".pub")) file += ".pub";
    } else {
      // The newest ~/.ssh/id*.pub, as ssh-copy-id picks its default.
      const dir = sh.fs.list(`${sh.home()}/.ssh`, sh.who());
      const pubs = dir.ok ? dir.entries.filter(([n, node]) => /^id.*\.pub$/.test(n) && node.kind === "file").sort((a, b) => b[1].mtime - a[1].mtime) : [];
      file = pubs.length ? `${sh.home()}/.ssh/${pubs[0]![0]}` : `${sh.home()}/.ssh/id_ed25519.pub`;
    }
    const path = sh.resolve(file);
    const read = sh.fs.read(path, sh.who());
    const keys = read.ok ? read.content.split("\n").filter((l) => readPublic(l)) : [];
    if (!read.ok || !keys.length) {
      ctx.err(`\n${me}: ERROR: failed to open ID file '${file}': No such file\n`);
      return 1;
    }
    const options = readOptions(ctx, values.get("o")?.split("\n") ?? []);
    if (!options) return 1;
    ctx.err(`${me}: INFO: Source of key(s) to be installed: "${file}"\n`);
    const t = target(ctx, operands[0]!, { port: values.get("p"), options });
    const status = connect(
      ctx,
      t,
      (server) => {
        const acc = accounts(server.fs);
        const home = acc.home(t.user)!;
        const owner = acc.who(t.user)!;
        const authorized = `${home}/.ssh/authorized_keys`;
        const have = server.fs.read(authorized, owner);
        const present = new Set((have.ok ? have.content : "").split("\n").map((l) => readPublic(l)).filter((k) => k).map((k) => btoa(String.fromCharCode(...k!.blob))));
        ctx.err(`${me}: INFO: attempting to log in with the new key(s), to filter out any that are already installed\n`);
        const fresh = flags.has("f") ? keys : keys.filter((l) => !present.has(btoa(String.fromCharCode(...readPublic(l)!.blob))));
        if (!fresh.length) {
          ctx.err(`\n${me}: WARNING: All keys were skipped because they already exist on the remote system.\n\t\t(if you think this is a mistake, you may want to use -f option)\n\n`);
          return 0;
        }
        ctx.err(`${me}: INFO: ${fresh.length} key(s) remain to be installed -- if you are prompted now it is to install the new keys\n`);
        if (flags.has("n")) {
          ctx.out(`=-=-=-=-=-=-=\nWould have added the following key(s):\n\n${fresh.join("\n")}\n=-=-=-=-=-=-=\n`);
          return 0;
        }
        // What ssh-copy-id runs there: umask 077; mkdir -p .ssh && cat >> .ssh/authorized_keys.
        if (!server.fs.lstat(`${home}/.ssh`)) server.fs.mkdir(`${home}/.ssh`, owner, server.now, 0o077);
        const text = have.ok ? have.content : "";
        server.fs.write(authorized, `${text}${text && !text.endsWith("\n") ? "\n" : ""}${fresh.join("\n")}\n`, owner, server.now, { umask: 0o077 });
        sh.syncClock(server);
        const port = t.port === 22 ? "" : `-p ${t.port} `;
        ctx.out(`\nNumber of key(s) added: ${fresh.length}\n\nNow try logging into the machine, with:   "ssh ${port}'${operands[0]}'"\nand check to make sure that only the key(s) you wanted were added.\n\n`);
        return 0;
      },
      { program: "ssh-copy-id" },
    );
    if (status === 255) {
      if (!sh.waiting()) ctx.note("ssh-copy-id logs in with a key the server already takes to add the new one. Password login is off on this server, so without such a key there's no way in: someone who can log in has to add it.");
      return 1;
    }
    return status;
  },
};

export const SSH: Command[] = [sshKeygen, ssh, scp, sshCopyId];
