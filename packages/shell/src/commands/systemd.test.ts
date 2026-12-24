import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const notes = (r: { chunks: { stream: string; text: string }[] }) => r.chunks.filter((c) => c.stream === "note").map((c) => c.text).join("");
const lines = (...xs: string[]) => xs.map((x) => `${x}\n`).join("");
const STARTED = "Nov 01 06:12:04 shop-server systemd[1]: Started shop-api.service - Tintelix shop API.";
const LISTENING = "Nov 01 06:12:04 shop-server node[812]: shop-api listening on 127.0.0.1:3000";

describe("systemctl status", () => {
  it("shows a running service in systemd 255's layout, with its last journal lines", () => {
    const r = createShell().run("systemctl status shop-api");
    expect(outcome(r)).toEqual([
      lines(
        "● shop-api.service - Tintelix shop API",
        "     Loaded: loaded (/etc/systemd/system/shop-api.service; enabled; preset: enabled)",
        "     Active: active (running) since Sun 2026-11-01 06:12:04 UTC; 3h 47min ago",
        "   Main PID: 812 (node)",
        "      Tasks: 11 (limit: 2275)",
        "     Memory: 60.0M (peak: 64.2M)",
        "        CPU: 2min 13.551s",
        "     CGroup: /system.slice/shop-api.service",
        "             └─812 /usr/bin/node /srv/shop-api/server.js",
        "",
        "Nov 01 06:12:04 shop-server systemd[1]: Started shop-api.service - Tintelix…API.",
        LISTENING,
      ),
      "",
      0,
    ]);
  });

  it("quotes retitled processes in the tree and cuts long lines at a terminal", () => {
    const sh = createShell();
    const out = sh.run("systemctl status nginx").stdout.split("\n");
    expect(out[0]).toBe("● nginx.service - A high performance web server and a reverse proxy server");
    const master = out.find((l) => l.includes("├─701"))!;
    expect(master).toBe('             ├─701 "nginx: master process /usr/sbin/nginx -g daemon on; master_…');
    expect(master.length).toBe(80);
    expect(out).toContain('             └─703 "nginx: worker process"');
    expect(sh.run("systemctl status nginx | cat").stdout).toContain('             ├─701 "nginx: master process /usr/sbin/nginx -g daemon on; master_process on;"\n');
    expect(outcome(sh.run("systemctl status nope"))).toEqual(["", "Unit nope.service could not be found.\n", 4]);
  });
});

describe("starting, stopping and restarting", () => {
  it("needs root to change a service, and says so", () => {
    const r = createShell().run("systemctl restart shop-api");
    expect(outcome(r)).toEqual(["", "Failed to restart shop-api.service: Interactive authentication required.\nSee system logs and 'systemctl status shop-api.service' for details.\n", 1]);
    expect(notes(r)).toMatch(/sudo/);
  });

  it("restarts with a new main PID and writes it to the journal", () => {
    const sh = createShell();
    expect(outcome(sh.run("sudo systemctl restart shop-api"))).toEqual(["", "", 0]);
    expect(sh.run("pgrep -a node").stdout).toBe("2041 /usr/bin/node /srv/shop-api/server.js\n");
    expect(sh.run("journalctl -u shop-api -n 6").stdout).toBe(
      lines(
        "Nov 01 10:00:00 shop-server systemd[1]: Stopping shop-api.service - Tintelix shop API...",
        "Nov 01 10:00:00 shop-server systemd[1]: shop-api.service: Deactivated successfully.",
        "Nov 01 10:00:00 shop-server systemd[1]: Stopped shop-api.service - Tintelix shop API.",
        "Nov 01 10:00:00 shop-server systemd[1]: shop-api.service: Consumed 2min 13.551s CPU time.",
        "Nov 01 10:00:00 shop-server systemd[1]: Started shop-api.service - Tintelix shop API.",
        "Nov 01 10:00:00 shop-server node[2041]: shop-api listening on 127.0.0.1:3000",
      ),
    );
    expect(sh.run("systemctl status shop-api").stdout.split("\n").slice(2, 4)).toEqual(["     Active: active (running) since Sun 2026-11-01 10:00:00 UTC; 1s ago", "   Main PID: 2041 (node)"]);
  });

  it("stops and starts", () => {
    const sh = createShell();
    sh.run("sudo systemctl stop shop-api");
    expect(outcome(sh.run("systemctl is-active shop-api"))).toEqual(["inactive\n", "", 3]);
    expect(sh.run("pgrep node").exit).toBe(1);
    const status = sh.run("systemctl status shop-api");
    expect(status.exit).toBe(3);
    expect(status.stdout.split("\n").slice(0, 3)).toEqual(["○ shop-api.service - Tintelix shop API", "     Loaded: loaded (/etc/systemd/system/shop-api.service; enabled; preset: enabled)", "     Active: inactive (dead) since Sun 2026-11-01 10:00:00 UTC; 1s ago"]);
    sh.run("sudo systemctl start shop-api");
    expect(sh.run("systemctl is-active shop-api").stdout).toBe("active\n");
    expect(sh.run("pgrep node").stdout).toBe("2041\n");
  });

  it("restarts after a crash, not after a clean exit (Review Focus 3)", () => {
    const sh = createShell();
    sh.run("sudo kill -9 812");
    const st = sh.run("systemctl status shop-api").stdout.split("\n");
    expect(st.slice(2, 4)).toEqual(["     Active: active (running) since Sun 2026-11-01 10:00:02 UTC; 1s ago", "   Main PID: 2041 (node)"]);
    expect(sh.run("journalctl -u shop-api -n 7").stdout).toBe(
      lines(
        "Nov 01 10:00:00 shop-server systemd[1]: shop-api.service: Main process exited, code=killed, status=9/KILL",
        "Nov 01 10:00:00 shop-server systemd[1]: shop-api.service: Failed with result 'signal'.",
        "Nov 01 10:00:00 shop-server systemd[1]: shop-api.service: Consumed 2min 13.551s CPU time.",
        "Nov 01 10:00:02 shop-server systemd[1]: shop-api.service: Scheduled restart job, restart counter is at 1.",
        "Nov 01 10:00:02 shop-server systemd[1]: Stopped shop-api.service - Tintelix shop API.",
        "Nov 01 10:00:02 shop-server systemd[1]: Started shop-api.service - Tintelix shop API.",
        "Nov 01 10:00:02 shop-server node[2041]: shop-api listening on 127.0.0.1:3000",
      ),
    );
    const same = createShell();
    expect(same.run("sudo kill -9 812 && systemctl is-active shop-api").stdout).toBe("activating\n");
    const clean = createShell();
    clean.run("sudo kill 812");
    expect(clean.run("systemctl is-active shop-api").stdout).toBe("inactive\n");
    expect(clean.run("journalctl -u shop-api -n 2").stdout).toBe(lines("Nov 01 10:00:00 shop-server systemd[1]: shop-api.service: Deactivated successfully.", "Nov 01 10:00:00 shop-server systemd[1]: shop-api.service: Consumed 2min 13.551s CPU time."));
  });

  it("ends the rest of a unit when its main process dies", () => {
    const sh = createShell();
    sh.run("sudo kill -9 701");
    expect(sh.run("pgrep nginx").exit).toBe(1);
    expect(outcome(sh.run("systemctl is-active nginx"))).toEqual(["failed\n", "", 3]);
    sh.run("sudo systemctl restart nginx");
    expect(sh.run("pgrep nginx").stdout).toBe(lines("2041", "2042", "2043"));
  });
});

describe("enabling at boot", () => {
  it("enables and disables with systemd's own lines, through the wants link", () => {
    const sh = createShell();
    expect(outcome(sh.run("systemctl is-enabled shop-api"))).toEqual(["enabled\n", "", 0]);
    expect(outcome(sh.run("sudo systemctl disable shop-api"))).toEqual(["", 'Removed "/etc/systemd/system/multi-user.target.wants/shop-api.service".\n', 0]);
    expect(outcome(sh.run("systemctl is-enabled shop-api"))).toEqual(["disabled\n", "", 1]);
    expect(sh.run("ls /etc/systemd/system/multi-user.target.wants").stdout).toBe("cron.service  nginx.service  ssh.service\n");
    expect(outcome(sh.run("sudo systemctl enable shop-api"))).toEqual(["", "Created symlink /etc/systemd/system/multi-user.target.wants/shop-api.service → /etc/systemd/system/shop-api.service.\n", 0]);
    expect(outcome(sh.run("sudo systemctl enable shop-api"))).toEqual(["", "", 0]);
    expect(outcome(sh.run("systemctl is-enabled nope"))).toEqual(["not-found\n", "", 4]);
    expect(outcome(sh.run("sudo systemctl disable nope"))).toEqual(["", "Failed to disable unit, unit nope.service does not exist.\n", 1]);
  });

  it("prints a unit file with cat", () => {
    expect(createShell().run("systemctl cat shop-api").stdout).toBe(
      lines("# /etc/systemd/system/shop-api.service", "[Unit]", "Description=Tintelix shop API", "After=network.target postgresql.service", "", "[Service]", "User=www-data", "WorkingDirectory=/srv/shop-api", "ExecStart=/usr/bin/node /srv/shop-api/server.js", "Restart=on-failure", "RestartSec=2", "", "[Install]", "WantedBy=multi-user.target"),
    );
  });
});

describe("journalctl", () => {
  it("prints a unit's lines, the last few, newest first, or none", () => {
    const sh = createShell();
    expect(sh.run("journalctl -u shop-api").stdout).toBe(lines(STARTED, LISTENING));
    expect(sh.run("journalctl -u cron -n 3").stdout).toBe(
      lines("Nov 01 09:17:00 shop-server CRON[1325]: pam_unix(cron:session): session opened for user root(uid=0) by (uid=0)", "Nov 01 09:17:00 shop-server CRON[1326]: (root) CMD (cd / && run-parts --report /etc/cron.hourly)", "Nov 01 09:17:00 shop-server CRON[1325]: pam_unix(cron:session): session closed for user root"),
    );
    expect(sh.run("journalctl -u shop-api -r -n 1").stdout).toBe(`${LISTENING}\n`);
    expect(sh.run("journalctl -u shop-api --since '2026-11-01 07:00'").stdout).toBe("-- No entries --\n");
    expect(sh.run("journalctl -n 1").stdout).toMatch(/sshd\[1402\]/);
    const f = sh.run("journalctl -f -u shop-api");
    expect(f.stdout).toBe(lines(STARTED, LISTENING));
    expect(notes(f)).toMatch(/Ctrl\+C/);
  });

  it("are programs in /usr/bin", () => {
    expect(createShell().run("which systemctl journalctl").stdout).toBe("/usr/bin/systemctl\n/usr/bin/journalctl\n");
  });

  it("restarts ssh without ending your login session, which lives outside the unit and passes to PID 1 (final review)", () => {
    const sh = createShell();
    expect(sh.run("systemctl status ssh").stdout).not.toContain("sshd: dev");
    sh.run("sudo systemctl restart ssh");
    expect(sh.run("ps -o pid,ppid,cmd -p 1402,1466").stdout).toBe(lines("    PID    PPID CMD", "   1402       1 sshd: dev [priv]", "   1466    1402 sshd: dev@pts/0"));
  });

});
