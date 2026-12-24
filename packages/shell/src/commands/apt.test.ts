import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");
const READ = lines("Reading package lists... Done", "Building dependency tree... Done", "Reading state information... Done");
const NEEDRESTART = "Scanning processes...\nScanning linux images...\n\nRunning kernel seems to be up-to-date.\n\nNo services need to be restarted.\n\nNo containers need to be restarted.\n\nNo user sessions are running outdated binaries.\n\nNo VM guests are running outdated hypervisor (qemu) binaries on this host.\n";
const LOCK = "E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n";

describe("apt", () => {
  it("apt install without root fails on the dpkg lock", () => {
    const sh = createShell();
    expect(outcome(sh.run("apt install jq"))).toEqual(["", LOCK, 100]);
    expect(sh.run("apt install jq 2>&1 | head -n 3").stdout).toBe(`\nWARNING: apt does not have a stable CLI interface. Use with caution in scripts.\n\n`);
    expect(outcome(sh.run("apt update"))).toEqual(["Reading package lists... Done\n", "E: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)\nE: Unable to lock directory /var/lib/apt/lists/\n", 100]);
  });

  it("apt install jq asks, then installs jq and its two libraries", () => {
    const sh = createShell();
    const ask = sh.run("sudo apt install jq");
    expect([ask.stdout, ask.waiting, sh.prompt()]).toEqual([
      READ +
        lines("The following additional packages will be installed:", "  libjq1 libonig5", "The following NEW packages will be installed:", "  jq libjq1 libonig5", "0 upgraded, 3 newly installed, 0 to remove and 2 not upgraded.", "Need to get 383 kB of archives.", "After this operation, 1140 kB of additional disk space will be used.") +
        "Do you want to continue? [Y/n] ",
      "answer",
      "",
    ]);
    const done = sh.run("y");
    expect([done.prompt, done.waiting, done.exit]).toEqual(["", undefined, 0]);
    expect(done.stdout).toBe(
      lines(
        "Get:1 http://archive.ubuntu.com/ubuntu noble/main amd64 libonig5 amd64 6.9.9-1build1 [172 kB]",
        "Get:2 http://archive.ubuntu.com/ubuntu noble-updates/main amd64 libjq1 amd64 1.7.1-3ubuntu0.24.04.4 [144 kB]",
        "Get:3 http://archive.ubuntu.com/ubuntu noble-updates/main amd64 jq amd64 1.7.1-3ubuntu0.24.04.4 [65.8 kB]",
        "Fetched 383 kB in 0s (1186 kB/s)",
        "Selecting previously unselected package libonig5:amd64.",
        "(Reading database ... 74521 files and directories currently installed.)",
        "Preparing to unpack .../libonig5_6.9.9-1build1_amd64.deb ...",
        "Unpacking libonig5:amd64 (6.9.9-1build1) ...",
        "Selecting previously unselected package libjq1:amd64.",
        "Preparing to unpack .../libjq1_1.7.1-3ubuntu0.24.04.4_amd64.deb ...",
        "Unpacking libjq1:amd64 (1.7.1-3ubuntu0.24.04.4) ...",
        "Selecting previously unselected package jq.",
        "Preparing to unpack .../jq_1.7.1-3ubuntu0.24.04.4_amd64.deb ...",
        "Unpacking jq (1.7.1-3ubuntu0.24.04.4) ...",
        "Setting up libonig5:amd64 (6.9.9-1build1) ...",
        "Setting up libjq1:amd64 (1.7.1-3ubuntu0.24.04.4) ...",
        "Setting up jq (1.7.1-3ubuntu0.24.04.4) ...",
        "Processing triggers for man-db (2.12.0-4build2) ...",
        "Processing triggers for libc-bin (2.39-0ubuntu8.6) ...",
      ) + NEEDRESTART,
    );
    expect(sh.run("which jq; ls -l /usr/bin/jq; jq --version").stdout).toBe(lines("/usr/bin/jq", "-rwxr-xr-x 1 root root 30872 Nov  1 10:00 /usr/bin/jq", "jq-1.7"));
    const no = createShell();
    no.run("sudo apt install jq");
    expect(outcome(no.run("n"))).toEqual(["Abort.\n", "", 1]);
    expect(no.run("which jq").exit).toBe(1);
    const yes = createShell();
    expect(yes.run("sudo apt install -y jq").stdout).toContain("Setting up jq (1.7.1-3ubuntu0.24.04.4) ...\n");
    expect(yes.run("sudo apt install jq").stdout).toBe(READ + lines("jq is already the newest version (1.7.1-3ubuntu0.24.04.4).", "0 upgraded, 0 newly installed, 0 to remove and 2 not upgraded."));
    expect(outcome(yes.run("sudo apt install nope"))).toEqual([READ, "E: Unable to locate package nope\n", 100]);
    const piped = createShell().run("echo n | sudo apt install jq");
    expect(piped.stdout.endsWith("Do you want to continue? [Y/n] n\nAbort.\n")).toBe(true);
  });

  it("installs a package with no new dependencies without asking", () => {
    const sh = createShell();
    const r = sh.run("sudo apt install tree");
    expect([r.waiting, r.stdout]).toEqual([
      undefined,
      READ +
        lines(
          "The following NEW packages will be installed:",
          "  tree",
          "0 upgraded, 1 newly installed, 0 to remove and 2 not upgraded.",
          "Need to get 47.4 kB of archives.",
          "After this operation, 111 kB of additional disk space will be used.",
          "Get:1 http://archive.ubuntu.com/ubuntu noble-updates/universe amd64 tree amd64 2.1.1-2ubuntu3.24.04.2 [47.4 kB]",
          "Fetched 47.4 kB in 0s (147 kB/s)",
          "Selecting previously unselected package tree.",
          "(Reading database ... 74521 files and directories currently installed.)",
          "Preparing to unpack .../tree_2.1.1-2ubuntu3.24.04.2_amd64.deb ...",
          "Unpacking tree (2.1.1-2ubuntu3.24.04.2) ...",
          "Setting up tree (2.1.1-2ubuntu3.24.04.2) ...",
          "Processing triggers for man-db (2.12.0-4build2) ...",
        ) +
        NEEDRESTART,
    ]);
    expect(sh.run("tree ~/shop").stdout).toBe(lines("/home/dev/shop", "├── README.md", "├── data", "│   ├── customers.csv", "│   ├── orders.csv", "│   └── products.csv", "└── scripts", "    └── backup.sh", "", "3 directories, 5 files"));
    expect(sh.run("tree -L 1 -d /srv").stdout).toBe(lines("/srv", "└── shop-api", "", "2 directories"));
  });

  it("apt remove leaves the libraries for autoremove", () => {
    const sh = createShell();
    sh.run("sudo apt install -y jq");
    expect(sh.run("sudo apt remove -y jq").stdout).toBe(
      READ +
        lines(
          "The following packages were automatically installed and are no longer required:",
          "  libjq1 libonig5",
          "Use 'sudo apt autoremove' to remove them.",
          "The following packages will be REMOVED:",
          "  jq",
          "0 upgraded, 0 newly installed, 1 to remove and 2 not upgraded.",
          "After this operation, 116 kB disk space will be freed.",
          "(Reading database ... 74545 files and directories currently installed.)",
          "Removing jq (1.7.1-3ubuntu0.24.04.4) ...",
          "Processing triggers for man-db (2.12.0-4build2) ...",
        ),
    );
    expect(sh.run("which jq; ls /usr/lib/x86_64-linux-gnu/libjq.so.1.0.4").stdout).toBe("/usr/lib/x86_64-linux-gnu/libjq.so.1.0.4\n");
    expect(sh.run("sudo apt autoremove -y").stdout).toBe(
      READ +
        lines(
          "The following packages will be REMOVED:",
          "  libjq1 libonig5",
          "0 upgraded, 0 newly installed, 2 to remove and 2 not upgraded.",
          "After this operation, 1024 kB disk space will be freed.",
          "(Reading database ... 74535 files and directories currently installed.)",
          "Removing libjq1:amd64 (1.7.1-3ubuntu0.24.04.4) ...",
          "Removing libonig5:amd64 (6.9.9-1build1) ...",
          "Processing triggers for libc-bin (2.39-0ubuntu8.6) ...",
        ),
    );
    expect(sh.run("ls /usr/lib/x86_64-linux-gnu/libjq.so.1.0.4").exit).toBe(2);
    expect(sh.run("sudo apt remove tree").stdout).toBe(READ + lines("Package 'tree' is not installed, so not removed", "0 upgraded, 0 newly installed, 0 to remove and 2 not upgraded."));
    sh.run("sudo apt install -y jq");
    const ask = sh.run("sudo apt remove jq");
    expect([ask.waiting, ask.stdout.endsWith("Do you want to continue? [Y/n] ")]).toEqual(["answer", true]);
  });

  it("apt update, list --installed, list --upgradable, search and show print apt's formats", () => {
    const sh = createShell();
    expect(sh.run("sudo apt update").stdout).toBe(
      lines(
        "Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease",
        "Get:2 http://archive.ubuntu.com/ubuntu noble-updates InRelease [126 kB]",
        "Get:3 http://archive.ubuntu.com/ubuntu noble-backports InRelease [126 kB]",
        "Get:4 http://security.ubuntu.com/ubuntu noble-security InRelease [126 kB]",
        "Get:5 http://archive.ubuntu.com/ubuntu noble-updates/main amd64 Packages [812 kB]",
        "Get:6 http://security.ubuntu.com/ubuntu noble-security/main amd64 Packages [596 kB]",
        "Fetched 1786 kB in 2s (893 kB/s)",
      ) +
        READ +
        "2 packages can be upgraded. Run 'apt list --upgradable' to see them.\n",
    );
    expect(sh.run("sudo apt update").stdout.split("\n").slice(0, 4)).toEqual(["Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease", "Hit:2 http://archive.ubuntu.com/ubuntu noble-updates InRelease", "Hit:3 http://archive.ubuntu.com/ubuntu noble-backports InRelease", "Hit:4 http://security.ubuntu.com/ubuntu noble-security InRelease"]);
    expect(sh.run("apt list --upgradable").stdout).toBe(lines("Listing... Done", "curl/noble-updates,noble-security 8.5.0-2ubuntu10.17 amd64 [upgradable from: 8.5.0-2ubuntu10.16]", "libcurl4t64/noble-updates,noble-security 8.5.0-2ubuntu10.17 amd64 [upgradable from: 8.5.0-2ubuntu10.16]"));
    expect(sh.run("apt list --installed 2>/dev/null | grep -E '^(nginx|curl)/'").stdout).toBe(lines("curl/now 8.5.0-2ubuntu10.16 amd64 [installed,upgradable to: 8.5.0-2ubuntu10.17]", "nginx/noble,now 1.24.0-2ubuntu7.5 amd64 [installed]"));
    expect(sh.run("apt list jq").stdout).toBe(lines("Listing... Done", "jq/noble-updates,noble-security 1.7.1-3ubuntu0.24.04.4 amd64"));
    expect(sh.run("apt search json").stdout).toBe(lines("Sorting... Done", "Full Text Search... Done", "jq/noble-updates,noble-security 1.7.1-3ubuntu0.24.04.4 amd64", "  lightweight and flexible command-line JSON processor", "", "libjq1/noble-updates,noble-security 1.7.1-3ubuntu0.24.04.4 amd64", "  lightweight and flexible command-line JSON processor - shared library", ""));
    expect(sh.run("apt show jq").stdout).toBe(
      lines(
        "Package: jq",
        "Version: 1.7.1-3ubuntu0.24.04.4",
        "Priority: optional",
        "Section: utils",
        "Origin: Ubuntu",
        "Maintainer: Ubuntu Developers <ubuntu-devel-discuss@lists.ubuntu.com>",
        "Original-Maintainer: ChangZhuo Chen (陳昌倬) <czchen@debian.org>",
        "Bugs: https://bugs.launchpad.net/ubuntu/+filebug",
        "Installed-Size: 116 kB",
        "Depends: libc6 (>= 2.38), libjq1 (= 1.7.1-3ubuntu0.24.04.4)",
        "Homepage: https://jqlang.github.io/jq",
        "Download-Size: 65.8 kB",
        "APT-Sources: http://archive.ubuntu.com/ubuntu noble-updates/main amd64 Packages",
        "Description: lightweight and flexible command-line JSON processor",
        "",
      ),
    );
    expect(outcome(sh.run("apt show nope"))).toEqual(["", "N: Unable to locate package nope\nE: No packages found\n", 100]);
    const up = sh.run("sudo apt upgrade -y").stdout;
    expect(up).toContain("Calculating upgrade... Done\nThe following packages will be upgraded:\n  curl libcurl4t64\n2 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\nNeed to get 571 kB of archives.\n");
    expect(up).toContain("Unpacking libcurl4t64:amd64 (8.5.0-2ubuntu10.17) over (8.5.0-2ubuntu10.16) ...\n");
    expect(sh.run("apt list --upgradable").stdout).toBe("Listing... Done\n");
  });

  it("dpkg -l and dpkg -L", () => {
    const sh = createShell();
    sh.run("sudo apt install -y jq");
    expect(sh.run("dpkg -l jq libjq1").stdout).toBe(
      lines(
        "Desired=Unknown/Install/Remove/Purge/Hold",
        "| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend",
        "|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)",
        "||/ Name           Version                Architecture Description",
        "+++-==============-======================-============-=====================================================================",
        "ii  jq             1.7.1-3ubuntu0.24.04.4 amd64        lightweight and flexible command-line JSON processor",
        "ii  libjq1:amd64   1.7.1-3ubuntu0.24.04.4 amd64        lightweight and flexible command-line JSON processor - shared library",
      ),
    );
    expect(sh.run("dpkg -L jq").stdout).toBe(lines("/.", "/usr", "/usr/bin", "/usr/bin/jq", "/usr/share", "/usr/share/doc", "/usr/share/doc/jq", "/usr/share/doc/jq/AUTHORS.gz", "/usr/share/doc/jq/NEWS.md.gz", "/usr/share/doc/jq/README.md", "/usr/share/doc/jq/copyright", "/usr/share/man", "/usr/share/man/man1", "/usr/share/man/man1/jq.1.gz", "/usr/share/doc/jq/changelog.Debian.gz"));
    expect(outcome(sh.run("dpkg -L tree"))).toEqual(["", "dpkg-query: package 'tree' is not installed\nUse dpkg --contents (= dpkg-deb --contents) to list archive files contents.\n", 1]);
  });
});

describe("apt's question after the final review", () => {
  it("asks only when apt is the whole line; otherwise stops the line before the rest runs", () => {
    const sh = createShell();
    const r = sh.run("sudo apt install jq && jq --version; echo after");
    expect(r.waiting).toBeUndefined();
    expect(r.exit).toBe(1);
    expect(r.stdout).toContain("Do you want to continue? [Y/n] \n");
    expect(r.stdout).not.toContain("after");
    expect(r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("")).toContain(
      "apt waits here for your answer, and the rest of the line waits with it. This practice terminal can take an answer only when apt is the whole line: run sudo apt install on a line of its own, or add -y to answer yes in advance.\n",
    );
    expect(sh.run("which jq").exit).toBe(1);
    sh.run("for p in jq tree; do sudo apt install $p; done");
    expect([sh.run("which jq").exit, sh.run("which tree").exit]).toEqual([1, 1]);
    expect(sh.run("sudo apt install jq").waiting).toBe("answer");
  });
});
