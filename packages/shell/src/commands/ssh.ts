/**
 * OpenSSH's client tools on the practice machines, worded as OpenSSH_9.6p1 Ubuntu-3ubuntu13.20 prints them (captured
 * in this session): ssh-keygen here; ssh, scp and ssh-copy-id with the connection rules in ../ssh/client.ts.
 */
import { AbortLine } from "../interp";
import { fingerprint, fingerprintDigest, hostMatches, keyFiles, publicBlob, publicLine, randomart, readPrivate, readPublic } from "../ssh/keys";
import type { Shell } from "../shell";
import { ERROR_TEXT } from "./basic";
import type { Command, CommandContext } from "./types";

/**
 * Asks a question and hands the answer on. At the prompt the next line typed answers it, but only when the program
 * is the whole line: elsewhere at the prompt the line stops with a note, as apt's does. In a pipe or script the
 * answer is the next line of input; null when there's none.
 */
export function question(ctx: CommandContext, program: string, prompt: string, answer: (line: string | null) => number, opts: { secret?: boolean } = {}): number {
  const sh = ctx.shell;
  ctx.out(prompt);
  if (ctx.tty && sh.interactive() && ctx.stdin === null) {
    if (!sh.wholeLine || sh.funcDepth > 0) {
      ctx.out("\n");
      throw new AbortLine("", 1, `${program} waits here for your answer, and the rest of the line waits with it. This practice terminal can take an answer only when ${program} is the whole line.`);
    }
    const user = sh.user;
    sh.ask("", (line) => sh.asUser(user, () => answer(line)), opts);
    return 0;
  }
  const input = ctx.input;
  if (!input || input.pos >= input.text.length) return answer(null);
  const nl = input.text.indexOf("\n", input.pos);
  const line = input.text.slice(input.pos, nl < 0 ? undefined : nl);
  input.pos = nl < 0 ? input.text.length : nl + 1;
  return answer(line);
}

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

export const SSH: Command[] = [sshKeygen];
