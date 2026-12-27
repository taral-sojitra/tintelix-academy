import { formatOutput } from "@tintelix/schema/format";
import { lessons } from "../index";
import { bandwidthSteps } from "./bandwidth/steps";
import { dhcpModel } from "./dhcp/model";
import { dhcpSteps } from "./dhcp/steps";
import { httpSteps } from "./http/steps";
import { latencySteps } from "./latency/steps";
import { natSteps } from "./nat/steps";
import { osiSteps } from "./osi-model/steps";
import { subnetSteps } from "./subnetting/steps";
import { tcpIpCheatsheet } from "./tcp-ip-model/cheatsheet";
import { tcpIpSteps } from "./tcp-ip-model/steps";

type Step = { id: string; text: string[] };
const text = (steps: Step[], id: string) => steps.find((s) => s.id === id)!.text.join(" ");

// Slips found by PR 4's content check, read in the rendered lessons.
describe("Networks lesson text", () => {
  it("HTTP/1.1: says where the 800 ms comes from, including opening the other connections", () => {
    expect(text(httpSteps, "http1")).toContain("Opening the other connections takes 2 more round trips");
  });

  it("never puts \"a\" in front of a live number, which reads \"a 11\" or \"a 80\"", () => {
    expect(text(latencySteps, "cut-it")).toContain("has a round trip of **{edgeRttMs}**");
    expect(text(bandwidthSteps, "fill-the-pipe")).toContain("across a round trip of {rttMs}");
    expect(text(bandwidthSteps, "loss")).toContain("a round trip of **{rttMs}**");
    // Every step and cheatsheet in the subject, not just the ones the content check read.
    const net = lessons.filter((l) => l.id.startsWith("net-"));
    expect(net).toHaveLength(19);
    // Every string in the lesson: steps, notes, cheatsheet, scene tiles, control readouts; "A {" at a sentence start too.
    const strings = (x: unknown): string[] => (typeof x === "string" ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === "object" ? Object.values(x).flatMap(strings) : []);
    const found = net.flatMap((l) => strings(l).filter((t) => /\ba \*{0,2}\{/i.test(t)).map((t) => `${l.id}: ${t.slice(0, 60)}`));
    expect(found).toEqual([]);
  });

  it("NAT: the 32 homes on one carrier-grade address include yours", () => {
    expect(text(natSteps, "isp-scale")).toContain("shared by about **{homesPerIp}** homes");
  });

  it("TCP/IP: counts fresh Ethernet headers, the first written by the sender, not rewrites", () => {
    expect(text(tcpIpSteps, "end-to-end")).toContain("Every link gets a fresh Ethernet header, {linkWrites} in all");
    expect(JSON.stringify(tcpIpCheatsheet)).not.toContain("rewritten {linkWrites} times");
  });

  it("subnetting: compares A's result with B's, rather than calling them the same", () => {
    expect(text(subnetSteps, "same-or-not")).toContain("If the results match, they share a subnet");
  });

  it("OSI: a 3,000-byte request is explained by its headers and cookies", () => {
    expect(text(osiSteps, "one-message")).toContain("with its headers and cookies");
  });

  it("DHCP: the day-long lease figure is a day's, not the current lease's", () => {
    expect(text(dhcpSteps, "the-pool")).toContain("**{dayFailPct}** of newcomers find no address left");
    const day = dhcpModel.run({ ...dhcpModel.defaults }) as Record<string, number>;
    expect(formatOutput("dayFailPct", day.dayFailPct!)).toBe("67%");
    const long = dhcpModel.run({ ...dhcpModel.defaults, leaseHours: 24 }) as Record<string, number>;
    expect(long.dayFailPct).toBe(long.failPct);
  });
});
