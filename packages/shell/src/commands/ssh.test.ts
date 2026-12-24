import { describe, expect, it } from "vitest";
import { createShell } from "../shell";
import { fingerprint, makeKey, publicBlob, publicLine, randomart } from "../ssh/keys";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");
const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const laptop = () => createShell({ machine: "laptop" });
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** What ssh-keygen prints after making the key `path` with `comment` on the laptop. */
function made(path: string, comment: string): string {
  const key = makeKey("laptop", path, comment);
  const fp = fingerprint(publicBlob(key.pub));
  return lines(`Your identification has been saved in ${path}`, `Your public key has been saved in ${path}.pub`, "The key fingerprint is:", `${fp} ${comment}`, "The key's randomart image is:", ...randomart(fromB64(`${fp.slice(7)}=`)));
}

describe("ssh-keygen", () => {
  it("makes a key pair as OpenSSH prints it", () => {
    const sh = laptop();
    const r = sh.run("ssh-keygen -t ed25519 -f ~/.ssh/ci -N '' -C ci@laptop");
    expect(outcome(r)).toEqual([`Generating public/private ed25519 key pair.\n${made("/home/dev/.ssh/ci", "ci@laptop")}`, "", 0]);
    const ls = sh.run("ls -l ~/.ssh/ci ~/.ssh/ci.pub").stdout.split("\n");
    expect([ls[0]!.slice(0, 10), ls[1]!.slice(0, 10)]).toEqual(["-rw-------", "-rw-r--r--"]);
    expect(sh.run("cat ~/.ssh/ci.pub").stdout).toBe(publicLine(makeKey("laptop", "/home/dev/.ssh/ci", "ci@laptop")));
    expect(sh.run("wc -c < ~/.ssh/ci.pub").stdout).toBe("91\n");
    // The same command on another laptop makes the same key (Review Focus 4).
    const other = laptop();
    other.run("ls /tmp; ssh-keygen -q -t ed25519 -f ~/.ssh/x -N ''");
    other.run("ssh-keygen -t ed25519 -f ~/.ssh/ci -N '' -C ci@laptop");
    expect(other.run("cat ~/.ssh/ci.pub").stdout).toBe(sh.run("cat ~/.ssh/ci.pub").stdout);
  });

  it("is quiet with -q, names the user and host in the default comment, and makes ~/.ssh when it's missing", () => {
    const sh = laptop();
    sh.run("rm -r ~/.ssh");
    const r = sh.run("ssh-keygen -t ed25519 -f ~/.ssh/k -N ''");
    expect(r.stdout.split("\n").slice(0, 2)).toEqual(["Created directory '/home/dev/.ssh'.", "Generating public/private ed25519 key pair."]);
    expect(sh.run("ls -ld ~/.ssh").stdout.slice(0, 10)).toBe("drwx------");
    expect(sh.run("cut -d' ' -f3 ~/.ssh/k.pub").stdout).toBe("dev@laptop\n");
    expect(outcome(sh.run("ssh-keygen -q -t ed25519 -f ~/.ssh/q -N ''"))).toEqual(["", "", 0]);
    sh.run("cd /tmp");
    sh.run("ssh-keygen -q -f relkey -N '' -C x");
    expect(sh.run("ls -l /tmp/relkey /tmp/relkey.pub").stdout.split("\n").map((l) => l.split(/\s+/)[4])).toEqual(["387", "83", undefined]);
  });

  it("reads keys back with -l and -y", () => {
    const sh = laptop();
    const fp = fingerprint(publicBlob(makeKey("laptop", "/home/dev/.ssh/id_ed25519", "dev@laptop").pub));
    expect(sh.run("ssh-keygen -lf ~/.ssh/id_ed25519.pub").stdout).toBe(`256 ${fp} dev@laptop (ED25519)\n`);
    expect(sh.run("ssh-keygen -l -f ~/.ssh/id_ed25519").stdout).toBe(`256 ${fp} dev@laptop (ED25519)\n`);
    expect(sh.run("ssh-keygen -y -f ~/.ssh/id_ed25519").stdout).toBe(sh.run("cat ~/.ssh/id_ed25519.pub").stdout);
    expect(outcome(sh.run("ssh-keygen -lf ~/.ssh/nope"))).toEqual(["", "ssh-keygen: /home/dev/.ssh/nope: No such file or directory\n", 255]);
    expect(outcome(sh.run("ssh-keygen -lf ~/.bashrc"))).toEqual(["", "/home/dev/.bashrc is not a public key file.\n", 255]);
  });

  it("asks before overwriting, and asks for a file and passphrase when not told", () => {
    const sh = laptop();
    const r = sh.run("ssh-keygen");
    expect([r.stdout, r.waiting]).toEqual(["Generating public/private ed25519 key pair.\nEnter file in which to save the key (/home/dev/.ssh/id_ed25519): ", "answer"]);
    const over = sh.run("");
    expect([over.stdout, over.waiting]).toEqual(["/home/dev/.ssh/id_ed25519 already exists.\nOverwrite (y/n)? ", "answer"]);
    expect(outcome(sh.run("n"))).toEqual(["", "", 1]);
    sh.run("rm ~/.ssh/id_ed25519 ~/.ssh/id_ed25519.pub");
    sh.run("ssh-keygen -C dev@laptop");
    const pass = sh.run("");
    expect([pass.stdout, pass.waiting]).toEqual(["Enter passphrase (empty for no passphrase): ", "answer"]);
    const again = sh.run("");
    expect([again.line, again.stdout]).toEqual(["", "Enter same passphrase again: "]);
    const done = sh.run("");
    expect(outcome(done)).toEqual([made("/home/dev/.ssh/id_ed25519", "dev@laptop"), "", 0]);
  });

  it("keeps a typed passphrase out of the transcript, and makes no key with one", () => {
    const sh = laptop();
    sh.run("ssh-keygen -f ~/.ssh/p");
    const typed = sh.run("hunter2");
    expect(typed.line).toBe("");
    expect(typed.exit).toBe(1);
    expect(notes(typed)).toBe("This practice ssh-keygen keeps no passphrases: press Enter for none, or use -N ''. On your own laptop a passphrase protects the key if the laptop is stolen, and ssh-agent saves you typing it each time.\n");
    expect(sh.run("ls ~/.ssh/p").exit).toBe(2);
  });

  it("stops the line rather than wait for an answer in the middle of it, and reads stdin in a pipe", () => {
    const sh = laptop();
    const r = sh.run("ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ''; echo after");
    expect([r.stdout, r.exit, r.waiting]).toEqual(["Generating public/private ed25519 key pair.\n/home/dev/.ssh/id_ed25519 already exists.\nOverwrite (y/n)? \n", 1, undefined]);
    expect(notes(r)).toBe("ssh-keygen waits here for your answer, and the rest of the line waits with it. This practice terminal can take an answer only when ssh-keygen is the whole line.\n");
    const before = sh.run("cat ~/.ssh/id_ed25519.pub").stdout;
    expect(sh.run("echo n | ssh-keygen -q -t ed25519 -f ~/.ssh/id_ed25519 -N ''").exit).toBe(1);
    expect(sh.run("echo y | ssh-keygen -q -t ed25519 -f ~/.ssh/id_ed25519 -N '' -C again").exit).toBe(0);
    expect(sh.run("cat ~/.ssh/id_ed25519.pub").stdout).not.toBe(before);
  });

  it("makes ed25519 keys only, and names its other failures", () => {
    const sh = laptop();
    const rsa = sh.run("ssh-keygen -t rsa -f ~/.ssh/r -N ''");
    expect(outcome(rsa)).toEqual(["", "", 1]);
    expect(notes(rsa)).toBe("This practice ssh-keygen makes ed25519 keys only, the type OpenSSH makes by default: ssh-keygen -t ed25519.\n");
    expect(outcome(sh.run("ssh-keygen -t foo -f ~/.ssh/x -N ''"))).toEqual(["", "unknown key type foo\n", 255]);
  });

  it("forgets a host's key with -R", () => {
    const sh = laptop();
    expect(outcome(sh.run("ssh-keygen -R shop-server"))).toEqual([lines("# Host shop-server found: line 2", "/home/dev/.ssh/known_hosts updated.", "Original contents retained as /home/dev/.ssh/known_hosts.old"), "", 0]);
    expect(sh.run("wc -l < ~/.ssh/known_hosts; wc -l < ~/.ssh/known_hosts.old").stdout).toBe("1\n2\n");
    expect(outcome(sh.run("ssh-keygen -R nosuch"))).toEqual(["Host nosuch not found in /home/dev/.ssh/known_hosts\n", "", 0]);
  });
});
