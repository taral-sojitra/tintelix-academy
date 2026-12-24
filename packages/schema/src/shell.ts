import { z } from "zod";

const oneLine = z.string().min(1).regex(/^[^\n]*$/, { message: "one command line" });

/**
 * One task in a Linux lesson. After each command the learner runs, their machine is compared with a fresh machine that
 * ran the solution, by output, by files or by folder (the Linux design, "Tasks and the checker").
 */
export const ShellTask = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    prompt: z.string().min(1),
    /** Typed at the prompt when the task opens; it runs, and doesn't pass. */
    starter: oneLine,
    hint: z.string().min(1),
    solution: oneLine,
    /**
     * output: the last command prints what the solution prints; files: the paths end the same; folder: the same working
     * folder; processes: the same processes run (by command, not PID) and the services stand the same; environment:
     * the named variables match; script: the files, run by each probe in a fresh machine, behave as the solution's.
     */
    check: z.enum(["output", "files", "folder", "processes", "environment", "script"]),
    /** The paths a files task compares, or the files a script task copies into a fresh machine to run, ~ allowed. */
    paths: z.array(z.string().min(1)).min(1).optional(),
    /** An environment task's variables: set or not, their values, and whether they're exported. */
    variables: z.array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/)).min(1).optional(),
    /** A script task's command lines, run against the learner's script and the solution's: output and status compared. */
    probes: z.array(oneLine).min(1).optional(),
  })
  .refine((t) => (t.check === "files" || t.check === "script") === !!t.paths, { message: "files and script tasks name their paths, and only they do" })
  .refine((t) => (t.check === "script") === !!t.probes, { message: "a script task names its probes, and only a script task does" })
  .refine((t) => (t.check === "environment") === !!t.variables, { message: "an environment task names its variables, and only an environment task does" });
export type ShellTask = z.infer<typeof ShellTask>;

export const ShellStepTag = z.enum(["concept", "command", "predict", "watch-out", "pattern"]);
export type ShellStepTag = z.infer<typeof ShellStepTag>;

export const ShellStep = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  tag: ShellStepTag,
  title: z.string().min(1),
  /** Markdown, one to three sentences. */
  body: z.string().min(1),
  /** The command lines the step runs on a fresh machine, one per line. */
  commands: z.string().min(1).optional(),
  /** Lines of commands to highlight, counted from 1. */
  hl: z.array(z.number().int().positive()).optional(),
  /** What the body claims about the last command, checked against the real run. */
  expect: z
    .object({
      exit: z.number().int().min(0).optional(),
      stdout: z.string().optional(),
      /** Phrases in what the last command printed, output or errors. */
      contains: z.array(z.string().min(1)).optional(),
      cwd: z.string().min(1).optional(),
    })
    .optional(),
  predict: z.object({ ask: z.string().min(1), options: z.array(z.string().min(1)).min(2).max(4), answer: z.number().int().min(0), why: z.string().min(1) }).optional(),
  /** What the panels show, in words, for screen readers and "Describe this step". */
  summary: z.string().min(1),
});
export type ShellStep = z.infer<typeof ShellStep>;

const MAX_STEP_TITLE = 60;

function problems(walk: ShellStep[], tasks: ShellTask[]): string[] {
  const out: string[] = [];
  if (walk.length < 6 || walk.length > 12) out.push("a walk has 6 to 12 steps");
  if (!walk.some((s) => s.tag === "predict")) out.push("a walk needs a predict step");
  if (!walk.some((s) => s.tag === "watch-out")) out.push("a walk needs a watch-out step");
  const seen = new Set<string>();
  for (const s of walk) {
    const say = (m: string) => out.push(`step ${s.id}: ${m}`);
    if (seen.has(s.id)) out.push(`step id ${s.id} is used twice`);
    seen.add(s.id);
    if (s.tag === "concept" && s.commands) say("a concept step has no commands");
    if (s.tag !== "concept" && !s.commands) say(`a ${s.tag} step needs commands`);
    if (s.tag === "predict" && !s.predict) say("a predict step needs predict");
    if (s.predict && s.predict.answer >= s.predict.options.length) say("the answer must be one of the options");
    if (s.title.length > MAX_STEP_TITLE) say(`keep the title to ${MAX_STEP_TITLE} characters`);
  }
  const ids = new Set<string>();
  for (const t of tasks) {
    if (ids.has(t.id)) out.push(`task id ${t.id} is used twice`);
    ids.add(t.id);
  }
  return out;
}

export const ShellLesson = z
  .object({
    id: z.string().regex(/^linux-[a-z0-9-]+$/),
    home: z.literal("linux"),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    topic: z.string().min(1),
    title: z.string().min(1).max(40),
    promise: z.string().min(1),
    minutes: z.number().int().positive(),
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    buildsOn: z.array(z.string()),
    /** Where and as whom each step and task starts: /home/dev as dev on the server unless said; the SSH lesson starts on the laptop. */
    start: z.object({ cwd: z.string().min(1).optional(), user: z.string().min(1).optional(), machine: z.enum(["server", "laptop"]).optional() }).optional(),
    walk: z.array(ShellStep),
    syntax: z.object({ code: z.string().min(1), notes: z.array(z.string()) }),
    mistake: z.string().min(1),
    tasks: z.array(ShellTask).min(3).max(5),
    cheatsheet: z.array(z.object({ heading: z.string(), text: z.array(z.string()) })).min(1),
  })
  .superRefine((l, ctx) => {
    for (const message of problems(l.walk, l.tasks)) ctx.addIssue({ code: "custom", message, path: ["walk"] });
  });
export type ShellLesson = z.infer<typeof ShellLesson>;
