import { spawnSync } from "node:child_process";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { quotedOutputs, type DsaLesson, type DsaRun } from "@tintelix/schema";
import { argsFor, checkValue, expectedFor } from "./input";
import { parseListing, siteLiterals } from "./listing";
import { cheatsheetCounts, runCounts, stepSlice } from "./play";

export { runCounts };
import { trace, type Algo } from "./trace";

/** Build-time only: imports the TypeScript compiler and Node's child_process, so the page never loads it. */

export interface LessonCode {
  algos: Record<string, Algo>;
  listings: Record<string, { ts: string; py: string }>;
}

/** Slugs the DSA subject keeps for its own pages. */
export const RESERVED_SLUGS = ["which-pattern", "tintelix-50", "patterns"];
const MAX_SLICE = 40;

const show = (v: unknown) => JSON.stringify(v ?? null);
const same = (a: unknown, b: unknown) => show(a) === show(b);

/** Transpiles a TypeScript listing and calls its one exported function. */
export function runTsListing(code: string, args: unknown[]): unknown {
  const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: Record<string, unknown> = {};
  new Function("exports", js)(exports);
  const fns = Object.values(exports).filter((v): v is (...a: unknown[]) => unknown => typeof v === "function");
  if (fns.length !== 1) throw new Error(`a listing must export exactly one function, found ${fns.length}`);
  const fn = fns[0]!;
  // JavaScript ignores extra arguments, so a run passing the wrong ones would otherwise pass here and fail only in Python.
  if (fn.length !== args.length) throw new Error(`the listing's function takes ${fn.length} argument${fn.length === 1 ? "" : "s"} but the run passes ${args.length}`);
  return fn(...args);
}

const HARNESS = `
import json, sys, types
req = json.loads(sys.stdin.read())
ns = {}
exec(req["code"], ns)
fns = [v for k, v in ns.items() if isinstance(v, types.FunctionType) and not k.startswith("_")]
if len(fns) != 1:
    raise SystemExit("a listing must define exactly one function, found %d" % len(fns))
print(json.dumps(fns[0](*req["args"])))
`;

/** True when python3 runs on this machine. */
export function hasPython(): boolean {
  return spawnSync("python3", ["--version"]).status === 0;
}

/** Runs a Python listing's one function with python3 -I and returns what it prints as JSON. */
export function runPyListing(code: string, args: unknown[]): unknown {
  const r = spawnSync("python3", ["-I", "-c", HARNESS], { input: JSON.stringify({ code, args }), encoding: "utf8", timeout: 10_000 });
  if (r.status !== 0) throw new Error(r.stderr || r.error?.message || "python3 failed");
  return JSON.parse(r.stdout);
}

/** One call of a listing's function, and what it must return. */
export type OrderCase = { args: unknown[]; want: unknown };
/** How long one order of a listing may run, in milliseconds: an order that loops forever is cut off and fails. */
const ORDER_LIMIT_MS = 50;

/** Every order of 0..n-1, the given one first. */
function* orders(n: number): Generator<number[]> {
  if (n <= 1) {
    yield Array.from({ length: n }, (_, i) => i);
    return;
  }
  for (const rest of orders(n - 1)) for (let at = rest.length; at >= 0; at--) yield [...rest.slice(0, at), n - 1, ...rest.slice(at)];
}

/** Whether a TypeScript listing returns every case's answer, in a sandbox that stops it after ORDER_LIMIT_MS. */
function tsReturns(code: string, cases: OrderCase[]): boolean {
  try {
    const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const sandbox: Record<string, unknown> = { exports: {} };
    runInNewContext(js, sandbox, { timeout: ORDER_LIMIT_MS });
    const fns = Object.values(sandbox.exports as object).filter((v) => typeof v === "function");
    if (fns.length !== 1) return false;
    sandbox.fn = fns[0];
    for (const c of cases) {
      sandbox.args = structuredClone(c.args);
      if (runInNewContext("JSON.stringify(fn(...args) ?? null)", sandbox, { timeout: ORDER_LIMIT_MS }) !== JSON.stringify(c.want ?? null)) return false;
    }
    return true;
  } catch {
    // A parse error, a throw, a stack overflow or the time limit: this order doesn't work.
    return false;
  }
}

/** The strict TypeScript errors a listing has, by message: a learner's code must compile, not only run. */
let lastProgram: ts.Program | undefined;
function tsErrors(code: string): Set<string> {
  const name = "/listing.ts";
  const options: ts.CompilerOptions = { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, lib: ["lib.es2022.d.ts"], types: [], skipLibCheck: true };
  const host = ts.createCompilerHost(options);
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (file, language, ...rest) => (file === name ? ts.createSourceFile(file, code, language) : read(file, language, ...rest));
  // The last program's lib files are reused, so only the listing is parsed again.
  lastProgram = ts.createProgram([name], options, host, lastProgram);
  return new Set(ts.getPreEmitDiagnostics(lastProgram).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n")));
}

const ORDERS_HARNESS = `
import json, sys, types, signal
req = json.loads(sys.stdin.read())
def stop(signum, frame):
    raise TimeoutError()
signal.signal(signal.SIGALRM, stop)
def same(a, b):
    return json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True)
out = []
for code in req["codes"]:
    ok = True
    try:
        signal.setitimer(signal.ITIMER_REAL, req["limit"])
        ns = {}
        exec(code, ns)
        fns = [v for k, v in ns.items() if isinstance(v, types.FunctionType) and not k.startswith("_")]
        ok = len(fns) == 1 and all(same(fns[0](*json.loads(json.dumps(c["args"]))), c["want"]) for c in req["cases"])
    except BaseException:
        ok = False
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
    out.append(ok)
print(json.dumps(out))
`;

/**
 * The orders of a listing's lines `from` to `to` (1-based, inclusive), other than the given one, under which the listing
 * still returns every case's answer, as indices into the block. A guided solve's code checkpoint needs none. Each order
 * runs time-limited, so one that loops forever fails; Python runs every order in one python3 process.
 */
export function otherOrders(code: string, lang: "ts" | "py", from: number, to: number, cases: OrderCase[]): number[][] {
  const lines = code.split("\n");
  const block = lines.slice(from - 1, to);
  const all = [...orders(block.length)].slice(1);
  const codes = all.map((o) => [...lines.slice(0, from - 1), ...o.map((i) => block[i]!), ...lines.slice(to)].join("\n"));
  let works: boolean[];
  if (lang === "ts") {
    works = codes.map((c) => tsReturns(c, cases));
    // An order that runs must also compile: one with a strict error the code as written doesn't have fails.
    if (works.some(Boolean)) {
      const known = tsErrors(code);
      works = works.map((ok, i) => ok && [...tsErrors(codes[i]!)].every((e) => known.has(e)));
    }
  }
  else {
    const r = spawnSync("python3", ["-I", "-c", ORDERS_HARNESS], { input: JSON.stringify({ codes, cases, limit: ORDER_LIMIT_MS / 1000 }), encoding: "utf8", timeout: 300_000 });
    if (r.status !== 0) throw new Error(r.stderr || r.error?.message || "python3 failed");
    works = JSON.parse(r.stdout) as boolean[];
  }
  return all.filter((_, i) => works[i]);
}

/** Whether a run is meant to loop forever on this preset. */
export const loopsOn = (run: DsaRun, preset: string) => run.endless === true || (Array.isArray(run.endless) && run.endless.includes(preset));

/**
 * Everything the content build checks for one DSA lesson (LLD §12). `order` is the lesson's place in the
 * subject, counted from 1; it decides the practice and pattern-card rules.
 */
export function checkDsaLesson(lesson: DsaLesson, code: LessonCode, registry: readonly string[], order: number): string[] {
  const problems: string[] = [];
  const say = (m: string) => problems.push(`${lesson.id}: ${m}`);
  const ok = (input: Record<string, unknown>, result: unknown, expect: unknown) => (lesson.accept ? lesson.accept(input, result) : same(result, expect));

  if (RESERVED_SLUGS.includes(lesson.slug)) say(`slug ${lesson.slug} is kept for a DSA page`);
  for (const p of lesson.presets) for (const m of checkValue(lesson.input, p.input)) say(`preset ${p.id}: ${m}`);
  for (const [name, run] of Object.entries(lesson.runs)) for (const a of run.args ?? []) if (!(a in lesson.input)) say(`run ${name} takes ${a}, which isn't an input field`);
  if (!lesson.presets.some((p) => p.edge)) say("no preset is an edge case");

  for (const [name, run] of Object.entries(lesson.runs)) {
    const algo = code.algos[run.algo];
    if (!algo) {
      say(`run ${name} names algorithm ${run.algo}, which the lesson doesn't export`);
      continue;
    }
    const emitted = new Set(siteLiterals(algo.toString()));
    if (Array.isArray(run.endless)) for (const id of run.endless) if (!lesson.presets.some((p) => p.id === id)) say(`run ${name} is marked endless on preset ${id}, which doesn't exist`);
    // Presets whose trace hit the frame limit: their listing would loop too, so it isn't run.
    const stopped = new Set<string>();
    for (const p of lesson.presets) {
      const t = trace(algo, structuredClone(p.input));
      const want = expectedFor(p, name);
      if (t.stopped) stopped.add(p.id);
      if (loopsOn(run, p.id)) {
        if (!t.stopped) say(`run ${name} is marked endless but finished on preset ${p.id}`);
      } else if (t.stopped) say(`run ${name} on preset ${p.id} stopped at the frame limit`);
      else if (!ok(p.input, t.result, want)) say(`run ${name} on preset ${p.id} returned ${show(t.result)}, expected ${show(want)}`);
      for (const f of t.frames) emitted.add(f.site);
    }
    const listing = code.listings[run.listing];
    if (!listing) {
      say(`run ${name} names listing ${run.listing}, which the lesson doesn't have`);
      continue;
    }
    for (const lang of ["ts", "py"] as const) {
      const marked = new Set(Object.keys(parseListing(listing[lang], lang).sites));
      for (const s of emitted) if (!marked.has(s)) say(`listing ${run.listing} (${lang}) has no line for site ${s}`);
      for (const s of marked) if (!emitted.has(s)) say(`listing ${run.listing} (${lang}) marks site ${s}, which the algorithm never reaches`);
    }
    // An endless run's listing would never return (or overflow the stack), so on those presets only its trace is checked.
    for (const p of lesson.presets.filter((x) => !loopsOn(run, x.id) && !stopped.has(x.id))) {
        try {
          const want = expectedFor(p, name);
          const got = runTsListing(parseListing(listing.ts, "ts").code, argsFor(lesson.input, p.input, run.args));
          if (!ok(p.input, got, want)) say(`listing ${run.listing} (ts) on preset ${p.id} returned ${show(got)}, expected ${show(want)}`);
        } catch (e) {
          say(`listing ${run.listing} (ts) on preset ${p.id} failed: ${(e as Error).message}`);
        }
      }
  }

  // A cheatsheet quotes counts like {slowSteps}; other braces are text, such as the set {begin} in a sketch.
  const sheetCounts = cheatsheetCounts(lesson, code.algos);
  for (const sec of lesson.cheatsheet) {
    for (const q of sec.text.flatMap(quotedOutputs)) if (q.endsWith("Steps") && !(q in sheetCounts)) say(`cheatsheet "${sec.heading}" quotes {${q}}, which no run makes`);
  }

  for (const step of lesson.steps) {
    const presetId = step.preset ?? lesson.presets[0]!.id;
    const outputs = runCounts(lesson, presetId, code.algos);
    for (const q of step.text.flatMap(quotedOutputs)) if (!(q in outputs)) say(`step ${step.id} quotes {${q}}, which no run makes`);
    if (step.compare) for (const r of step.compare) if (!lesson.runs[r]) say(`step ${step.id} compares run ${r}, which doesn't exist`);
    if (!step.run) {
      if (step.predict) say(`step ${step.id} has a prediction but plays no run`);
      continue;
    }
    const run = lesson.runs[step.run];
    const preset = lesson.presets.find((p) => p.id === presetId);
    if (!run) say(`step ${step.id} plays run ${step.run}, which doesn't exist`);
    if (step.preset && !preset) say(`step ${step.id} uses preset ${step.preset}, which doesn't exist`);
    const algo = run && code.algos[run.algo];
    if (!algo || !preset) continue;
    const frames = trace(algo, preset.input).frames;
    const slice = stepSlice(frames, step);
    if ("error" in slice) {
      say(`step ${step.id}: ${slice.error}`);
      continue;
    }
    if (slice.end - slice.start + 1 > MAX_SLICE) say(`step ${step.id} plays ${slice.end - slice.start + 1} frames; keep a step to ${MAX_SLICE}`);
    if (step.predict && slice.predictAt !== null) {
      const { answer, options, check } = step.predict;
      if (answer >= options.length) say(`step ${step.id}: the prediction's answer is option ${answer}, but it has ${options.length} options`);
      const shown = check(frames[slice.predictAt + 1]!);
      if (shown !== answer) say(`step ${step.id}: the prediction's answer is option ${answer}, but the next frame shows option ${shown}`);
    }
  }

  for (const p of lesson.practice) if (!registry.includes(p.slug)) say(`practice problem ${p.slug} isn't in the LeetCode registry`);
  if (order === 1 && lesson.practice.length !== 1) say("lesson 1 links exactly one practice problem");
  if (order === 23 && lesson.practice.length) say("lesson 23 links no practice problems");
  if (order >= 2 && order <= 22 && order !== 23 && (lesson.practice.length < 2 || lesson.practice.length > 5)) say("lessons 2–22 need 2–5 practice problems");
  if (order === 24 && (lesson.practice.length < 1 || lesson.practice.length > 5)) say("lesson 24 needs 1–5 practice problems");
  if (order >= 2 && order <= 22 && !lesson.card) say("lessons 2–22 need a pattern card");
  return problems;
}
