import { shopData } from "@tintelix/sql/shop";
import type { FileSystem, Node } from "./fs";
import { fingerprint, hashHost, HOST_KEY, keyFiles, privateFile, publicLine } from "./ssh/keys";
import { sha256, utf8 } from "@tintelix/api";

/**
 * The shop's server as the practice shell first finds it: a standard Ubuntu tree from /, the users in /etc, the shop
 * API's logs, and dev's home with the shop's files, built from the same seed as the SQL database and the mock API
 * (the HLD's "One seed file generates … the Linux practice files in ~/shop"). Every time is fixed and before NOW.
 */

const at = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) => Date.UTC(y, mo - 1, d, h, mi, s) / 1000;
const INSTALLED = at(2026, 9, 15, 8, 0);

const ROOT = { uid: 0, gid: 0 };
const DEV = { uid: 1000, gid: 1000 };
const WWW = { uid: 33, gid: 4 };

const dir = (mode: number, mtime = INSTALLED, who = ROOT): Node => ({ kind: "dir", mode, ...who, mtime, children: new Map() });
const file = (content: string, mode = 0o644, mtime = INSTALLED, who = ROOT): Node => ({ kind: "file", mode, ...who, mtime, content });
const link = (target: string): Node => ({ kind: "link", mode: 0o777, ...ROOT, mtime: INSTALLED, target });

/** The programs in /usr/bin, with the sizes Ubuntu 24.04's files have. Builtins (cd, echo's twin, help) live in bash. */
/** The shop API's package.json: what jq reads in the package-manager lesson. */
const PACKAGE_JSON = `{
  "name": "shop-api",
  "version": "1.4.2",
  "private": true,
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "dependencies": {
    "express": "^4.21.2",
    "pg": "^8.13.1"
  }
}
`;

export const PROGRAMS: Record<string, number> = { curl: 297288, ping: 89800, scp: 137816, ss: 132168, ssh: 846888, "ssh-copy-id": 13078, "ssh-keygen": 453056, apt: 18824, "apt-get": 51680, bash: 1446024, cat: 39368, chgrp: 59912, chmod: 55816, chown: 59912, clear: 14568, cp: 141848, cut: 39432, dash: 129784, date: 109064, dpkg: 318176, echo: 35208, env: 48072, find: 204264, getent: 39648, grep: 186824, groups: 35336, gzip: 93424, head: 43528, hostname: 22760, id: 39432, journalctl: 80800, kill: 22912, less: 194952, ls: 138208, mkdir: 76296, mv: 137752, pgrep: 35296, printenv: 35208, printf: 55744, ps: 146424, pwd: 35208, rm: 59912, rmdir: 47528, "run-parts": 27464, sleep: 35336, sort: 105272, su: 55680, sudo: 282032, systemctl: 1501304, tail: 64032, tee: 39432, top: 134864, touch: 96776, tr: 47624, uniq: 39432, wc: 55824, which: 1073, whoami: 35208 };

const SETUID = new Set(["su", "sudo"]);
const EXPORT_PY = `#!/usr/bin/env python3
"""Export every order to /tmp/orders-export.csv, a batch at a time."""
import os, signal, sys

LOCK = "/tmp/export.lock"

def stop(signum, frame):
    # SIGTERM, SIGINT and SIGHUP land here: tidy up, then leave.
    os.remove(LOCK)
    sys.exit(0)

for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
    signal.signal(sig, stop)

with open(LOCK, "w") as f:
    f.write(f"{os.getpid()}\\n")

batch = 0
while True:  # bug: it never checks for the last batch
    batch += 1
`;
const SERVER_JS = `// The Tintelix shop API: answers on 127.0.0.1:3000, behind nginx.
const http = require("node:http");
const app = require("./app");

http.createServer(app).listen(3000, "127.0.0.1", () => console.log("shop-api listening on 127.0.0.1:3000"));
`;

const SHOP_API_UNIT = `[Unit]
Description=Tintelix shop API
After=network.target postgresql.service

[Service]
User=www-data
WorkingDirectory=/srv/shop-api
ExecStart=/usr/bin/node /srv/shop-api/server.js
Restart=on-failure
RestartSec=2

[Install]
WantedBy=multi-user.target
`;
/** Ubuntu 24.04's unit files for the services systemctl cat can show. */
const UNIT_FILES: Record<string, string> = {
  "cron.service": `[Unit]
Description=Regular background program processing daemon
Documentation=man:cron(8)
After=remote-fs.target nss-user-lookup.target

[Service]
EnvironmentFile=-/etc/default/cron
ExecStart=/usr/sbin/cron -f -P $EXTRA_OPTS
IgnoreSIGPIPE=false
KillMode=process
Restart=on-failure
SyslogFacility=cron

[Install]
WantedBy=multi-user.target
`,
  "nginx.service": `[Unit]
Description=A high performance web server and a reverse proxy server
Documentation=man:nginx(8)
After=network-online.target remote-fs.target nss-lookup.target
Wants=network-online.target

[Service]
Type=forking
PIDFile=/run/nginx.pid
ExecStartPre=/usr/sbin/nginx -t -q -g 'daemon on; master_process on;'
ExecStart=/usr/sbin/nginx -g 'daemon on; master_process on;'
ExecReload=/usr/sbin/nginx -g 'daemon on; master_process on;' -s reload
ExecStop=-/sbin/start-stop-daemon --quiet --stop --retry QUIT/5 --pidfile /run/nginx.pid
TimeoutStopSec=5
KillMode=mixed

[Install]
WantedBy=multi-user.target
`,
  "ssh.service": `[Unit]
Description=OpenBSD Secure Shell server
Documentation=man:sshd(8) man:sshd_config(5)
After=network.target nss-user-lookup.target auditd.service
ConditionPathExists=!/etc/ssh/sshd_not_to_be_run

[Service]
EnvironmentFile=-/etc/default/ssh
ExecStartPre=/usr/sbin/sshd -t
ExecStart=/usr/sbin/sshd -D $SSHD_OPTS
ExecReload=/usr/sbin/sshd -t
ExecReload=/bin/kill -HUP $MAINPID
KillMode=process
Restart=on-failure
RestartPreventExitStatus=255
Type=notify
RuntimeDirectory=sshd
RuntimeDirectoryMode=0755

[Install]
WantedBy=multi-user.target
Alias=sshd.service
`,
};

const SUDOERS = `#
# This file MUST be edited with the 'visudo' command as root.
#
Defaults  env_reset
Defaults  mail_badpass
Defaults  secure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin"
Defaults  use_pty

# User privilege specification
root  ALL=(ALL:ALL) ALL

# Allow members of group sudo to execute any command
%sudo  ALL=(ALL:ALL) ALL

@includedir /etc/sudoers.d
`;

const PASSWD = [
  "root:x:0:0:root:/root:/bin/bash",
  "www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin",
  "postgres:x:115:116:PostgreSQL administrator,,,:/var/lib/postgresql:/bin/bash",
  "dev:x:1000:1000:Dev:/home/dev:/bin/bash",
  "nobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin",
];
const GROUP = ["root:x:0:", "adm:x:4:dev", "sudo:x:27:dev", "www-data:x:33:", "shadow:x:42:", "postgres:x:116:", "crontab:x:109:", "dev:x:1000:", "nogroup:x:65534:"];
const SHADOW = ["root:*:20346:0:99999:7:::", "www-data:*:20346:0:99999:7:::", "postgres:*:20346:0:99999:7:::", "dev:$y$j9T$5hK2pQ8rVwX1zA4c$Lm3nB7vT9yR2qW5eF8gH1jK4lP6oI0uZ:20346:0:99999:7:::", "nobody:*:20346:0:99999:7:::"];

const OS_RELEASE = `PRETTY_NAME="Ubuntu 24.04.1 LTS"
NAME="Ubuntu"
VERSION_ID="24.04"
VERSION="24.04.1 LTS (Noble Numbat)"
VERSION_CODENAME=noble
ID=ubuntu
ID_LIKE=debian
HOME_URL="https://www.ubuntu.com/"
`;

const lines = (xs: string[]) => `${xs.join("\n")}\n`;
const csvField = (v: string | number | null) => {
  const s = v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (header: string[], rows: (string | number | null)[][]) => lines([header.join(","), ...rows.map((r) => r.map(csvField).join(","))]);

/** A small fixed generator, so the access log is the same on every machine. */
function lcg(seed: number) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const clf = (t: number) => {
  const d = new Date(t * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${MONTH[d.getUTCMonth()]}/${d.getUTCFullYear()}:${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} +0000`;
};

const AGENTS = ["TintelixShop/2.4 (Android 14)", "TintelixShop/2.4 (iOS 18.1)", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0"];
const IPS = ["203.0.113.7", "203.0.113.42", "198.51.100.23", "198.51.100.61", "192.0.2.15"];

/** One request in the combined log format nginx and Apache write, drawn from the shop API's usual traffic. */
function request(rand: () => number, t: number): string {
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]!;
  const r = rand();
  const [method, path, status, size] =
    r < 0.3 ? ["GET", "/v1/products", 200, 2114] : r < 0.6 ? (() => {
      const id = 1 + Math.floor(rand() * 15);
      return ["GET", `/v1/products/${id}`, 200, 140 + id * 3];
    })() : r < 0.75 ? (() => {
      const id = 1 + Math.floor(rand() * 20);
      return ["GET", `/v1/customers/${id}/orders`, 200, 96 + id * 11];
    })() : r < 0.87 ? ["POST", "/v1/orders", 201, 187] : r < 0.95 ? ["GET", "/v1/products/99", 404, 133] : ["POST", "/v1/payments", 500, 151];
  return `${pick(IPS)} - - [${clf(t)}] "${method} ${path} HTTP/1.1" ${status} ${size} "-" "${pick(AGENTS)}"`;
}

/** The shop API's requests between 09:00 and 10:00. */
export function accessLog(): { text: string; last: number } {
  const rand = lcg(2026);
  const out: string[] = [];
  let t = at(2026, 11, 1, 9, 0, 4);
  for (let i = 0; i < 48; i++) {
    out.push(request(rand, t));
    t += 20 + Math.floor(rand() * 55);
  }
  return { text: lines(out), last: t };
}

/** The next requests after `after`, all within the following minute: what tail -f sees arrive. */
export function moreAccess(after: number, count: number): { text: string; last: number } {
  const rand = lcg(after);
  const out: string[] = [];
  let t = after;
  for (let i = 0; i < count; i++) {
    t += 6 + Math.floor(rand() * 12);
    out.push(request(rand, t));
  }
  return { text: lines(out), last: t };
}

const ERRORS = lines([
  "2026-11-01T09:12:44Z ERROR payment provider timed out after 10s (order 61)",
  "2026-11-01T09:12:44Z WARN retrying payment for order 61 (attempt 2 of 3)",
  "2026-11-01T09:31:07Z ERROR payment provider timed out after 10s (order 62)",
  "2026-11-01T09:47:03Z ERROR database connection reset; reconnecting",
]);

/** Fills an empty file system with the shop server's files. */
/** Which machine a shell is: the shop's server, or the laptop the SSH lesson starts on. */
export type Machine = "server" | "laptop";

/** The server's public address, which the laptop and api.tintelix.app reach it at. */
export const SERVER_PUBLIC = "198.51.100.24";

/** The server's host key file, as sshd's first boot wrote it. */
const privateHostKey = () => privateFile(HOST_KEY);

/** The laptop's key pair, made once when dev set the laptop up. */
export const LAPTOP_KEY = keyFiles("laptop", "/home/dev/.ssh/id_ed25519", "dev@laptop");
/** The laptop key's fingerprint, as the server's journal logs a login with it. */
export const LAPTOP_FINGERPRINT = fingerprint(Uint8Array.from(atob(LAPTOP_KEY.pub.split(" ")[1]!), (c) => c.charCodeAt(0)));

/** A known_hosts line for the server under `name`, hashed as Ubuntu's HashKnownHosts writes it. */
export function knownHostLine(name: string): string {
  const salt = sha256(utf8(`known_hosts salt ${name}`)).slice(0, 20);
  return `${hashHost(name, salt)} ${publicLine(HOST_KEY).split(" ").slice(0, 2).join(" ")}\n`;
}

const SSH_CONFIG = "# This is the ssh client system-wide configuration file.\nInclude /etc/ssh/ssh_config.d/*.conf\n\nHost *\n    SendEnv LANG LC_*\n    HashKnownHosts yes\n    GSSAPIAuthentication yes\n";

/** What both machines share: the tree from /, the users, the programs and dev's login files. */
function seedBase(put: (path: string, node: Node) => void, host: string, hosts: string): void {
  put("/bin", link("usr/bin"));
  put("/lib", link("usr/lib"));
  put("/sbin", link("usr/sbin"));
  for (const d of ["boot", "dev", "media", "mnt", "opt", "proc", "run", "srv", "sys"]) put(`/${d}`, dir(0o755));
  put("/dev/null", { kind: "file", mode: 0o666, ...ROOT, mtime: at(2026, 11, 1, 9, 0), device: "null" });
  put("/tmp", dir(0o1777, at(2026, 11, 1, 9, 55)));
  put("/root", dir(0o700));
  put("/root/.bashrc", file("# ~/.bashrc: run by bash for root's terminals\nexport PATH=\"/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin\"\n", 0o644));
  put("/etc", dir(0o755, at(2026, 10, 20, 9, 30)));
  put("/etc/bash.bashrc", file("# System-wide .bashrc file for interactive bash shells.\nPS1='\\u@\\h:\\w\\$ '\n"));
  put("/etc/environment", file('PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\n'));
  put("/etc/group", file(lines(GROUP), 0o644, at(2026, 10, 2, 11, 20)));
  put("/etc/hostname", file(`${host}\n`));
  put("/etc/hosts", file(hosts));
  put("/etc/os-release", file(OS_RELEASE));
  put("/etc/passwd", file(lines(PASSWD), 0o644, at(2026, 10, 2, 11, 20)));
  put("/etc/profile", file("# /etc/profile: system-wide .profile file for the Bourne shell.\nif [ -d /etc/profile.d ]; then\n  for i in /etc/profile.d/*.sh; do . \"$i\"; done\nfi\n"));
  put("/etc/shadow", file(lines(SHADOW), 0o640, at(2026, 10, 2, 11, 20), { uid: 0, gid: 42 }));
  put("/etc/ssh", dir(0o755));
  put("/etc/ssh/ssh_config", file(SSH_CONFIG, 0o644, at(2024, 4, 8, 15, 4)));
  put("/etc/sudoers", file(SUDOERS, 0o440));
  put("/etc/sudoers.d", dir(0o750, at(2026, 9, 15, 8, 0)));
  put("/etc/sudoers.d/90-cloud-init-users", file("# Created by cloud-init v. 24.1.3 on Tue, 15 Sep 2026 08:00:00 +0000\n\n# User rules for dev\ndev ALL=(ALL) NOPASSWD:ALL\n", 0o440, at(2026, 9, 15, 8, 0)));
  put("/etc/timezone", file("Etc/UTC\n"));
  put("/usr", dir(0o755));
  for (const d of ["bin", "lib", "local", "sbin", "share"]) put(`/usr/${d}`, dir(0o755));
  put("/usr/local/bin", dir(0o755));
  put("/usr/lib/systemd", dir(0o755));
  put("/usr/lib/systemd/system", dir(0o755));
  // sudo and su run as root whoever starts them: the setuid bit.
  for (const [name, size] of Object.entries(PROGRAMS)) put(`/usr/bin/${name}`, { ...file(`\u007fELF ${name}`, SETUID.has(name) ? 0o4755 : 0o755, at(2024, 4, 8, 15, 4)), size });
  put("/usr/bin/pkill", { ...link("pgrep"), mtime: at(2024, 4, 8, 15, 4) });
  put("/usr/bin/sh", { ...link("dash"), mtime: at(2024, 4, 8, 15, 4) });
  // crontab is setgid crontab: it writes into the spool folder users can't list.
  put("/usr/bin/crontab", { ...file("\u007fELF crontab", 0o2755, at(2024, 3, 31, 12, 0), { uid: 0, gid: 109 }), size: 39664 });
  put("/var", dir(0o755));
  put("/var/spool", dir(0o755));
  put("/var/spool/cron", dir(0o755));
  put("/var/spool/cron/crontabs", dir(0o1730, INSTALLED, { uid: 0, gid: 109 }));
  put("/var/lib", dir(0o755));
  put("/var/log", dir(0o775, at(2026, 11, 1, 0, 0), { uid: 0, gid: 4 }));
  put("/home", dir(0o755));
  put("/home/dev", dir(0o750, at(2026, 10, 20, 9, 30), DEV));
  put("/home/dev/.bashrc", file("# ~/.bashrc: run by bash for each new terminal\nexport PATH=\"$HOME/bin:$PATH\"\nalias ll='ls -alF'\nalias grep='grep --color=auto'\n", 0o644, at(2026, 10, 2, 11, 20), DEV));
  put("/home/dev/.profile", file('# ~/.profile: run when you log in\nif [ -f "$HOME/.bashrc" ]; then\n  . "$HOME/.bashrc"\nfi\n', 0o644, at(2026, 10, 2, 11, 20), DEV));
}

/** dev's laptop: the SSH lesson starts here, with a key the server already trusts. */
function seedLaptop(put: (path: string, node: Node) => void): void {
  const made = at(2026, 9, 15, 7, 52);
  put("/home/dev/.ssh", dir(0o700, at(2026, 10, 31, 18, 2), DEV));
  put("/home/dev/.ssh/id_ed25519", file(LAPTOP_KEY.priv, 0o600, made, DEV));
  put("/home/dev/.ssh/id_ed25519.pub", file(LAPTOP_KEY.pub, 0o644, made, DEV));
  put("/home/dev/.ssh/known_hosts", file(knownHostLine(SERVER_PUBLIC) + knownHostLine("shop-server"), 0o644, at(2026, 10, 31, 18, 2), DEV));
  put("/home/dev/Downloads", dir(0o755, at(2026, 10, 30, 12, 0), DEV));
  put("/home/dev/projects", dir(0o755, at(2026, 10, 31, 17, 40), DEV));
  put("/home/dev/projects/shop-api", dir(0o755, at(2026, 10, 31, 17, 40), DEV));
  put("/home/dev/projects/shop-api/package.json", file(PACKAGE_JSON.replace('"version": "1.4.2"', '"version": "1.4.3"'), 0o644, at(2026, 10, 31, 17, 40), DEV));
  put("/home/dev/projects/shop-api/server.js", file(SERVER_JS, 0o644, at(2026, 10, 2, 11, 20), DEV));
}

const NGINX_SITE = `server {
    listen 80;
    listen [::]:80;
    server_name api.tintelix.app;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
`;

export function seedMachine(fs: FileSystem, machine: Machine = "server"): void {
  const put = (path: string, node: Node) => fs.add(path, node);
  if (machine === "laptop") {
    seedBase(put, "laptop", `127.0.0.1 localhost\n127.0.1.1 laptop\n${SERVER_PUBLIC} shop-server\n`);
    seedLaptop(put);
    return;
  }
  seedBase(put, "shop-server", "127.0.0.1 localhost\n127.0.1.1 shop-server\n");
  const data = shopData();
  const log = accessLog();

  // export.py (PID 1488) has held this lock since 09:40; it removes it when asked to stop with SIGTERM.
  put("/tmp/export.lock", file("1488\n", 0o664, at(2026, 11, 1, 9, 40), DEV));
  put("/opt/reports", dir(0o755, at(2026, 10, 31, 16, 20), DEV));
  put("/opt/reports/export.py", file(EXPORT_PY, 0o644, at(2026, 10, 31, 16, 20), DEV));
  put("/srv/shop-api", dir(0o755, at(2026, 10, 2, 11, 20)));
  put("/srv/shop-api/server.js", file(SERVER_JS, 0o644, at(2026, 10, 2, 11, 20)));
  put("/srv/shop-api/package.json", file(PACKAGE_JSON, 0o644, at(2026, 10, 2, 11, 20)));

  put("/etc/crontab", file("# /etc/crontab: system-wide crontab\nSHELL=/bin/sh\n17 *  * * *  root  cd / && run-parts --report /etc/cron.hourly\n"));
  put("/etc/cron.d", dir(0o755, at(2026, 10, 28, 14, 20)));
  put("/etc/cron.d/shop-backup", file("# The shop's nightly database backup\n0 2 * * * root /home/dev/shop/scripts/backup.sh\n", 0o644, at(2026, 10, 28, 14, 20)));
  put("/etc/cron.hourly", dir(0o755));
  put("/etc/cron.hourly/.placeholder", file("# DO NOT EDIT OR REMOVE\n# This file is a simple placeholder to keep dpkg from removing this directory\n"));
  put("/etc/fstab", file("# <file system> <mount point> <type> <options> <dump> <pass>\nLABEL=cloudimg-rootfs  /  ext4  discard,errors=remount-ro  0 1\n"));
  put("/etc/systemd", dir(0o755));
  put("/etc/systemd/system", dir(0o755, at(2026, 10, 2, 11, 20)));
  put("/etc/systemd/system/shop-api.service", file(SHOP_API_UNIT, 0o644, at(2026, 10, 2, 11, 20)));
  put("/etc/systemd/system/multi-user.target.wants", dir(0o755, at(2026, 10, 2, 11, 20)));
  for (const [unit, target] of [
    ["cron.service", "/usr/lib/systemd/system/cron.service"],
    ["nginx.service", "/usr/lib/systemd/system/nginx.service"],
    ["shop-api.service", "/etc/systemd/system/shop-api.service"],
    ["ssh.service", "/usr/lib/systemd/system/ssh.service"],
  ] as const)
    put(`/etc/systemd/system/multi-user.target.wants/${unit}`, { ...link(target), mtime: at(2026, 10, 2, 11, 20) });

  for (const [name, text] of Object.entries(UNIT_FILES)) put(`/usr/lib/systemd/system/${name}`, file(text, 0o644, at(2024, 4, 8, 15, 4)));
  put("/usr/share/postgresql-common", dir(0o755, at(2026, 9, 15, 8, 0)));
  put("/usr/share/postgresql-common/pg_wrapper", { ...file("#!/usr/bin/perl\n# pg_wrapper: run the PostgreSQL client tools for the right cluster\n", 0o755, at(2024, 3, 11, 9, 0)), size: 14596 });
  put("/usr/bin/pg_dump", { ...link("../share/postgresql-common/pg_wrapper"), mtime: at(2026, 9, 15, 8, 0) });

  put("/var/backups", dir(0o755, at(2026, 11, 1, 2, 0)));
  put("/var/log/shop", dir(0o750, at(2026, 10, 2, 11, 20), WWW));
  put("/var/log/shop/access.log", file(log.text, 0o640, log.last, WWW));
  put("/var/log/shop/error.log", file(ERRORS, 0o640, at(2026, 11, 1, 9, 47, 3), WWW));
  put("/var/www", dir(0o755));
  put("/var/www/html", dir(0o755, at(2026, 9, 15, 8, 0)));
  put("/var/www/html/index.html", file("<!doctype html>\n<title>Tintelix Shop</title>\n<p>The shop's new site is on its way.</p>\n", 0o644, at(2026, 9, 15, 8, 0)));

  put("/home/dev/shop", dir(0o755, at(2026, 10, 28, 14, 12), DEV));
  put(
    "/home/dev/shop/README.md",
    file("# Tintelix Shop\n\nThe shop's API runs on this server as the shop-api service.\n\n- data/: last night's CSV exports of the database\n- scripts/backup.sh: the nightly backup\n- .env: passwords and keys (keep it private)\n", 0o644, at(2026, 10, 20, 9, 30), DEV),
  );
  put("/home/dev/shop/.env", file("DATABASE_URL=postgres://shop:plum-river-42@localhost:5432/shop\nPAYMENT_API_KEY=pay_live_4f8a1c9e2b7d6a3f\nSESSION_SECRET=3c1e9a7f5b2d8e4a\n", 0o644, at(2026, 10, 28, 14, 5), DEV));
  put("/home/dev/shop/data", dir(0o755, at(2026, 11, 1, 2, 0), DEV));
  const exported = at(2026, 11, 1, 2, 0);
  put("/home/dev/shop/data/customers.csv", file(csv(["id", "name", "email", "city", "country", "signed_up"], data.customers.map((c) => [c.id, c.name, c.email, c.city, c.country, c.signed_up])), 0o644, exported, DEV));
  put("/home/dev/shop/data/products.csv", file(csv(["id", "name", "category", "price", "stock"], data.products.map((p) => [p.id, p.name, p.category, p.price, p.stock])), 0o644, exported, DEV));
  put("/home/dev/shop/data/orders.csv", file(csv(["id", "customer_id", "ordered_at", "status", "total", "coupon"], data.orders.map((o) => [o.id, o.customer_id, o.ordered_at, o.status, o.total, o.coupon])), 0o644, exported, DEV));
  put("/home/dev/shop/scripts", dir(0o755, at(2026, 10, 28, 14, 12), DEV));
  put("/home/dev/shop/scripts/backup.sh", file("#!/bin/bash\n# Nightly backup of the shop database.\nset -e\npg_dump shop | gzip > /var/backups/shop-$(date +%F).sql.gz\n", 0o644, at(2026, 10, 28, 14, 12), DEV));
  put("/etc/ssh/ssh_host_ed25519_key", file(privateHostKey(), 0o600, at(2026, 9, 15, 8, 0)));
  put("/etc/ssh/ssh_host_ed25519_key.pub", file(publicLine(HOST_KEY), 0o644, at(2026, 9, 15, 8, 0)));
  put("/etc/ssh/sshd_config.d", dir(0o755, at(2026, 9, 15, 8, 0)));
  put("/etc/ssh/sshd_config.d/60-cloudimg-settings.conf", file("PasswordAuthentication no\n", 0o644, at(2026, 9, 15, 8, 0)));
  put("/etc/nginx", dir(0o755, at(2026, 10, 2, 11, 20)));
  put("/etc/nginx/sites-available", dir(0o755, at(2026, 10, 2, 11, 20)));
  put("/etc/nginx/sites-available/shop-api", file(NGINX_SITE, 0o644, at(2026, 10, 2, 11, 20)));
  put("/etc/nginx/sites-enabled", dir(0o755, at(2026, 10, 2, 11, 20)));
  put("/etc/nginx/sites-enabled/shop-api", { ...link("/etc/nginx/sites-available/shop-api"), mtime: at(2026, 10, 2, 11, 20) });
  // cloud-init put the laptop's public key here when the server was made.
  put("/home/dev/.ssh", dir(0o700, at(2026, 9, 15, 8, 0), DEV));
  put("/home/dev/.ssh/authorized_keys", file(LAPTOP_KEY.pub, 0o600, at(2026, 9, 15, 8, 0), DEV));
}
