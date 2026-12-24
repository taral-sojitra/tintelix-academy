/**
 * The practice server's packages: a small slice of Ubuntu 24.04's archive (jq and its libraries, tree, a curl
 * security update) and the table of what's installed, each package marked manual or automatic as apt marks them.
 * Versions, sizes and file lists were captured from noble's archive in this session.
 */
import type { Shell } from "./shell";

export interface Pkg {
  name: string;
  version: string;
  /** Where the version comes from: noble, or noble-updates (and -security) for updates. */
  suites: string[];
  component: "main" | "universe";
  section: string;
  /** Download size in bytes, and Installed-Size in KiB, as in the archive's Packages file. */
  size: number;
  installedKiB: number;
  depends: string[];
  /** The Depends line as apt show prints it. */
  dependsText: string;
  summary: string;
  maintainer: string;
  originalMaintainer: string;
  homepage: string;
  multiArch: boolean;
  /** Files the package puts on the machine; a link has its target, a program mode 0o755. */
  files: { path: string; mode?: number; link?: string; size?: number }[];
  triggers: string[];
}

const UBUNTU = "Ubuntu Developers <ubuntu-devel-discuss@lists.ubuntu.com>";
const JQ_VERSION = "1.7.1-3ubuntu0.24.04.4";
const CURL = "8.5.0-2ubuntu10.17";

export const REPO: Pkg[] = [
  {
    name: "jq",
    version: JQ_VERSION,
    suites: ["noble-updates", "noble-security"],
    component: "main",
    section: "utils",
    size: 65786,
    installedKiB: 113,
    depends: ["libjq1"],
    dependsText: `libc6 (>= 2.38), libjq1 (= ${JQ_VERSION})`,
    summary: "lightweight and flexible command-line JSON processor",
    maintainer: UBUNTU,
    originalMaintainer: "ChangZhuo Chen (陳昌倬) <czchen@debian.org>",
    homepage: "https://jqlang.github.io/jq",
    multiArch: false,
    files: [
      { path: "/usr/bin/jq", mode: 0o755, size: 30872 },
      { path: "/usr/share/doc/jq/AUTHORS.gz", size: 1144 },
      { path: "/usr/share/doc/jq/NEWS.md.gz", size: 6232 },
      { path: "/usr/share/doc/jq/README.md", size: 3183 },
      { path: "/usr/share/doc/jq/copyright", size: 21039 },
      { path: "/usr/share/man/man1/jq.1.gz", size: 17204 },
      { path: "/usr/share/doc/jq/changelog.Debian.gz", link: "../libjq1/changelog.Debian.gz" },
    ],
    triggers: ["man-db"],
  },
  {
    name: "libjq1",
    version: JQ_VERSION,
    suites: ["noble-updates", "noble-security"],
    component: "main",
    section: "utils",
    size: 144432,
    installedKiB: 371,
    depends: ["libonig5"],
    dependsText: "libc6 (>= 2.39), libonig5 (>= 6.8.1)",
    summary: "lightweight and flexible command-line JSON processor - shared library",
    maintainer: UBUNTU,
    originalMaintainer: "ChangZhuo Chen (陳昌倬) <czchen@debian.org>",
    homepage: "https://jqlang.github.io/jq",
    multiArch: true,
    files: [
      { path: "/usr/lib/x86_64-linux-gnu/libjq.so.1.0.4", size: 338160 },
      { path: "/usr/share/doc/libjq1/changelog.Debian.gz", size: 2786 },
      { path: "/usr/share/doc/libjq1/copyright", size: 21039 },
      { path: "/usr/lib/x86_64-linux-gnu/libjq.so.1", link: "libjq.so.1.0.4" },
    ],
    triggers: ["libc-bin"],
  },
  {
    name: "libonig5",
    version: "6.9.9-1build1",
    suites: ["noble"],
    component: "main",
    section: "libs",
    size: 172336,
    installedKiB: 629,
    depends: [],
    dependsText: "libc6 (>= 2.14)",
    summary: "regular expressions library",
    maintainer: UBUNTU,
    originalMaintainer: "Jörg Frings-Fürst <debian@jff.email>",
    homepage: "https://github.com/kkos/oniguruma",
    multiArch: true,
    files: [
      { path: "/usr/lib/x86_64-linux-gnu/libonig.so.5.4.0", size: 614208 },
      { path: "/usr/share/doc/libonig5/changelog.Debian.gz", size: 1617 },
      { path: "/usr/share/doc/libonig5/copyright", size: 4791 },
      { path: "/usr/lib/x86_64-linux-gnu/libonig.so.5", link: "libonig.so.5.4.0" },
    ],
    triggers: ["libc-bin"],
  },
  {
    name: "tree",
    version: "2.1.1-2ubuntu3.24.04.2",
    suites: ["noble-updates"],
    component: "universe",
    section: "utils",
    size: 47360,
    installedKiB: 108,
    depends: [],
    dependsText: "libc6 (>= 2.38)",
    summary: "displays an indented directory tree, in color",
    maintainer: UBUNTU,
    originalMaintainer: "Florian Ernst <florian@debian.org>",
    homepage: "https://oldmanprogrammer.net/source.php?dir=projects/tree",
    multiArch: false,
    files: [
      { path: "/usr/bin/tree", mode: 0o755, size: 85400 },
      { path: "/usr/share/doc/tree/README.gz", size: 3651 },
      { path: "/usr/share/doc/tree/TODO", size: 762 },
      { path: "/usr/share/doc/tree/changelog.Debian.gz", size: 2251 },
      { path: "/usr/share/doc/tree/copyright", size: 1497 },
      { path: "/usr/share/man/man1/tree.1.gz", size: 6033 },
    ],
    triggers: ["man-db"],
  },
  {
    name: "curl",
    version: CURL,
    suites: ["noble-updates", "noble-security"],
    component: "main",
    section: "web",
    size: 226490,
    installedKiB: 524,
    depends: ["libcurl4t64"],
    dependsText: `libc6 (>= 2.34), libcurl4t64 (= ${CURL}), zlib1g (>= 1:1.1.4)`,
    summary: "command line tool for transferring data with URL syntax",
    maintainer: UBUNTU,
    originalMaintainer: "Debian Curl Maintainers <team+curl@tracker.debian.org>",
    homepage: "https://curl.se/",
    multiArch: false,
    files: [],
    triggers: ["man-db"],
  },
  {
    name: "libcurl4t64",
    version: CURL,
    suites: ["noble-updates", "noble-security"],
    component: "main",
    section: "libs",
    size: 344790,
    installedKiB: 928,
    depends: [],
    dependsText: "libbrotli1 (>= 0.6.0), libc6 (>= 2.34), libgssapi-krb5-2 (>= 1.17), libidn2-0 (>= 2.0.0), libldap2 (>= 2.6.2), libnghttp2-14 (>= 1.50.0), libpsl5t64 (>= 0.16.0), librtmp1 (>= 2.3), libssh-4 (>= 0.9.0), libssl3t64 (>= 3.0.0), libzstd1 (>= 1.5.5), zlib1g (>= 1:1.1.4)",
    summary: "easy-to-use client-side URL transfer library (OpenSSL flavour)",
    maintainer: UBUNTU,
    originalMaintainer: "Debian Curl Maintainers <team+curl@tracker.debian.org>",
    homepage: "https://curl.se/",
    multiArch: true,
    files: [],
    triggers: ["libc-bin"],
  },
];

export interface Installed {
  version: string;
  auto: boolean;
  arch: "amd64" | "all";
  summary: string;
}

/** What the image came with, as dpkg -l lists it: the shop's services, the tools the lessons use, curl one update behind. */
const SEED: [string, string, string, boolean, string?][] = [
  ["bash", "5.2.21-2ubuntu4", "GNU Bourne Again SHell", false],
  ["coreutils", "9.4-3ubuntu6", "GNU core utilities", false],
  ["cron", "3.0pl1-184ubuntu2", "process scheduling daemon", false],
  ["curl", "8.5.0-2ubuntu10.16", "command line tool for transferring data with URL syntax", false],
  ["gzip", "1.12-1ubuntu3", "GNU compression utilities", false],
  ["less", "590-2ubuntu2.1", "pager program similar to more", false],
  ["libc-bin", "2.39-0ubuntu8.6", "GNU C Library: Binaries", false],
  ["libc6", "2.39-0ubuntu8.6", "GNU C Library: Shared libraries", false],
  ["libcurl4t64", "8.5.0-2ubuntu10.16", "easy-to-use client-side URL transfer library (OpenSSL flavour)", true],
  ["man-db", "2.12.0-4build2", "tools for reading manual pages", false],
  ["nginx", "1.24.0-2ubuntu7.5", "small, powerful, scalable web/proxy server", false],
  ["nodejs", "18.19.1+dfsg-6ubuntu5", "evented I/O for V8 javascript - runtime executable", false],
  ["openssh-server", "1:9.6p1-3ubuntu13.14", "secure shell (SSH) server, for secure access from remote machines", false],
  ["postgresql-16", "16.11-0ubuntu0.24.04.1", "The World's Most Advanced Open Source Relational Database", false],
  ["procps", "2:4.0.4-4ubuntu3.2", "/proc file system utilities", false],
  ["python3", "3.12.3-0ubuntu2.1", "interactive high-level object-oriented language (default python3 version)", false, "amd64"],
  ["sudo", "1.9.15p5-3ubuntu5.24.04.1", "Provide limited super user privileges to specific users", false],
  ["systemd", "255.4-1ubuntu8.11", "system and service manager", false],
];

/** apt's state on a machine: what's installed, and whether apt update has fetched the lists in this session. */
export class Packages {
  installed = new Map<string, Installed>(SEED.map(([name, version, summary, auto]) => [name, { version, auto, arch: "amd64", summary }]));
  updated = false;
}

const state = new WeakMap<Shell, Packages>();

export function packages(sh: Shell): Packages {
  let p = state.get(sh);
  if (!p) state.set(sh, (p = new Packages()));
  return p;
}

export const repo = (name: string) => REPO.find((p) => p.name === name);

/** Bytes as apt prints them: 3 significant figures, 1000s, no grouping (47.4 kB, 383 kB, 1140 kB). */
export function aptSize(bytes: number): string {
  const units = ["B", "kB", "MB", "GB"];
  let v = bytes;
  for (let i = 0; i < units.length; i++) {
    if (v < 100 && i !== 0) return `${v.toFixed(1)} ${units[i]}`;
    if (v < 10000) return `${Math.round(v)} ${units[i]}`;
    v /= 1000;
  }
  return `${Math.round(v)} TB`;
}

/** Packages that have a newer version in the repository than the one installed. */
export function upgradable(p: Packages): Pkg[] {
  return REPO.filter((r) => {
    const i = p.installed.get(r.name);
    return i && i.version !== r.version;
  });
}

/** A package and every dependency it needs that isn't installed, dependencies first, as apt installs them. */
export function withDependencies(p: Packages, names: string[]): Pkg[] {
  const out: Pkg[] = [];
  const visit = (name: string) => {
    const pkg = repo(name);
    if (!pkg || out.includes(pkg)) return;
    for (const d of pkg.depends) if (!p.installed.has(d)) visit(d);
    out.push(pkg);
  };
  for (const n of names) visit(n);
  return out;
}

/** dpkg's count in "(Reading database ... N files and directories currently installed.)". */
export function databaseCount(p: Packages): number {
  let n = 74521;
  for (const [name] of p.installed) n += repo(name) && !SEED.some(([s]) => s === name) ? repo(name)!.files.length + 3 : 0;
  return n;
}
