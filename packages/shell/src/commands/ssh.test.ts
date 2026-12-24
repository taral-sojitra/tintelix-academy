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

describe("ssh", () => {
  it("logs in with the key, runs commands there, and comes back", () => {
    const sh = laptop();
    const r = sh.run("ssh shop-server");
    expect(r.stdout.split("\n")[0]).toBe("Welcome to Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-1018-aws x86_64)");
    expect(r.stdout).toContain(" System information as of Sun Nov  1 10:00:00 UTC 2026\n");
    expect(r.stdout.endsWith("\nLast login: Sat Oct 31 18:02:44 2026 from 203.0.113.50\n")).toBe(true);
    expect([r.stderr, r.exit]).toEqual(["", 0]);
    expect(sh.remote?.host).toBe("shop-server");
    expect(sh.prompt()).toBe("dev@shop-server:~$ ");
    expect(sh.run("hostname").stdout).toBe("shop-server\n");
    expect(sh.active().machine).toBe("server");
    expect(sh.run("echo $SSH_CONNECTION").stdout).toBe("203.0.113.50 51822 10.0.1.25 22\n");
    expect(outcome(sh.run("exit"))).toEqual(["", "logout\nConnection to shop-server closed.\n", 0]);
    expect(sh.prompt()).toBe("dev@laptop:~$ ");
    expect(sh.active()).toBe(sh);
    sh.run("ssh shop-server");
    expect(outcome(sh.run("exit 3"))).toEqual(["", "logout\nConnection to shop-server closed.\n", 3]);
    expect(sh.run("echo $?").stdout).toBe("3\n");
  });

  it("runs one command there and pipes its output here (Review Focus 2)", () => {
    const sh = laptop();
    const count = createShell().run("wc -l < ~/shop/data/orders.csv").stdout;
    expect(outcome(sh.run("ssh shop-server hostname"))).toEqual(["shop-server\n", "", 0]);
    expect(sh.run("ssh shop-server 'wc -l < ~/shop/data/orders.csv'").stdout).toBe(count);
    expect(sh.run("ssh shop-server 'cat ~/shop/data/orders.csv' | wc -l").stdout).toBe(count);
    expect(sh.run("ssh shop-server cat shop/data/orders.csv > ~/orders.csv; wc -l < ~/orders.csv").stdout).toBe(count);
    expect(outcome(sh.run("ssh shop-server 'echo out; echo err >&2; exit 3'"))).toEqual(["out\n", "err\n", 3]);
    expect(outcome(sh.run("ssh shop-server nosuchcmd"))).toEqual(["", "bash: line 1: nosuchcmd: command not found\n", 127]);
    expect(sh.run("ssh shop-server 'echo $0; pwd'").stdout).toBe("bash\n/home/dev\n");
    expect(sh.run("ssh shop-server ls").stdout).toBe("shop\n");
  });

  it("keeps the server's files between connections", () => {
    const sh = laptop();
    sh.run("ssh shop-server 'touch ~/from-laptop'");
    expect(sh.run("ssh shop-server 'ls ~/from-laptop'").stdout).toBe("/home/dev/from-laptop\n");
    expect(sh.run("ls ~/from-laptop").exit).toBe(2);
    sh.run("ssh shop-server");
    sh.run("x=1; cd /tmp");
    sh.run("exit");
    sh.run("ssh shop-server");
    expect(sh.run('echo "[$x]"; pwd').stdout).toBe("[]\n/home/dev\n");
  });

  it("refuses without a key the server knows (Review Focus 3)", () => {
    const sh = laptop();
    expect(outcome(sh.run("ssh root@shop-server hostname"))).toEqual(["", "root@shop-server: Permission denied (publickey).\n", 255]);
    expect(outcome(sh.run("ssh -l nobody shop-server hostname"))).toEqual(["", "nobody@shop-server: Permission denied (publickey).\n", 255]);
    sh.run("chmod 644 ~/.ssh/id_ed25519");
    expect(outcome(sh.run("ssh shop-server hostname"))).toEqual([
      "",
      "@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions 0644 for '/home/dev/.ssh/id_ed25519' are too open.\nIt is required that your private key files are NOT accessible by others.\nThis private key will be ignored.\nLoad key \"/home/dev/.ssh/id_ed25519\": bad permissions\ndev@shop-server: Permission denied (publickey).\n",
      255,
    ]);
    sh.run("chmod 600 ~/.ssh/id_ed25519");
    expect(outcome(sh.run("ssh -i ~/.ssh/nope shop-server hostname"))).toEqual(["shop-server\n", "Warning: Identity file /home/dev/.ssh/nope not accessible: No such file or directory.\n", 0]);
    sh.run("ssh-keygen -q -t ed25519 -f ~/.ssh/ci -N ''");
    expect(outcome(sh.run("ssh -i ~/.ssh/ci shop-server true"))).toEqual(["", "dev@shop-server: Permission denied (publickey).\n", 255]);
  });

  it("asks about a host it hasn't met, at a whole line only", () => {
    const sh = laptop();
    const r = sh.run("ssh dev@api.tintelix.app hostname");
    expect(r.waiting).toBe("answer");
    expect(r.stderr).toMatch(/^The authenticity of host 'api\.tintelix\.app \(198\.51\.100\.24\)' can't be established\.\nED25519 key fingerprint is SHA256:[A-Za-z0-9+/]{43}\.\nThis host key is known by the following other names\/addresses:\n {4}~\/\.ssh\/known_hosts:1: \[hashed name\]\n {4}~\/\.ssh\/known_hosts:2: \[hashed name\]\nAre you sure you want to continue connecting \(yes\/no\/\[fingerprint\]\)\? $/);
    expect(outcome(sh.run("maybe"))).toEqual(["", "Please type 'yes', 'no' or the fingerprint: ", 0]);
    expect(outcome(sh.run("yes"))).toEqual(["shop-server\n", "Warning: Permanently added 'api.tintelix.app' (ED25519) to the list of known hosts.\n", 0]);
    expect(sh.run("ssh dev@api.tintelix.app hostname").stdout).toBe("shop-server\n");
    const other = laptop();
    other.run("ssh dev@api.tintelix.app hostname");
    expect(outcome(other.run("no"))).toEqual(["", "Host key verification failed.\n", 255]);
    const mid = other.run("ssh dev@api.tintelix.app hostname; echo after");
    expect([mid.stdout, mid.exit, mid.waiting]).toEqual(["", 1, undefined]);
    expect(notes(mid)).toContain("only when ssh is the whole line");
    expect(outcome(other.run("ssh -o StrictHostKeyChecking=accept-new dev@api.tintelix.app hostname"))).toEqual(["shop-server\n", "Warning: Permanently added 'api.tintelix.app' (ED25519) to the list of known hosts.\n", 0]);
    const piped = laptop();
    expect(outcome(piped.run("echo | ssh dev@api.tintelix.app hostname"))).toEqual(["", "Host key verification failed.\n", 255]);
  });

  it("reads ~/.ssh/config, and names the HostName when the session closes", () => {
    const sh = laptop();
    sh.run("printf 'Host prod\\n  HostName 198.51.100.24\\n  User dev\\n' > ~/.ssh/config");
    expect(sh.run("ssh prod whoami").stdout).toBe("dev\n");
    sh.run("ssh prod");
    expect(sh.run("exit").stderr).toBe("logout\nConnection to 198.51.100.24 closed.\n");
    expect(outcome(sh.run("ssh -o Bogus=1 prod true"))).toEqual(["", "command-line: line 0: Bad configuration option: bogus\n", 255]);
  });

  it("names its failures", () => {
    const sh = laptop();
    expect(outcome(sh.run("ssh nosuch"))).toEqual(["", "ssh: Could not resolve hostname nosuch: Name or service not known\n", 255]);
    expect(outcome(sh.run("ssh -p 2222 shop-server"))).toEqual(["", "ssh: connect to host shop-server port 2222: Connection refused\n", 255]);
    expect(outcome(sh.run("ssh 10.0.1.25 true"))).toEqual(["", "ssh: connect to host 10.0.1.25 port 22: Connection timed out\n", 255]);
    const usage = sh.run("ssh");
    expect([usage.stderr.split("\n")[0], usage.exit]).toEqual(["usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]", 255]);
    const server = sh.reach("shop-server")!.shell;
    server.run("sudo systemctl stop ssh");
    expect(outcome(sh.run("ssh shop-server true"))).toEqual(["", "ssh: connect to host shop-server port 22: Connection refused\n", 255]);
  });

  it("always gets back to the laptop (Review Focus 1)", () => {
    const sh = laptop();
    sh.run("ssh shop-server");
    sh.run("sudo -i");
    expect(sh.prompt()).toBe("root@shop-server:~# ");
    sh.run("exit");
    expect(sh.prompt()).toBe("dev@shop-server:~$ ");
    expect(outcome(sh.run("logout"))).toEqual(["", "logout\nConnection to shop-server closed.\n", 0]);
    expect(sh.prompt()).toBe("dev@laptop:~$ ");
    sh.run("ssh dev@api.tintelix.app");
    expect(sh.cancelInput().exit).toBe(130);
    expect(sh.prompt()).toBe("dev@laptop:~$ ");
    const mid = sh.run("ssh shop-server; echo after");
    expect([mid.stdout, mid.exit]).toEqual(["", 1]);
    expect(notes(mid)).toContain("only when it's the whole line");
  });
});

describe("scp", () => {
  const progress = (name: string, size: string) => `${name.padEnd(45)} 100% ${size} 640.0KB/s   00:00    \n`;

  it("copies a file down and up, with scp's progress line at the terminal", () => {
    const sh = laptop();
    const server = sh.reach("shop-server")!.shell;
    const products = server.run("cat ~/shop/data/products.csv").stdout;
    const size = server.run("wc -c < ~/shop/data/products.csv").stdout.trim();
    expect(outcome(sh.run("scp shop-server:~/shop/data/products.csv ~/Downloads/"))).toEqual([progress("products.csv", size.padStart(4) + "  "), "", 0]);
    expect(sh.run("cat ~/Downloads/products.csv").stdout).toBe(products);
    expect(sh.run("scp shop-server:shop/data/orders.csv ~/Downloads/o.csv").exit).toBe(0);
    expect(sh.run("ls ~/Downloads").stdout).toBe("o.csv  products.csv\n");
    expect(sh.run("scp ~/projects/shop-api/package.json shop-server:/tmp/").exit).toBe(0);
    expect(server.run("ls -l /tmp/package.json").stdout).toContain(" dev dev ");
    expect(server.run("grep version /tmp/package.json").stdout).toBe('  "version": "1.4.3",\n');
    expect(outcome(sh.run("scp shop-server:/etc/hostname ~/h | cat"))).toEqual(["", "", 0]);
    expect(progress("big.bin", " 121KB")).toBe("big.bin                                       100%  121KB 640.0KB/s   00:00    \n");
  });

  it("names its failures as scp does", () => {
    const sh = laptop();
    expect(outcome(sh.run("scp shop-server:/nope ~/"))).toEqual(["", "scp: /nope: No such file or directory\n", 1]);
    expect(outcome(sh.run("scp ~/projects/shop-api/package.json shop-server:/root/"))).toEqual(["", 'scp: dest open "/root/package.json": Permission denied\nscp: failed to upload file /home/dev/projects/shop-api/package.json to /root/\n', 1]);
    expect(outcome(sh.run("scp ~/projects shop-server:/tmp/"))).toEqual(["", 'scp: local "/home/dev/projects" is not a regular file\nscp: failed to upload file /home/dev/projects to /tmp/\n', 1]);
    expect(outcome(sh.run("scp nope.csv shop-server:/tmp/"))).toEqual(["", 'scp: stat local "nope.csv": No such file or directory\n', 255]);
    expect(outcome(sh.run("scp root@shop-server:/etc/hostname ~/"))).toEqual(["", "root@shop-server: Permission denied (publickey).\nscp: Connection closed\n", 255]);
    const usage = sh.run("scp");
    expect([usage.stderr.split("\n")[0], usage.exit]).toEqual(["usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]", 1]);
  });

  it("copies a folder with -r", () => {
    const sh = laptop();
    expect(sh.run("scp -r ~/projects shop-server:/tmp/").exit).toBe(0);
    const server = sh.reach("shop-server")!.shell;
    expect(server.run("find /tmp/projects -type f | sort").stdout).toBe("/tmp/projects/shop-api/package.json\n/tmp/projects/shop-api/server.js\n");
    expect(sh.run("scp -r shop-server:shop/scripts ~/").exit).toBe(0);
    expect(sh.run("ls ~/scripts").stdout).toBe("backup.sh\n");
  });
});

describe("ssh-copy-id", () => {
  const INFO = "/usr/bin/ssh-copy-id: INFO: ";

  it("installs a public key once, logging in with a key the server already takes", () => {
    const sh = laptop();
    sh.run("ssh-keygen -q -t ed25519 -f ~/.ssh/ci -N ''");
    expect(outcome(sh.run("ssh-copy-id -i ~/.ssh/ci.pub shop-server"))).toEqual([
      "\nNumber of key(s) added: 1\n\nNow try logging into the machine, with:   \"ssh 'shop-server'\"\nand check to make sure that only the key(s) you wanted were added.\n\n",
      `${INFO}Source of key(s) to be installed: "/home/dev/.ssh/ci.pub"\n${INFO}attempting to log in with the new key(s), to filter out any that are already installed\n${INFO}1 key(s) remain to be installed -- if you are prompted now it is to install the new keys\n`,
      0,
    ]);
    expect(sh.run("ssh -i ~/.ssh/ci -o IdentitiesOnly=yes shop-server whoami").stdout).toBe("dev\n");
    expect(outcome(sh.run("ssh-copy-id -i ~/.ssh/ci dev@shop-server"))).toEqual([
      "",
      `${INFO}Source of key(s) to be installed: "/home/dev/.ssh/ci.pub"\n${INFO}attempting to log in with the new key(s), to filter out any that are already installed\n\n/usr/bin/ssh-copy-id: WARNING: All keys were skipped because they already exist on the remote system.\n\t\t(if you think this is a mistake, you may want to use -f option)\n\n`,
      0,
    ]);
    expect(sh.reach("shop-server")!.shell.run("wc -l < ~/.ssh/authorized_keys").stdout).toBe("2\n");
  });

  it("makes the server's ~/.ssh when it's missing, and names its failures", () => {
    const sh = laptop();
    sh.run("ssh-keygen -q -t ed25519 -f ~/.ssh/ci -N ''");
    expect(outcome(sh.run("ssh-copy-id -i ~/.ssh/nope.pub shop-server"))).toEqual(["", "\n/usr/bin/ssh-copy-id: ERROR: failed to open ID file '/home/dev/.ssh/nope.pub': No such file\n", 1]);
    const usage = sh.run("ssh-copy-id");
    expect([usage.stderr.split("\n")[0], usage.exit]).toEqual(["Usage: /usr/bin/ssh-copy-id [-h|-?|-f|-n|-s|-x] [-i [identity_file]] [-p port] [-F alternative ssh_config file] [-t target_path] [[-o <ssh -o options>] ...] [user@]hostname", 1]);
    const denied = sh.run("ssh-copy-id -i ~/.ssh/ci root@shop-server");
    expect([denied.stderr.split("\n").at(-2), denied.exit]).toEqual(["root@shop-server: Permission denied (publickey).", 1]);
    expect(notes(denied)).toContain("Password login is off");
  });
});

describe("ssh after the final review", () => {
  it("gives each connection a fresh 10,000-command budget", () => {
    const sh = laptop();
    expect(sh.run("ssh shop-server 'while true; do :; done'").exit).toBe(130);
    expect(outcome(sh.run("ssh shop-server hostname"))).toEqual(["shop-server\n", "", 0]);
    sh.run("ssh shop-server");
    expect(sh.prompt()).toBe("dev@shop-server:~$ ");
  });

  it("logs in as the user asked for, when that user's authorized_keys holds the key", () => {
    const sh = laptop();
    sh.run("ssh shop-server 'sudo mkdir -p /root/.ssh && sudo cp ~/.ssh/authorized_keys /root/.ssh/'");
    expect(sh.run("ssh root@shop-server whoami").stdout).toBe("root\n");
    sh.run("ssh root@shop-server");
    expect(sh.prompt()).toBe("root@shop-server:~# ");
    expect(sh.run("pwd").stdout).toBe("/root\n");
    sh.run("exit");
    expect(sh.prompt()).toBe("dev@laptop:~$ ");
    expect(sh.run("ssh shop-server whoami").stdout).toBe("dev\n");
  });

  it("makes the same key however its path is spelled (Review Focus 4)", () => {
    const a = laptop();
    a.run("ssh-keygen -q -t ed25519 -f ~/.ssh/deploy -N ''");
    const b = laptop();
    b.run("cd ~/.ssh && ssh-keygen -q -t ed25519 -f ./deploy -N ''");
    const c = laptop();
    c.run("ssh-keygen -q -t ed25519 -f ~/.ssh//deploy -N ''");
    const want = a.run("cat ~/.ssh/deploy.pub").stdout;
    expect([b.run("cat ~/.ssh/deploy.pub").stdout, c.run("cat ~/.ssh/deploy.pub").stdout]).toEqual([want, want]);
  });
});
