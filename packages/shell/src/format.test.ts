import { describe, expect, it } from "vitest";
import { columns, humanSize, lsDate, needsQuote, quoteName } from "./format";

const NOW = 1793527200;
const ROOT = ["bin", "boot", "dev", "etc", "home", "lib", "media", "mnt", "opt", "proc", "root", "run", "sbin", "srv", "sys", "tmp", "usr", "var"];
const ETC =
  "adduser.conf alternatives apt bash.bashrc ca-certificates cron.d cron.daily crontab default environment fstab group gshadow host.conf hostname hosts init.d issue ld.so.conf locale.gen localtime login.defs logrotate.d machine-id mime.types netplan network networks nsswitch.conf os-release pam.d passwd profile profile.d resolv.conf security services shadow shells skel ssh ssl sudoers sudoers.d sysctl.conf systemd timezone".split(" ");

// Every expected layout below was printed by GNU ls 9.4 in an 80-column terminal, tabs expanded.
describe("columns, as GNU ls lays out names for a terminal", () => {
  it("fits / in two rows", () => {
    expect(columns(ROOT)).toBe("bin   dev  home  media  opt   root  sbin  sys  usr\nboot  etc  lib   mnt    proc  run   srv   tmp  var\n");
  });

  it("fills columns top to bottom: 48 names of /etc in 5 columns of 10", () => {
    const lines = columns(ETC).split("\n");
    expect(lines).toHaveLength(11);
    expect(lines[0]).toBe("adduser.conf     fstab       localtime      pam.d        ssh");
    expect(lines[4]).toBe("ca-certificates  hostname    mime.types     resolv.conf  sysctl.conf");
    expect(lines[9]).toBe("environment      locale.gen  os-release     skel");
    expect(lines[10]).toBe("");
  });

  it("keeps a line shorter than the width: 79 fits, 80 doesn't", () => {
    expect(columns(["a".repeat(38), "b".repeat(39)]).split("\n")).toHaveLength(2);
    expect(columns(["a".repeat(39), "b".repeat(39)]).split("\n")).toHaveLength(3);
    expect(columns([])).toBe("");
    const letters = [..."abcdefghijklmnopqrstuvwxyz"];
    expect(columns(["0", ...letters])).toBe("0  a  b  c  d  e  f  g  h  i  j  k  l  m  n  o  p  q  r  s  t  u  v  w  x  y  z\n");
    expect(columns(["0", "1", ...letters])).toBe("0  a  c  e  g  i  k  m  o  q  s  u  w  y\n1  b  d  f  h  j  l  n  p  r  t  v  x  z\n");
  });
});

describe("ls -l dates", () => {
  it("show the time for the last six months, and the year otherwise", () => {
    expect(lsDate(NOW - 4 * 86400 + 4 * 3600 + 300, NOW)).toBe("Oct 28 14:05");
    expect(lsDate(Date.UTC(2026, 3, 12, 11) / 1000, NOW)).toBe("Apr 12  2026");
    expect(lsDate(Date.UTC(2025, 2, 2, 8) / 1000, NOW)).toBe("Mar  2  2025");
    expect(lsDate(NOW, NOW)).toBe("Nov  1 10:00");
    expect(lsDate(NOW + 1, NOW)).toBe("Nov  1  2026");
  });
});

describe("sizes and names", () => {
  it("round human sizes up, as ls -h does", () => {
    expect([812, 1543, 5021, 4096, 12390, 3 * 1048576, 1024, 10189].map(humanSize)).toEqual(["812", "1.6K", "5.0K", "4.0K", "13K", "3.0M", "1.0K", "10K"]);
  });

  it("quote names a shell would split, as GNU's shell-escape style does", () => {
    expect([quoteName("my file"), quoteName("it's"), quoteName("notes.txt"), quoteName("a-b_c.d@e")]).toEqual(["'my file'", "\"it's\"", "notes.txt", "a-b_c.d@e"]);
    expect([needsQuote("plain"), needsQuote("has space")]).toEqual([false, true]);
    // From GNU ls 9.4 in C.UTF-8: these always quote, # and ~ only at the start, the rest stay plain.
    const quoted = ["a=b", "x^y", "a b", "a!b", "#a", "~a", "it's", "it's $x"].map(quoteName);
    expect(quoted).toEqual(["'a=b'", "'x^y'", "'a b'", "'a!b'", "'#a'", "'~a'", "\"it's\"", "'it'\\''s $x'"]);
    expect(["café", "a]", "{a}", "a#b", "a~b", "a%b", "a+b", "a,b", "a:b", "a@b"].map(quoteName)).toEqual(["café", "a]", "{a}", "a#b", "a~b", "a%b", "a+b", "a,b", "a:b", "a@b"]);
  });
});
