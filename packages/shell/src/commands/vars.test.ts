import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");
const PATH = "/home/dev/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games:/usr/local/games:/snap/bin";

describe("the environment", () => {
  it("prints the environment in bash's order, with _ last", () => {
    const sh = createShell();
    const env = lines(
      "SHELL=/bin/bash",
      "PWD=/home/dev",
      "LOGNAME=dev",
      "XDG_SESSION_TYPE=tty",
      "MOTD_SHOWN=pam",
      "HOME=/home/dev",
      "LANG=C.UTF-8",
      "SSH_CONNECTION=203.0.113.50 51822 10.0.1.25 22",
      "LESSCLOSE=/usr/bin/lesspipe %s %s",
      "XDG_SESSION_CLASS=user",
      "TERM=xterm-256color",
      "LESSOPEN=| /usr/bin/lesspipe %s",
      "USER=dev",
      "SHLVL=1",
      "XDG_SESSION_ID=3",
      "XDG_RUNTIME_DIR=/run/user/1000",
      "SSH_CLIENT=203.0.113.50 51822 22",
      "XDG_DATA_DIRS=/usr/local/share:/usr/share:/var/lib/snapd/desktop",
      `PATH=${PATH}`,
      "DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus",
      "SSH_TTY=/dev/pts/0",
      "_=/usr/bin/env",
    );
    expect(outcome(sh.run("env"))).toEqual([env, "", 0]);
    sh.run("export SHOP_ENV=staging; cd /tmp");
    const after = sh.run("env").stdout.split("\n");
    expect(after.slice(6, 9)).toEqual(["LANG=C.UTF-8", "SHOP_ENV=staging", "SSH_CONNECTION=203.0.113.50 51822 10.0.1.25 22"]);
    expect(after.slice(-3)).toEqual(["OLDPWD=/home/dev", "_=/usr/bin/env", ""]);
    expect(sh.run("printenv | tail -n 1").stdout).toBe("_=/usr/bin/printenv\n");
    expect(sh.run("env | grep -c HOSTNAME").stdout).toBe("0\n");
    expect(sh.run("echo $HOSTNAME $BASH_VERSION $SHLVL").stdout).toBe("shop-server 5.2.21(1)-release 1\n");
    expect(sh.run("bash -c 'echo $SHLVL'").stdout).toBe("2\n");
  });

  it("runs ~/.bashrc at login: ~/bin leads PATH and the aliases are set", () => {
    const sh = createShell();
    expect(sh.run("echo $PATH").stdout).toBe(`${PATH}\n`);
    expect(sh.run("alias").stdout).toBe(lines("alias grep='grep --color=auto'", "alias ll='ls -alF'"));
    expect(sh.run("ll -d /tmp").stdout).toMatch(/^drwxrwxrwt +\d+ root root +\d+ \w+ +\d+ +[\d:]+ \/tmp\/\n$/);
    expect(sh.run("bash -c 'll' 2>&1; type -t ll").stdout).toBe("bash: line 1: ll: command not found\nalias\n");
  });

  it("export -p, declare -p, unset, and export's invalid-name error", () => {
    const sh = createShell();
    expect(sh.run(`GREETING=hello; bash -c 'echo "[$GREETING]"'; export GREETING; bash -c 'echo "[$GREETING]"'`).stdout).toBe(lines("[]", "[hello]"));
    expect(sh.run("export -p | grep GREETING").stdout).toBe('declare -x GREETING="hello"\n');
    expect(sh.run("export -p | grep OLDPWD").stdout).toBe("declare -x OLDPWD\n");
    expect(sh.run("X=1; declare -p X; export X; declare -p X").stdout).toBe(lines('declare -- X="1"', 'declare -x X="1"'));
    expect(outcome(sh.run("export 1X=2"))).toEqual(["", "bash: export: `1X=2': not a valid identifier\n", 1]);
    expect(sh.run('unset GREETING; echo "[$GREETING]"; printenv GREETING; echo $?').stdout).toBe(lines("[]", "1"));
    expect(sh.run("export -n X; printenv X; echo $? $X").stdout).toBe("1 1\n");
    expect(sh.run('Q=\'say "hi" $x\'; declare -p Q').stdout).toBe('declare -- Q="say \\"hi\\" \\$x"\n');
  });

  it("printenv prints values, exits 1 for any missing name", () => {
    const sh = createShell();
    expect(outcome(sh.run("printenv HOME USER SHELL"))).toEqual([lines("/home/dev", "dev", "/bin/bash"), "", 0]);
    expect(outcome(sh.run("printenv HOME NOPE USER"))).toEqual([lines("/home/dev", "dev"), "", 1]);
    expect(outcome(sh.run("SHOP_ENV=staging printenv SHOP_ENV; printenv SHOP_ENV"))).toEqual(["staging\n", "", 1]);
    expect(sh.run("env SHOP_ENV=x printenv SHOP_ENV; env -u HOME printenv HOME; echo $?").stdout).toBe(lines("x", "1"));
    expect(outcome(sh.run("env nope"))).toEqual(["", "env: ‘nope’: No such file or directory\n", 127]);
  });

  it("type and hash", () => {
    const sh = createShell();
    expect(outcome(sh.run("hash"))).toEqual(["hash: hash table empty\n", "", 0]);
    expect(outcome(sh.run("type cd ls ll if nope"))).toEqual([lines("cd is a shell builtin", "ls is /usr/bin/ls", "ll is aliased to `ls -alF'", "if is a shell keyword"), "bash: type: nope: not found\n", 1]);
    expect(sh.run("type -t cd; type -t ls; type -P ls; type -a echo").stdout).toBe(lines("builtin", "file", "/usr/bin/ls", "echo is a shell builtin", "echo is /usr/bin/echo", "echo is /bin/echo"));
    sh.run("ls > /dev/null");
    expect(sh.run("type ls").stdout).toBe("ls is hashed (/usr/bin/ls)\n");
    expect(sh.run("hash").stdout).toBe("hits\tcommand\n   2\t/usr/bin/ls\n");
    expect(sh.run("f() { echo hi; }; type f").stdout).toBe(lines("f is a function", "f () ", "{ ", "    echo hi", "}"));
    sh.run("PATH=$PATH");
    expect(sh.run("hash").stdout).toBe("hash: hash table empty\n");
  });

  it("source runs a file in this shell; . with a missing file says so", () => {
    const sh = createShell();
    sh.run(`echo 'echo "sourced: $GREETING"; SOURCED=yes' > lib.sh`);
    expect(sh.run("GREETING=hi; source ./lib.sh; echo $SOURCED").stdout).toBe(lines("sourced: hi", "yes"));
    expect(outcome(sh.run(". ./nope.sh"))).toEqual(["", "bash: ./nope.sh: No such file or directory\n", 1]);
    expect(outcome(sh.run("source"))).toEqual(["", "bash: source: filename argument required\nsource: usage: source filename [arguments]\n", 2]);
    sh.run("echo 'export SHOP_ENV=staging' >> ~/.bashrc");
    expect(sh.run("source ~/.bashrc && printenv SHOP_ENV").stdout).toBe("staging\n");
    sh.run(`echo 'f() { echo "in lib: $1"; }; return 4; echo never' > lib2.sh`);
    expect(sh.run(". ./lib2.sh; echo $?; f x").stdout).toBe(lines("4", "in lib: x"));
  });

  it("test and [ with bash's errors", () => {
    const sh = createShell();
    expect(sh.run("[ -f /etc/passwd ] && echo file; [ -d /tmp ] && echo dir; test -z '' && echo empty; [ abc = abc ] && echo same; [ 3 -lt 10 ] && echo less").stdout).toBe(lines("file", "dir", "empty", "same", "less"));
    expect(outcome(sh.run("[ 1 = 1"))).toEqual(["", "bash: [: missing `]'\n", 2]);
    expect(outcome(sh.run("[ abc -eq 1 ]"))).toEqual(["", "bash: [: abc: integer expression expected\n", 2]);
    expect(outcome(sh.run("[ a b c ]"))).toEqual(["", "bash: [: b: binary operator expected\n", 2]);
    expect(outcome(sh.run("x='a b'; [ $x = y ]"))).toEqual(["", "bash: [: too many arguments\n", 2]);
    expect(sh.run("[ ! -e /nope ] && echo gone; [ -f /etc/passwd -a -d /tmp ] && echo both").stdout).toBe(lines("gone", "both"));
  });

  it("printf's formats", () => {
    const sh = createShell();
    expect(sh.run('printf "%s has %d items\\n" shop 3; printf "%5s|%-5s|%.2f\\n" a b 3.14159; printf "%s\\n" a b c').stdout).toBe(lines("shop has 3 items", "    a|b    |3.14", "a", "b", "c"));
    expect(sh.run("printf '%03d %x %o %%\\n' 7 255 8").stdout).toBe("007 ff 10 %\n");
    expect(outcome(sh.run("printf '%d\\n' abc"))).toEqual(["0\n", "bash: printf: abc: invalid number\n", 1]);
    expect(sh.run("printf -v total '%d' 42; echo $total").stdout).toBe("42\n");
    expect(sh.run("echo -e 'a\\tb'; echo -n x; echo; echo 'a\\tb'").stdout).toBe(lines("a\tb", "x", "a\\tb"));
  });

  it("TZ picks the time zone for one command", () => {
    const sh = createShell();
    expect(sh.run("TZ=Asia/Kolkata date").stdout).toBe("Sun Nov  1 15:30:00 IST 2026\n");
    expect(sh.run("TZ=America/New_York date +%T%z").stdout).toBe("05:00:00-0500\n");
    expect(sh.run("TZ=Europe/London date +%Z").stdout).toBe("GMT\n");
    expect(sh.run("TZ=Mars/Phobos date").stdout).toBe("Sun Nov  1 10:00:00 Mars 2026\n");
    expect(sh.run("TZ=Asia/Kolkata; date +%Z; export TZ; date +%Z; date -u +%Z").stdout).toBe(lines("UTC", "IST", "UTC"));
  });

  it("an empty PATH finds nothing", () => {
    const r = createShell().run("PATH=; ls");
    expect(outcome(r)).toEqual(["", "bash: ls: No such file or directory\n", 127]);
    expect(notes(r)).toContain("PATH is empty");
  });

  it("sudo resets the environment", () => {
    const sh = createShell();
    expect(outcome(sh.run("export SHOP_ENV=x; sudo printenv SHOP_ENV"))).toEqual(["", "", 1]);
    expect(sh.run("sudo printenv HOME USER SUDO_USER PATH").stdout).toBe(lines("/root", "root", "dev", "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin"));
    expect(sh.run("printenv SHOP_ENV").stdout).toBe("x\n");
  });

  it("nano and vim say how to write a file without an editor", () => {
    const r = createShell().run("nano notes.txt");
    expect([r.stderr, notes(r)]).toEqual(["bash: nano: command not found\n", "nano is a text editor, and this practice shell has none. Write a file with cat > notes.txt <<'EOF' (then the lines, then EOF), or add a line with echo 'text' >> notes.txt.\n"]);
  });

  it("explains name = value, and lists only the commands this machine has (PR 6)", () => {
    const sh = createShell();
    const r = sh.run("name = Ada");
    expect([r.stderr, r.exit, notes(r)]).toEqual(["bash: name: command not found\n", 127, "To set a variable, leave out the spaces: name=Ada. With spaces, bash runs name as a command, with = and Ada as its arguments.\n"]);
    expect(notes(sh.run("htop"))).not.toMatch(/ jq | tree /);
    sh.run("sudo apt install -y tree");
    expect(notes(sh.run("htop"))).toMatch(/ tree /);
  });

});
