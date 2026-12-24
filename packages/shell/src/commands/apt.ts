/**
 * apt, apt-get and dpkg on the practice server, worded as apt 2.8 and dpkg 1.22 print on Ubuntu 24.04 (captured in
 * this session): update, install, remove, autoremove, upgrade, list, search and show; dpkg -l and -L. Installing
 * writes the package's files, so `which jq` and files checks see them; apt asks before installing extra packages
 * or removing any, and the next line typed answers it.
 */
import { AbortLine } from "../interp";
import { aptSize, databaseCount, packages, REPO, repo, upgradable, withDependencies, type Packages, type Pkg } from "../apt";
import type { Shell } from "../shell";
import type { Command, CommandContext } from "./types";

const ROOT = { uid: 0, gids: [0] };
const MIRROR = "http://archive.ubuntu.com/ubuntu";
const SECURITY = "http://security.ubuntu.com/ubuntu";
const NEEDRESTART = "Scanning processes...\nScanning linux images...\n\nRunning kernel seems to be up-to-date.\n\nNo services need to be restarted.\n\nNo containers need to be restarted.\n\nNo user sessions are running outdated binaries.\n\nNo VM guests are running outdated hypervisor (qemu) binaries on this host.\n";
const USAGE = `apt 2.8.4 (amd64)
Usage: apt [options] command

apt is a commandline package manager and provides commands for
searching and managing as well as querying information about packages.
It provides the same functionality as the specialized APT tools,
like apt-get and apt-cache, but enables options more suitable for
interactive use by default.

Most used commands:
  list - list packages based on package names
  search - search in package descriptions
  show - show package details
  install - install packages
  reinstall - reinstall packages
  remove - remove packages
  autoremove - automatically remove all unused packages
  update - update list of available packages
  upgrade - upgrade the system by installing/upgrading packages
  full-upgrade - upgrade the system by removing/installing/upgrading packages
  edit-sources - edit the source information file
  satisfy - satisfy dependency strings

See apt(8) for more information about the available commands.
Configuration options and syntax is detailed in apt.conf(5).
Information about how to configure sources can be found in sources.list(5).
Package and version choices can be expressed via apt_preferences(5).
Security details are available in apt-secure(8).
                                        This APT has Super Cow Powers.
`;

/** The name dpkg prints: libraries that can be installed for several architectures carry :amd64. */
const dname = (p: Pkg) => (p.multiArch ? `${p.name}:amd64` : p.name);
const trigger = (name: string, p: Packages) => `Processing triggers for ${name} (${p.installed.get(name)?.version ?? ""}) ...\n`;

/** apt's three progress lines: "... Done" at a terminal, without it in a pipe. */
const progress = (ctx: CommandContext, lines = ["Reading package lists...", "Building dependency tree...", "Reading state information..."]) => ctx.out(lines.map((l) => (ctx.tty ? `${l} Done\n` : `${l}\n`)).join(""));

/** Writes a package's files as root: folders on the way, programs 0755, links, sizes as the real package has them. */
function unpack(sh: Shell, pkg: Pkg) {
  for (const f of pkg.files) {
    const parts = f.path.split("/").filter(Boolean);
    for (let i = 1; i < parts.length; i++) {
      const dir = `/${parts.slice(0, i).join("/")}`;
      if (!sh.fs.lstat(dir)) sh.fs.mkdir(dir, ROOT, sh.now, 0o022);
    }
    if (f.link) {
      if (!sh.fs.lstat(f.path)) sh.fs.symlink(f.path, f.link, ROOT, sh.now);
      continue;
    }
    sh.fs.write(f.path, f.mode ? `\u007fELF ${pkg.name}` : `${pkg.name} ${f.path.slice(f.path.lastIndexOf("/") + 1)}\n`, ROOT, sh.now, { umask: 0o022 });
    sh.fs.chmod(f.path, ROOT, f.mode ?? 0o644);
    const node = sh.fs.lstat(f.path);
    if (node && f.size !== undefined) node.size = f.size;
  }
}

function purgeFiles(sh: Shell, pkg: Pkg) {
  for (const f of [...pkg.files].reverse()) if (sh.fs.lstat(f.path)) sh.fs.remove(f.path, ROOT, sh.now, { dir: false });
  // Folders the package made that are empty now go too (its /usr/share/doc folder).
  const dirs = [...new Set(pkg.files.map((f) => f.path.slice(0, f.path.lastIndexOf("/"))))].sort((a, b) => b.length - a.length);
  for (const d of dirs) {
    const n = sh.fs.lstat(d);
    if (n?.kind === "dir" && !n.children!.size && d.split("/").length > 4) sh.fs.remove(d, ROOT, sh.now, { dir: true });
  }
}

/** Auto-installed packages nothing manual still needs, once `removing` are gone. */
function unneeded(p: Packages, removing: string[] = []): string[] {
  const keep = new Set<string>();
  const need = (name: string) => {
    if (keep.has(name)) return;
    keep.add(name);
    for (const d of repo(name)?.depends ?? []) need(d);
  };
  for (const [name, i] of p.installed) if (!i.auto && !removing.includes(name)) need(name);
  return [...p.installed.keys()].filter((n) => !keep.has(n) && !removing.includes(n)).sort();
}

function summary(ctx: CommandContext, p: Packages, counts: { up?: number; inst?: number; rm?: number }) {
  const notUp = upgradable(p).length - (counts.up ?? 0);
  ctx.out(`${counts.up ?? 0} upgraded, ${counts.inst ?? 0} newly installed, ${counts.rm ?? 0} to remove and ${notUp} not upgraded.\n`);
}

/** Asks Do you want to continue? at the prompt; elsewhere reads the answer from stdin, and no answer aborts. */
function confirm(ctx: CommandContext, yes: boolean, go: () => number): number {
  if (yes) return go();
  ctx.out("Do you want to continue? [Y/n] ");
  const sh = ctx.shell;
  const decide = (answer: string) => {
    if (/^\s*(y(es)?)?\s*$/i.test(answer)) return go();
    ctx.out("Abort.\n");
    return 1;
  };
  if (ctx.tty && sh.interactive() && ctx.stdin === null) {
    if (!sh.wholeLine || sh.funcDepth > 0) {
      // A real apt would wait here with the rest of the line; the practice terminal can't wait mid-line.
      ctx.out("\n");
      throw new AbortLine(
        "",
        1,
        "apt waits here for your answer, and the rest of the line waits with it. This practice terminal can take an answer only when apt is the whole line: run sudo apt install on a line of its own, or add -y to answer yes in advance.",
      );
    }
    const user = sh.user;
    sh.ask("", (line) => sh.asUser(user, () => decide(line)));
    return 0;
  }
  const input = ctx.input;
  if (!input || input.pos >= input.text.length) {
    ctx.out("Abort.\n");
    return 1;
  }
  const nl = input.text.indexOf("\n", input.pos);
  const line = input.text.slice(input.pos, nl < 0 ? undefined : nl);
  input.pos = nl < 0 ? input.text.length : nl + 1;
  ctx.out(`${line}\n`);
  return decide(line);
}

function fetchLines(ctx: CommandContext, list: Pkg[]) {
  list.forEach((pkg, k) => ctx.out(`Get:${k + 1} ${MIRROR} ${pkg.suites[0]}/${pkg.component} amd64 ${pkg.name} amd64 ${pkg.version} [${aptSize(pkg.size)}]\n`));
  const total = list.reduce((n, pkg) => n + pkg.size, 0);
  ctx.out(`Fetched ${aptSize(total)} in 0s (${aptSize(total * 3.1)}/s)\n`);
}

function triggers(ctx: CommandContext, p: Packages, list: Pkg[]) {
  for (const t of ["man-db", "libc-bin"]) if (list.some((pkg) => pkg.triggers.includes(t))) ctx.out(trigger(t, p));
}

function install(ctx: CommandContext, names: string[], yes: boolean, cli: "apt" | "apt-get"): number {
  const sh = ctx.shell;
  const p = packages(sh);
  progress(ctx);
  for (const n of names)
    if (!repo(n) && !p.installed.has(n)) {
      ctx.err(`E: Unable to locate package ${n}\n`);
      return 100;
    }
  const wanted: string[] = [];
  for (const n of names) {
    const i = p.installed.get(n);
    const r = repo(n);
    if (i && (!r || r.version === i.version)) {
      ctx.out(`${n} is already the newest version (${i.version}).\n`);
      if (i.auto) {
        i.auto = false;
        ctx.out(`${n} set to manually installed.\n`);
      }
    } else if (!i) wanted.push(n);
  }
  const list = withDependencies(p, wanted);
  if (!list.length) {
    summary(ctx, p, {});
    return 0;
  }
  const extra = list.filter((pkg) => !names.includes(pkg.name));
  const sorted = (xs: Pkg[]) => xs.map((x) => x.name).sort();
  if (extra.length) ctx.out(`The following additional packages will be installed:\n  ${sorted(extra).join(" ")}\n`);
  ctx.out(`The following NEW packages will be installed:\n  ${sorted(list).join(" ")}\n`);
  summary(ctx, p, { inst: list.length });
  ctx.out(`Need to get ${aptSize(list.reduce((n, x) => n + x.size, 0))} of archives.\n`);
  ctx.out(`After this operation, ${aptSize(list.reduce((n, x) => n + x.installedKiB * 1024, 0))} of additional disk space will be used.\n`);
  void cli;
  return confirm(ctx, yes || !extra.length, () => {
    fetchLines(ctx, list);
    list.forEach((pkg, k) => {
      ctx.out(`Selecting previously unselected package ${dname(pkg)}.\n`);
      if (k === 0) ctx.out(`(Reading database ... ${databaseCount(p)} files and directories currently installed.)\n`);
      ctx.out(`Preparing to unpack .../${pkg.name}_${pkg.version}_amd64.deb ...\nUnpacking ${dname(pkg)} (${pkg.version}) ...\n`);
      unpack(sh, pkg);
      p.installed.set(pkg.name, { version: pkg.version, auto: !names.includes(pkg.name), arch: "amd64", summary: pkg.summary });
    });
    for (const pkg of list) ctx.out(`Setting up ${dname(pkg)} (${pkg.version}) ...\n`);
    triggers(ctx, p, list);
    ctx.out(NEEDRESTART);
    return 0;
  });
}

function remove(ctx: CommandContext, names: string[], yes: boolean, auto: boolean, cli: "apt" | "apt-get"): number {
  const sh = ctx.shell;
  const p = packages(sh);
  progress(ctx);
  let targets: string[] = [];
  if (auto) targets = unneeded(p);
  else {
    for (const n of names) {
      if (!repo(n) && !p.installed.has(n)) {
        ctx.err(`E: Unable to locate package ${n}\n`);
        return 100;
      }
      if (!p.installed.has(n)) ctx.out(`Package '${n}' is not installed, so not removed\n`);
      else targets.push(n);
    }
    // Removing a package removes what depends on it.
    for (let grew = true; grew; ) {
      grew = false;
      for (const [name] of p.installed)
        if (!targets.includes(name) && repo(name)?.depends.some((d) => targets.includes(d))) {
          targets.push(name);
          grew = true;
        }
    }
    const left = unneeded(p, targets);
    if (left.length) ctx.out(`The following packages were automatically installed and are no longer required:\n  ${left.join(" ")}\nUse '${sh.env.get("SUDO_USER") ? "sudo " : ""}${cli} autoremove' to remove them.\n`);
  }
  if (!targets.length) {
    summary(ctx, p, {});
    return 0;
  }
  const list = targets.map((n) => repo(n)).filter((x): x is Pkg => !!x);
  ctx.out(`The following packages will be REMOVED:\n  ${[...targets].sort().join(" ")}\n`);
  summary(ctx, p, { rm: targets.length });
  ctx.out(`After this operation, ${aptSize(list.reduce((n, x) => n + x.installedKiB * 1024, 0))} disk space will be freed.\n`);
  return confirm(ctx, yes, () => {
    ctx.out(`(Reading database ... ${databaseCount(p)} files and directories currently installed.)\n`);
    // dpkg removes what depends on others first: jq before libjq1 before libonig5.
    const order = [...list].sort((a, b) => (b.depends.includes(a.name) ? 1 : a.depends.includes(b.name) ? -1 : a.name < b.name ? -1 : 1));
    for (const pkg of order) {
      ctx.out(`Removing ${dname(pkg)} (${pkg.version}) ...\n`);
      purgeFiles(sh, pkg);
      p.installed.delete(pkg.name);
    }
    triggers(ctx, p, list);
    return 0;
  });
}

function upgrade(ctx: CommandContext, yes: boolean): number {
  const sh = ctx.shell;
  const p = packages(sh);
  progress(ctx, ["Reading package lists...", "Building dependency tree...", "Reading state information...", "Calculating upgrade..."]);
  const list = withDependencies({ ...p, installed: new Map() } as Packages, upgradable(p).map((x) => x.name)).filter((x) => p.installed.has(x.name));
  if (!list.length) {
    summary(ctx, p, {});
    return 0;
  }
  ctx.out(`The following packages will be upgraded:\n  ${list.map((x) => x.name).sort().join(" ")}\n`);
  summary(ctx, p, { up: list.length });
  ctx.out(`Need to get ${aptSize(list.reduce((n, x) => n + x.size, 0))} of archives.\nAfter this operation, 0 B of additional disk space will be used.\n`);
  return confirm(ctx, yes, () => {
    fetchLines(ctx, list);
    ctx.out(`(Reading database ... ${databaseCount(p)} files and directories currently installed.)\n`);
    for (const pkg of list) {
      const old = p.installed.get(pkg.name)!.version;
      ctx.out(`Preparing to unpack .../${pkg.name}_${pkg.version}_amd64.deb ...\nUnpacking ${dname(pkg)} (${pkg.version}) over (${old}) ...\n`);
      p.installed.get(pkg.name)!.version = pkg.version;
    }
    for (const pkg of list) ctx.out(`Setting up ${dname(pkg)} (${pkg.version}) ...\n`);
    triggers(ctx, p, list);
    ctx.out(NEEDRESTART);
    return 0;
  });
}

function update(ctx: CommandContext, cli: "apt" | "apt-get"): number {
  const p = packages(ctx.shell);
  const sources = [
    [MIRROR, "noble InRelease", null],
    [MIRROR, "noble-updates InRelease", 126000],
    [MIRROR, "noble-backports InRelease", 126000],
    [SECURITY, "noble-security InRelease", 126000],
    [MIRROR, "noble-updates/main amd64 Packages", 812000],
    [SECURITY, "noble-security/main amd64 Packages", 596000],
  ] as const;
  let k = 0;
  let total = 0;
  for (const [host, what, size] of sources) {
    if (size === null || p.updated) {
      if (what.endsWith("InRelease")) ctx.out(`Hit:${++k} ${host} ${what}\n`);
      continue;
    }
    total += size;
    ctx.out(`Get:${++k} ${host} ${what} [${aptSize(size)}]\n`);
  }
  if (total) ctx.out(`Fetched ${aptSize(total)} in 2s (${aptSize(total / 2)}/s)\n`);
  p.updated = true;
  if (cli === "apt-get") {
    progress(ctx, ["Reading package lists..."]);
    return 0;
  }
  progress(ctx);
  const n = upgradable(p).length;
  ctx.out(n ? `${n} package${n === 1 ? "" : "s"} can be upgraded. Run 'apt list --upgradable' to see them.\n` : "All packages are up to date.\n");
  return 0;
}

/** One line of apt list or apt search: name/suites version arch, and what's installed. */
function listLine(p: Packages, name: string): string {
  const r = repo(name);
  const i = p.installed.get(name);
  if (r && i && i.version !== r.version) return `${name}/${r.suites.join(",")} ${r.version} amd64 [upgradable from: ${i.version}]`;
  if (r) return `${name}/${r.suites.join(",")}${i ? ",now" : ""} ${r.version} amd64${i ? (i.auto ? " [installed,automatic]" : " [installed]") : ""}`;
  return `${name}/noble,now ${i!.version} ${i!.arch} ${i!.auto ? "[installed,automatic]" : "[installed]"}`;
}

function list(ctx: CommandContext, flags: Set<string>, patterns: string[]): number {
  const p = packages(ctx.shell);
  progress(ctx, ["Listing..."]);
  const names = [...new Set([...REPO.map((r) => r.name), ...p.installed.keys()])].sort();
  const match = (n: string) => !patterns.length || patterns.some((pat) => new RegExp(`^${pat.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`).test(n));
  for (const n of names) {
    if (!match(n)) continue;
    const i = p.installed.get(n);
    const r = repo(n);
    if (flags.has("installed")) {
      if (!i) continue;
      if (r && r.version !== i.version) ctx.out(`${n}/now ${i.version} amd64 [installed,upgradable to: ${r.version}]\n`);
      else ctx.out(`${listLine(p, n)}\n`);
    } else if (flags.has("upgradable")) {
      if (i && r && r.version !== i.version) ctx.out(`${listLine(p, n)}\n`);
    } else ctx.out(`${listLine(p, n)}\n`);
  }
  return 0;
}

function search(ctx: CommandContext, terms: string[]): number {
  const p = packages(ctx.shell);
  if (!terms.length) {
    ctx.err("E: You must give at least one search pattern\n");
    return 100;
  }
  progress(ctx, ["Sorting...", "Full Text Search..."]);
  const names = [...new Set([...REPO.map((r) => r.name), ...p.installed.keys()])].sort();
  for (const n of names) {
    const text = `${n} ${repo(n)?.summary ?? p.installed.get(n)?.summary ?? ""}`;
    if (!terms.every((t) => new RegExp(t, "i").test(text))) continue;
    ctx.out(`${listLine(p, n)}\n  ${repo(n)?.summary ?? p.installed.get(n)?.summary}\n\n`);
  }
  return 0;
}

function show(ctx: CommandContext, names: string[]): number {
  const p = packages(ctx.shell);
  let status = 0;
  for (const n of names) {
    const r = repo(n);
    const i = p.installed.get(n);
    if (!r) {
      if (i) {
        ctx.out(`Package: ${n}\nVersion: ${i.version}\nStatus: install ok installed\nDescription: ${i.summary}\n\n`);
        continue;
      }
      ctx.err(`N: Unable to locate package ${n}\nE: No packages found\n`);
      status = 100;
      continue;
    }
    const source = r.name === "libjq1" ? "jq" : r.name === "libonig5" ? "libonig" : r.name === "libcurl4t64" ? "curl" : null;
    const section = r.component === "universe" ? `universe/${r.section}` : r.section;
    ctx.out(
      `Package: ${r.name}\nVersion: ${r.version}\nPriority: optional\nSection: ${section}\n${source ? `Source: ${source}\n` : ""}Origin: Ubuntu\nMaintainer: ${r.maintainer}\nOriginal-Maintainer: ${r.originalMaintainer}\nBugs: https://bugs.launchpad.net/ubuntu/+filebug\nInstalled-Size: ${aptSize(r.installedKiB * 1024)}\nDepends: ${r.dependsText}\nHomepage: ${r.homepage}\nDownload-Size: ${aptSize(r.size)}\n${i ? `APT-Manual-Installed: ${i.auto ? "no" : "yes"}\n` : ""}APT-Sources: ${r.suites[0] === "noble-security" ? SECURITY : MIRROR} ${r.suites[0]}/${r.component} amd64 Packages\nDescription: ${r.summary}\n\n`,
    );
  }
  return status;
}

function apt(cli: "apt" | "apt-get"): Command {
  return {
    name: cli,
    summary: cli === "apt" ? "installs, removes and lists packages: sudo apt install jq" : "apt's older, script-friendly form: sudo apt-get install -y jq",
    raw: true,
    spec: { permute: true, operand: { label: "command", note: (w) => (["install", "remove", "update", "upgrade", "list", "search", "show", "autoremove"].includes(w) ? `the apt command: ${w}` : "a package") } },
    run(ctx, _flags, words) {
      const sh = ctx.shell;
      const flags = new Set<string>();
      const args: string[] = [];
      for (const w of words) {
        if (w === "-y" || w === "--yes" || w === "--assume-yes") flags.add("y");
        else if (w === "--installed" || w === "--upgradable" || w === "--names-only") flags.add(w.slice(2));
        else if (w === "-q" || w === "-qq" || w === "--quiet") flags.add("q");
        else if (w.startsWith("-")) {
          ctx.err(`E: Command line option '${w.replace(/^-+/, "")}' [from ${w}] is not understood in combination with the other options.\n`);
          return 100;
        } else args.push(w);
      }
      const [action, ...names] = args;
      if (!action) {
        ctx.out(USAGE);
        return 1;
      }
      if (cli === "apt" && !ctx.tty) ctx.err("\nWARNING: apt does not have a stable CLI interface. Use with caution in scripts.\n\n");
      const root = sh.who().uid === 0;
      const changes = ["install", "remove", "purge", "autoremove", "upgrade", "full-upgrade", "dist-upgrade", "reinstall"].includes(action);
      if (changes && !root) {
        ctx.err("E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n");
        ctx.note(`Installing and removing packages changes the whole machine, so apt needs root: put sudo in front (sudo ${cli} ${words.join(" ")}).`);
        return 100;
      }
      const yes = flags.has("y");
      switch (action) {
        case "update":
          if (!root) {
            progress(ctx, ["Reading package lists..."]);
            ctx.err("E: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)\nE: Unable to lock directory /var/lib/apt/lists/\n");
            ctx.note(`apt update rewrites the package lists in /var/lib/apt/lists, so it needs root: sudo ${cli} update.`);
            return 100;
          }
          return update(ctx, cli);
        case "install":
          if (!names.length) {
            progress(ctx);
            summary(ctx, packages(sh), {});
            return 0;
          }
          return install(ctx, names, yes, cli);
        case "remove":
        case "purge":
          return remove(ctx, names, yes, false, cli);
        case "autoremove":
          return remove(ctx, [], yes, true, cli);
        case "upgrade":
        case "full-upgrade":
        case "dist-upgrade":
          return upgrade(ctx, yes);
        case "list":
          if (cli === "apt-get") break;
          return list(ctx, flags, names);
        case "search":
          if (cli === "apt-get") break;
          return search(ctx, names);
        case "show":
          if (cli === "apt-get") break;
          return show(ctx, names);
      }
      ctx.err(cli === "apt" ? `E: Invalid operation ${action}\n` : `E: Invalid operation ${action}\n`);
      return 100;
    },
  };
}

const dpkg: Command = {
  name: "dpkg",
  summary: "Debian's package tool under apt: dpkg -l lists packages, dpkg -L lists a package's files",
  raw: true,
  spec: { permute: true, operand: { label: "package" } },
  run(ctx, _flags, words) {
    const p = packages(ctx.shell);
    const [action, ...names] = words;
    if (action === "-l" || action === "--list") {
      const all = [...p.installed.keys()].sort();
      const chosen = names.length ? all.filter((n) => names.some((pat) => new RegExp(`^${pat.replace(/\*/g, ".*")}$`).test(n))) : all;
      if (!chosen.length) {
        ctx.err(`dpkg-query: no packages found matching ${names[0]}\n`);
        return 1;
      }
      const rows = chosen.map((n) => {
        const i = p.installed.get(n)!;
        const r = repo(n);
        return [r?.multiArch ? `${n}:amd64` : n, i.version, i.arch, i.summary] as const;
      });
      const w = [Math.max(14, ...rows.map((r) => r[0].length)), Math.max(12, ...rows.map((r) => r[1].length)), 12, Math.max(11, ...rows.map((r) => r[3].length))];
      ctx.out(
        `Desired=Unknown/Install/Remove/Purge/Hold\n| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend\n|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)\n||/ ${"Name".padEnd(w[0]!)} ${"Version".padEnd(w[1]!)} ${"Architecture".padEnd(w[2]!)} Description\n+++-${w.map((n) => "=".repeat(n)).join("-")}\n${rows.map((r) => `ii  ${r[0].padEnd(w[0]!)} ${r[1].padEnd(w[1]!)} ${r[2].padEnd(w[2]!)} ${r[3]}\n`).join("")}`,
      );
      return 0;
    }
    if (action === "-L" || action === "--listfiles") {
      let status = 0;
      for (const n of names) {
        const r = repo(n);
        if (!p.installed.has(n)) {
          ctx.err(`dpkg-query: package '${n}' is not installed\nUse dpkg --contents (= dpkg-deb --contents) to list archive files contents.\n`);
          status = 1;
          continue;
        }
        if (!r || !r.files.length) {
          ctx.note(`This practice machine knows the files only of packages installed in this session; ${n} came with the server.`);
          continue;
        }
        const dirs = new Set<string>(["/."]);
        const out: string[] = ["/."];
        for (const f of r.files.filter((x) => !x.link)) {
          const parts = f.path.split("/").filter(Boolean);
          for (let k = 1; k < parts.length; k++) {
            const d = `/${parts.slice(0, k).join("/")}`;
            if (!dirs.has(d)) {
              dirs.add(d);
              out.push(d);
            }
          }
          out.push(f.path);
        }
        for (const f of r.files.filter((x) => x.link)) out.push(f.path);
        ctx.out(out.map((l) => `${l}\n`).join(""));
      }
      return status;
    }
    if (action === "-s" || action === "--status") {
      let status = 0;
      for (const n of names) {
        const i = p.installed.get(n);
        if (!i) {
          ctx.err(`dpkg-query: package '${n}' is not installed and no information is available\nUse dpkg --info (= dpkg-deb --info) to examine archive files.\n`);
          status = 1;
          continue;
        }
        const r = repo(n);
        ctx.out(`Package: ${n}\nStatus: install ok installed\nPriority: optional\nSection: ${r?.section ?? "admin"}\n${r ? `Installed-Size: ${r.installedKiB}\n` : ""}Maintainer: ${r?.maintainer ?? "Ubuntu Developers <ubuntu-devel-discuss@lists.ubuntu.com>"}\nArchitecture: ${i.arch}\nVersion: ${i.version}\n${r ? `Depends: ${r.dependsText}\n` : ""}Description: ${i.summary}\n`);
      }
      return status;
    }
    ctx.err("dpkg: error: need an action option\n\nType dpkg --help for help about installing and deinstalling packages [*];\nUse 'apt' or 'aptitude' for user-friendly package management;\nType dpkg -Dhelp for a list of dpkg debug flag values;\nType dpkg --force-help for a list of forcing options;\nType dpkg-deb --help for help about manipulating *.deb files;\n\nOptions marked [*] produce a lot of output - pipe it through 'less' or 'more' !\n");
    return 2;
  },
};

export const APT: Command[] = [apt("apt"), apt("apt-get"), dpkg];
