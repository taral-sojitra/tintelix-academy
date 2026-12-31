import { describe, expect, it } from "vitest";
import { orderEmails, apiFlood, partnerBreaker, SLOTS, walletFresh } from "@tintelix/content/lab";
import type { LabDesign } from "@tintelix/schema";
import { clampTraffic, fitFree, FREE_START, FREE_TRAFFIC } from "./free";
import { decodeShare, encodeShare } from "./share";

const EXAMPLE = "v1~r2500w500h0e40~u.24.174_l1.230.300_a3.436.174_d1.680.278_q1.680.174_w3.905.174~ul.la.ad.aq.qw";

describe("share links", () => {
  it("encodes the spec's example exactly", () => {
    expect(encodeShare({ design: orderEmails.reference, traffic: orderEmails.traffic })).toBe(EXAMPLE);
    expect(decodeShare(`#${EXAMPLE}`)).toEqual({ design: orderEmails.reference, traffic: orderEmails.traffic });
  });

  it("round-trips every part, switch, shard count and extra", () => {
    const all: LabDesign = {
      parts: [
        { id: "users", kind: "users", machines: 0, x: 24, y: 174 },
        { id: "gateway", kind: "gateway", machines: 3, limit: true, ...SLOTS.gateway },
        { id: "app", kind: "app", machines: 12, breaker: true, x: 436.4, y: 173.6 },
        { id: "cache", kind: "cache", machines: 2, ...SLOTS.cache },
        { id: "db", kind: "db", machines: 4, shards: 6, ...SLOTS.db },
        { id: "queue", kind: "queue", machines: 1, ...SLOTS.queue },
        { id: "workers", kind: "workers", machines: 20, ...SLOTS.workers },
        { id: "lb", kind: "lb", machines: 2, x: 0, y: 336 },
        { id: "partner", kind: "partner", machines: 0, ...SLOTS.partner },
      ],
      links: ["users>gateway", "gateway>app", "app>cache", "cache>db", "app>db", "app>queue", "queue>workers", "app>partner", "lb>app"].map((l) => ({ from: l.split(">")[0]!, to: l.split(">")[1]! })),
    };
    const traffic = { reads: 50000, writes: 0, hitRate: 0.35, job: { ms: 5, noun: "email" }, flood: 100000, partner: { slowMs: 10000 } };
    const code = encodeShare({ design: all, traffic });
    expect(code).toContain("a12B.436.174");
    expect(code).toContain("d4s6.680.278");
    expect(code).toContain("g3L.230.40");
    expect(code).toContain("p.905.40");
    const back = decodeShare(code)!;
    expect(back.traffic).toEqual(traffic);
    expect(back.design).toEqual(fitFree(all, traffic));
    expect(encodeShare(back)).toBe(code);
    for (const c of [apiFlood, partnerBreaker, walletFresh]) expect(decodeShare(encodeShare({ design: c.reference, traffic: c.traffic }))).toEqual({ design: c.reference, traffic: c.traffic });
    expect(decodeShare(encodeShare({ design: FREE_START, traffic: FREE_TRAFFIC }))).toEqual({ design: FREE_START, traffic: FREE_TRAFFIC });
  });

  it("refuses a link that doesn't match the format", () => {
    const bad = [
      "",
      "#",
      "v1",
      "#v2~r1w1h0~u.24.174~",
      "v1~r1w1~u.24.174~",
      "v1~rxw1h0~u.24.174~",
      "v1~r1w1h0~z1.0.0_u.24.174~",
      "v1~r1w1h0~u.24.174_a1.4x.2~",
      "v1~r1w1h0~u.24.174__a1.4.2~",
      "v1~r1w1h0~u.24.174_a1.4.2~uz",
      "v1~r1w1h0~a1.4.2~",
      "v1~r1w1h0~u.24.174_a1.4.2_a2.4.2~ua",
      "v1~r1w1h0~u.24.174_a999.4.2~ua",
      `v1~r1w1h0~u.24.174~${"ua.".repeat(1000)}ua`,
    ];
    for (const b of bad) expect(decodeShare(b), b).toBeNull();
  });

  it("repairs what it can", () => {
    // A link to a part that isn't there goes; partner traffic brings the partner; numbers are clamped.
    const r = decodeShare("v1~r999999w60000h120e5000f500000p99999~u.24.174_a3.436.174_d1.680.278~ua.ad.aq.lc")!;
    // The partner the traffic brings back comes linked from the app servers.
    expect(r.design.links).toEqual([{ from: "users", to: "app" }, { from: "app", to: "db" }, { from: "app", to: "partner" }]);
    expect(r.design.parts.find((p) => p.kind === "partner")).toEqual({ id: "partner", kind: "partner", machines: 0, ...SLOTS.partner });
    expect(r.traffic).toEqual({ reads: 100000, writes: 50000, hitRate: 1, job: { ms: 1000, noun: "email" }, flood: 100000, partner: { slowMs: 10000 } });
    // A partner with no partner traffic goes; machines and positions are kept in range.
    const s = decodeShare("v1~r0w0h0~u.24.174_a40.9999.9999_p.905.40~ua.ap")!;
    expect(s.traffic.reads).toBe(1);
    expect(s.design.parts.map((p) => p.kind)).toEqual(["users", "app"]);
    expect(s.design.parts[1]).toMatchObject({ machines: 20, x: 1120 - 190, y: 420 - 84 });
  });

  it("clamps traffic into the panel's ranges and rounds the hit rate to a whole percent", () => {
    expect(clampTraffic({ reads: 0.4, writes: -3, hitRate: 0.333 })).toEqual({ reads: 1, writes: 0, hitRate: 0.33 });
  });

  it("opens links a chat app has changed", () => {
    const want = decodeShare(EXAMPLE);
    expect(decodeShare(EXAMPLE.replace(/~/g, "%7E"))).toEqual(want);
    expect(decodeShare(`${EXAMPLE})`)).toEqual(want);
    expect(decodeShare(`${EXAMPLE},`)).toEqual(want);
    expect(decodeShare("v1~r100w0h0~u.24.174_a1.436.174_d1.680.278~ua")).not.toBeNull();
    // Cut off before its parts, a link still can't be read; a broken %-escape is just unreadable.
    expect(decodeShare("v1~r100w0h0")).toBeNull();
    expect(decodeShare("v1~r100w0h0~")).toBeNull();
    expect(decodeShare("v1%E0%A4~r1w1h0~u.24.174~")).toBeNull();
  });

  it("clamps shard counts in a link", () => {
    const shards = (s: string) => decodeShare(`v1~r100w0h0~u.24.174_a1.436.174_d2${s}.680.278~ua.ad`)!.design.parts.find((p) => p.kind === "db")!.shards;
    expect(shards("s0")).toBeUndefined();
    expect(shards("s9")).toBe(8);
  });

  it("can't read a link cut off inside its parts, or right after a link's full stop", () => {
    const code = EXAMPLE;
    const partsEnd = code.lastIndexOf("~");
    for (let cut = code.indexOf("~", 3) + 1; cut < partsEnd; cut++) expect(decodeShare(code.slice(0, cut)), code.slice(0, cut)).toBeNull();
    expect(decodeShare(code.slice(0, code.lastIndexOf(".") + 1))).toBeNull();
  });

  it("ends a design with no links in a character link finders keep, and still reads the old ending", () => {
    const lonely = { design: { ...FREE_START, links: [] }, traffic: FREE_TRAFFIC };
    const code = encodeShare(lonely);
    expect(code.endsWith("~-")).toBe(true);
    expect(decodeShare(code)!.design.links).toEqual([]);
    expect(decodeShare(code.slice(0, -1))).toEqual(decodeShare(code));
  });
});

