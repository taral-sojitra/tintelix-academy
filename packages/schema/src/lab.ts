import { z } from "zod";

/** The kinds of part a Design Lab design can hold; Users stands for the traffic. */
export const LabPartKind = z.enum(["users", "lb", "app", "cache", "db"]);
export type LabPartKind = z.infer<typeof LabPartKind>;

/** A box on the canvas: its kind, how many machines it stands for, and where it sits (world units). */
export const LabPart = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: LabPartKind,
  machines: z.number().int().min(0),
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
export const LabTraffic = z.object({ reads: z.number().positive(), writes: z.number().min(0), hitRate: z.number().min(0).max(1) });
export type LabTraffic = z.infer<typeof LabTraffic>;

/** A Design Lab challenge: the brief, the traffic, the goals, the design it starts from and the lesson's own. */
export const LabChallenge = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  oneLine: z.string().min(1),
  brief: z.array(z.string().min(1)).min(1),
  traffic: LabTraffic,
  goals: z.object({ p99Ms: z.number().positive(), machines: z.number().int().positive() }),
  start: LabDesign,
  reference: LabDesign,
  lessons: z.array(z.object({ subject: z.string(), slug: z.string() })).min(1),
});
export type LabChallenge = z.infer<typeof LabChallenge>;
