import { z } from "zod";

/** The kinds of part a Design Lab design can hold; Users stands for the traffic, and the payment partner is an outside service. */
export const LabPartKind = z.enum(["users", "lb", "app", "cache", "db", "gateway", "queue", "workers", "partner"]);
export type LabPartKind = z.infer<typeof LabPartKind>;

/** A box on the canvas: its kind, how many machines it stands for, and where it sits (world units). */
export const LabPart = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: LabPartKind,
  machines: z.number().int().min(0),
  /** A database split by key: how many shards, each with `machines` machines. */
  shards: z.number().int().min(1).max(8).optional(),
  /** An API gateway turns away what one client sends beyond the rate limit. */
  limit: z.boolean().optional(),
  /** App servers stop calling a failing payment partner and answer with the fallback. */
  breaker: z.boolean().optional(),
  x: z.number(),
  y: z.number(),
});
export type LabPart = z.infer<typeof LabPart>;

/** One part sends requests to another. */
export const LabLink = z.object({ from: z.string(), to: z.string() });
export type LabLink = z.infer<typeof LabLink>;

export const LabDesign = z.object({ parts: z.array(LabPart), links: z.array(LabLink) });
export type LabDesign = z.infer<typeof LabDesign>;

/** What the users send: reads and writes a second, and the share of reads a cache would answer. */
export const LabTraffic = z.object({
  reads: z.number().positive(),
  writes: z.number().min(0),
  hitRate: z.number().min(0).max(1),
  /** Every write starts a slow job of `ms` milliseconds ("email"), done inline or by workers. */
  job: z.object({ ms: z.number().positive(), noun: z.string().min(1) }).optional(),
  /** One client sends this many extra reads a second. */
  flood: z.number().positive().optional(),
  /** Every write calls the payment partner, which takes `slowMs`. */
  partner: z.object({ slowMs: z.number().positive() }).optional(),
});
export type LabTraffic = z.infer<typeof LabTraffic>;

/** A Design Lab challenge: the brief, the traffic, the goals, the design it starts from and the lesson's own. */
export const LabChallenge = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  oneLine: z.string().min(1),
  brief: z.array(z.string().min(1)).min(1),
  traffic: LabTraffic,
  goals: z.object({
    p99Ms: z.number().positive(),
    machines: z.number().int().positive(),
    /** The design must keep the other goals with any one machine down. */
    oneDown: z.boolean().optional(),
    /** No read may come from a cache or a read replica. */
    freshReads: z.boolean().optional(),
  }),
  start: LabDesign,
  reference: LabDesign,
  lessons: z.array(z.object({ subject: z.string(), slug: z.string() })).min(1),
  /** Offers database shards. Only challenges that teach sharding do: elsewhere shards would skip the lesson's idea. */
  shards: z.boolean().optional(),
  /** The parts its palette offers; the four first-wave parts when left out. */
  parts: z.array(LabPartKind).min(1).optional(),
});
export type LabChallenge = z.infer<typeof LabChallenge>;
