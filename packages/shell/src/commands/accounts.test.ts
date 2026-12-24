import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];

describe("id", () => {
  it("prints your ids and groups, or one part of them", () => {
    const sh = createShell();
    expect(outcome(sh.run("id"))).toEqual(["uid=1000(dev) gid=1000(dev) groups=1000(dev),4(adm),27(sudo)\n", "", 0]);
    expect(["id -u", "id -g", "id -G", "id -un", "id -gn", "id -Gn"].map((l) => sh.run(l).stdout)).toEqual(["1000\n", "1000\n", "1000 4 27\n", "dev\n", "dev\n", "dev adm sudo\n"]);
  });

  it("looks up another user by name or number", () => {
    const sh = createShell();
    expect(sh.run("id www-data").stdout).toBe("uid=33(www-data) gid=33(www-data) groups=33(www-data)\n");
    expect(sh.run("id 0").stdout).toBe("uid=0(root) gid=0(root) groups=0(root)\n");
    expect(sh.run("id -u www-data").stdout).toBe("33\n");
    expect(outcome(sh.run("id nosuch"))).toEqual(["", "id: 'nosuch': no such user\n", 1]);
  });

  it("refuses what GNU refuses", () => {
    const sh = createShell();
    expect(outcome(sh.run("id -n"))).toEqual(["", "id: cannot print only names or real IDs in default format\n", 1]);
    expect(sh.run("id -u -g").stderr).toBe('id: cannot print "only" of more than one choice\n');
  });
});

describe("groups", () => {
  it("names your groups, or each user's with their name first", () => {
    const sh = createShell();
    expect(sh.run("groups").stdout).toBe("dev adm sudo\n");
    expect(sh.run("groups www-data dev").stdout).toBe("www-data : www-data\ndev : dev adm sudo\n");
    expect(outcome(sh.run("groups nosuch"))).toEqual(["", "groups: 'nosuch': no such user\n", 1]);
  });
});

describe("getent", () => {
  it("prints lines of /etc/passwd and /etc/group by name or number", () => {
    const sh = createShell();
    expect(sh.run("getent passwd www-data").stdout).toBe("www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\n");
    expect(sh.run("getent passwd 1000 root").stdout).toBe("dev:x:1000:1000:Dev:/home/dev:/bin/bash\nroot:x:0:0:root:/root:/bin/bash\n");
    expect(sh.run("getent group adm").stdout).toBe("adm:x:4:dev\n");
    expect(sh.run("getent group").stdout).toBe(sh.run("cat /etc/group").stdout);
  });

  it("exits 2 for a missing key, and refuses an unknown database", () => {
    const sh = createShell();
    expect(outcome(sh.run("getent passwd nosuch"))).toEqual(["", "", 2]);
    expect(outcome(sh.run("getent hosts x"))).toEqual(["", "Unknown database: hosts\nTry `getent --help' or `getent --usage' for more information.\n", 1]);
    expect(sh.run("getent").stderr).toBe("getent: wrong number of arguments\nTry `getent --help' or `getent --usage' for more information.\n");
  });

  it("are programs in /usr/bin", () => {
    expect(createShell().run("which id groups getent").stdout).toBe("/usr/bin/id\n/usr/bin/groups\n/usr/bin/getent\n");
  });
});
