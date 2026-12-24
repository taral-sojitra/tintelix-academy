/**
 * OpenSSH's client tools on the practice machines, worded as OpenSSH_9.6p1 Ubuntu-3ubuntu13.20 prints them (captured
 * in this session): ssh-keygen here; ssh, scp and ssh-copy-id with the connection rules in ../ssh/client.ts.
 */
import { question } from "../ask";
import { connect, readOptions, target, wholeLineOnly, type Target } from "../ssh/client";
import { strftime } from "./time";
import { fingerprint, fingerprintDigest, hostMatches, keyFiles, publicBlob, publicLine, randomart, readPrivate, readPublic } from "../ssh/keys";
import type { Shell } from "../shell";
import { ERROR_TEXT } from "./basic";
import type { Command, CommandContext } from "./types";

/** A path as a tool shows one it was given: as typed, with ~ already expanded by the shell. */
const abs = (sh: Shell, path: string) => sh.resolve(path.replace(/^~(?=\/|$)/, sh.home()));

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
export function runRemote(ctx: CommandContext, server: Shell, command: string, tty = false): number {
  const sh = ctx.shell;
  server.login();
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
      if (command) return runRemote(ctx, server, command, flags.has("t"));
      if (ctx.stdin !== null) {
        // Commands piped in run there one after another, with no terminal.
        ctx.err("Pseudo-terminal will not be allocated because stdin is not a terminal.\n");
        return runRemote(ctx, server, ctx.stdin);
      }
      server.login();
      server.sshSession = true;
      ctx.out(motd(server));
      sh.remote = { shell: server, host: t.hostName };
      return 0;
    });
  },
};

export const SSH: Command[] = [sshKeygen, ssh];
