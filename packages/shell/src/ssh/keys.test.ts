import { describe, expect, it } from "vitest";
import { fingerprint, hashHost, hostMatches, keyFiles, makeKey, privateFile, publicLine, randomart, readPrivate, readPublic } from "./keys";

// Captured from ssh-keygen (OpenSSH_9.6p1 Ubuntu-3ubuntu13.20) in this session:
// ssh-keygen -t ed25519 -f ~/.ssh/deploy -N '' -C deploy@laptop
const DEPLOY_PRIVATE = `-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW
QyNTUxOQAAACD83uyUF6QBHD5aHKHLBOCLUdz9I68UX9GEnJ69HkewpQAAAJDSIuzF0iLs
xQAAAAtzc2gtZWQyNTUxOQAAACD83uyUF6QBHD5aHKHLBOCLUdz9I68UX9GEnJ69HkewpQ
AAAEB4BSpZ4li3+1rQM3HeA+NjgW3qeXoMUtuZalix21j5H/ze7JQXpAEcPlococsE4ItR
3P0jrxRf0YScnr0eR7ClAAAADWRlcGxveUBsYXB0b3A=
-----END OPENSSH PRIVATE KEY-----
`;
const DEPLOY_PUBLIC = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPze7JQXpAEcPlococsE4ItR3P0jrxRf0YScnr0eR7Cl deploy@laptop\n";
const DEPLOY_ART = [
  "+--[ED25519 256]--+",
  "|o.o +    oo.o..  |",
  "|oo X o   .oo.. . |",
  "|. B + o oo.  .  .|",
  "| o = o +o...+ o..|",
  "|  o =   So.+ * ..|",
  "| .   o . oo o .  |",
  "|  .   o E        |",
  "|   . . + .       |",
  "|    . . .        |",
  "+----[SHA256]-----+",
];
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

describe("OpenSSH keys", () => {
  it("reads a real private key, and writes it back byte for byte", () => {
    const key = readPrivate(DEPLOY_PRIVATE)!;
    expect(publicLine(key)).toBe(DEPLOY_PUBLIC);
    expect(key.comment).toBe("deploy@laptop");
    expect(privateFile(key, 0xd222ecc5)).toBe(DEPLOY_PRIVATE);
    expect(DEPLOY_PRIVATE.length).toBe(399);
    expect(readPublic(DEPLOY_PUBLIC)!.comment).toBe("deploy@laptop");
  });

  it("fingerprints a key as ssh-keygen -l does", () => {
    expect(fingerprint(readPublic(DEPLOY_PUBLIC)!.blob)).toBe("SHA256:u7AIlD3AliWbEmLd9tUl3XtKWji2yCFZTLtCa6BEvn8");
  });

  it("draws OpenSSH's randomart from the fingerprint", () => {
    expect(randomart(fromB64("u7AIlD3AliWbEmLd9tUl3XtKWji2yCFZTLtCa6BEvn8="))).toEqual(DEPLOY_ART);
  });

  it("hashes a known_hosts name as HashKnownHosts does, and matches entries", () => {
    // Captured: ssh added '[127.0.0.1]:2222' to known_hosts as this line's first field.
    expect(hashHost("[127.0.0.1]:2222", fromB64("oOpPfhmLyxv+1xe3mJwJpk8mgV4="))).toBe("|1|oOpPfhmLyxv+1xe3mJwJpk8mgV4=|P+ZiREkjUVCUx63i0H4U1S+XjkY=");
    expect(hostMatches("|1|h4NdDoNDimG9gdvB0LUwOlfPTPA=|+tYthnMeJ0f1Ad4PsE/WyW7l4eQ=", "[127.0.0.1]:2222")).toBe(true);
    expect(hostMatches("|1|h4NdDoNDimG9gdvB0LUwOlfPTPA=|+tYthnMeJ0f1Ad4PsE/WyW7l4eQ=", "[localhost]:2222")).toBe(false);
    expect(hostMatches("shop-server,198.51.100.24", "198.51.100.24")).toBe(true);
    expect(hostMatches("*.tintelix.app", "api.tintelix.app")).toBe(true);
  });

  it("makes the same key for the same command on any machine", () => {
    const a = makeKey("laptop", "/home/dev/.ssh/ci", "dev@laptop");
    expect(makeKey("laptop", "/home/dev/.ssh/ci", "dev@laptop")).toEqual(a);
    expect(makeKey("laptop", "/home/dev/.ssh/cj", "dev@laptop").pub).not.toEqual(a.pub);
    expect(makeKey("laptop", "/home/dev/.ssh/ci", "ci").pub).not.toEqual(a.pub);
    expect(readPrivate(privateFile(a))).toEqual(a);
  });

  it("writes files the sizes OpenSSH writes", () => {
    const size = (comment: string) => keyFiles("laptop", "/home/dev/.ssh/k", comment);
    expect([size("deploy@laptop").priv.length, size("dev@vm").priv.length, size("ci").priv.length]).toEqual([399, 399, 387]);
    expect([size("deploy@laptop").pub.length, size("ci").pub.length]).toEqual([95, 84]);
  });
});
