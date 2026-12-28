import { linuxLessons } from "../index";

const body = (lesson: string, step: string) => linuxLessons.find((l) => l.id === lesson)!.walk.find((s) => s.id === step)!.body;

describe("Linux lesson slips the Practice content check found", () => {
  it("says the server's ~/.ssh holds the public key, as the SSH lesson teaches the private one never leaves the laptop", () => {
    expect(body("linux-ls-cd-pwd", "hidden")).toContain("`.ssh` with the public key that lets you log in");
  });

  it("says plainly which addresses outside traffic can reach", () => {
    expect(body("linux-network-tools", "local-only")).toContain("listens on an address that traffic from outside can reach");
  });

  it("reads all five journal lines up from the bottom, the old process stopping included", () => {
    expect(body("linux-systemd", "journal")).toContain("node listening again, systemd starting it, the old one stopped, the restart job, and the CPU time");
  });
});
