import { runCounts } from "@tintelix/dsa";
import { checkQuestions, NUMBER_TOLERANCE, type Question } from "@tintelix/schema";
import { apiLessons, dsaCode, dsaLessons, dsaPredictionCard, lessons, linuxLessons, learnCards, lessonSteps, practiceQuestions as allQuestions, predictionCard, sqlLessons, subjects } from "../index";

/** Each lesson's own questions: the rules below are for them. Spot the pattern, Find the bug and guided solves have their own. */
const practiceQuestions = allQuestions.filter((q) => q.type !== "pattern" && q.type !== "bug" && q.type !== "guided");
type PatternQuestion = Extract<Question, { type: "pattern" }>;

describe("the Practice question bank", () => {
  const steps = new Map([...lessonSteps()].map(([id, l]) => [id, l.steps]));

  it("passes every question check", () => {
    expect(checkQuestions(allQuestions, steps)).toEqual([]);
  });

  /** Per subject, the modules whose lessons have their questions. */
  const COVERED: Record<string, string[]> = {
    "system-design": ["Measuring systems", "Scaling out", "Speed", "Data storage", "Consistency", "Messaging and reliability", "Services", "Staying up", "Case studies: the method and the classics", "Case studies: social and real time", "Case studies: media and files", "Case studies: data pipelines", "Case studies: money and orders"],
    networks: ["Models", "Addressing", "Transport", "Application", "Moving packets", "Performance"],
    microservices: ["Foundations", "Communication", "Events", "Resilience", "Deploying", "Observability"],
    apis: ["HTTP basics", "Designing REST APIs", "Security", "Reliability", "Beyond REST"],
    linux: ["Getting around", "Permissions and users", "Finding and combining", "Processes", "Shell environment", "Remote and network"],
    sql: ["Reading rows", "Summarising", "Combining tables", "Subqueries and sets", "Window functions", "Changing data", "Defining tables", "Indexes and performance", "Databases in real apps", "Designing tables"],
    dsa: ["Basics", "Array patterns", "Recursion", "Lists, stacks and queues", "Trees", "Graphs", "Optimisation", "Solving new problems"],
  };
  /** Subjects that must have every module covered. */
  const COMPLETE = ["system-design", "networks", "microservices", "apis", "linux", "sql", "dsa"];
  const coveredModules = () =>
    Object.entries(COVERED).flatMap(([id, titles]) => subjects.find((x) => x.id === id)!.modules.filter((m) => titles.includes(m.title)).map((m) => ({ ...m, subject: id })));
  /** A lesson that lives in this subject: no home set, or this subject's own. A lesson shared from elsewhere is checked there. */
  const isOwn = (l: { home?: string }, subject: string) => !l.home || l.home === subject;
  /** A module's own lessons' questions. */
  const ownQuestions = (m: ReturnType<typeof coveredModules>[number]) =>
    practiceQuestions.filter((q) => m.lessons.some((l) => isOwn(l, m.subject) && l.id === q.lesson));
  /** Lessons with a model to check numbers against; walkthrough lessons (APIs, SQL, Linux) have none. */
  const modelled = new Set(lessons.map((l) => l.id));

  it("has 3 questions on 3 different steps for each covered lesson, and every type among each covered module's own lessons", () => {
    for (const [id, titles] of Object.entries(COVERED)) {
      const modules = subjects.find((x) => x.id === id)!.modules;
      expect(modules.filter((m) => titles.includes(m.title)).map((m) => m.title), id).toEqual(titles);
      // A complete subject covers every module, so every one of its lessons has its questions.
      if (COMPLETE.includes(id)) expect(titles, id).toHaveLength(modules.length);
    }
    for (const m of coveredModules()) {
      const inModule = practiceQuestions.filter((q) => m.lessons.some((l) => l.id === q.lesson));
      for (const l of m.lessons) {
        const qs = inModule.filter((q) => q.lesson === l.id);
        expect(qs, l.id).toHaveLength(3);
        expect(new Set(qs.map((q) => q.step)).size, `${l.id} steps`).toBe(3);
      }
      // Every type among the module's own lessons; a module made only of shared lessons gets this check in their home subject.
      const own = ownQuestions(m);
      if (!own.length) continue;
      const types = new Set(own.map((q) => q.type));
      // Without a model, a number question needs a figure the walkthrough checks, so number is optional there.
      const withModel = m.lessons.some((l) => isOwn(l, m.subject) && modelled.has(l.id));
      for (const t of withModel ? ["choice", "tradeoff", "number", "order"] : ["choice", "tradeoff", "order"]) expect(types.has(t as never), `${m.title}: ${t}`).toBe(true);
    }
  });

  /** Subjects whose number questions list their likely slips. */
  const SLIP_CHECKED = ["microservices", "apis", "linux", "sql", "dsa"];
  /** Per number question, the slips a learner is likely to make besides the trap. Each must fall outside the margin. */
  const SLIPS: Record<string, number[]> = {
    // The whole log; the lines grep drops.
    "pipe-count": [48, 38],
    // DISTINCT's count of countries.
    "dis-country-rows": [4],
    // Only the page it returns.
    "lo-deep-read": [10],
    // The sum; dividing by all 60 orders.
    "agg-average": [91999, 1533],
    // Months, not days.
    "dt-days-since": [4, 3],
    // Adding the tables; just the orders.
    "oj-comma": [80, 60],
    // rank's cut, at the three tied for first.
    "rk-top-three": [3],
    // One line for the whole SELECT; the quantity read as the row count; one per product.
    "ins-select-rows": [1, 2, 15],
    // The one row it finds; half the table.
    "ci-full-scan": [1, 10000],
    // March alone, as a two-column index would read; the whole table.
    "comp-one-col": [67, 20000],
    // A million's 20 probes; halving the billion once.
    "bs-billion": [20, 500000000],
    // One call per number; the plain call count for fib(6) shown beside it.
    "rec-memo-calls": [40, 25],
    // Only the value found; half the values, as if the search halved them.
    "bst-sorted-inserts": [1, 4],
    // Only the changes needing both services; every change deploying both.
    "sb-split-deploys": [12, 60],
    // The minutes alone; 3,600 ÷ 15; an hour's orders.
    "sync-backlog": [15, 240, 3600],
    // One connection, as on HTTP/2; one connection per call a second.
    "grpc-h1-connections": [1, 1200],
    // Only the 10 s heartbeat wait; only the 20 s cache; the lesson's own 45 s window.
    "sd-crash-failures": [200, 400, 900],
    // 100 × 7 with no minutes in a day; forgetting the 24 hours (100 × 60 × 7); the lesson's own 403,200.
    "mq-kafka-stored": [700, 42000, 403200],
    // A minute's duplicates; an hour's.
    "ed-duplicates-day": [0.3, 18],
    // Cores rather than seconds (360 ÷ 60); 40 ms read as 0.004 s.
    "cqrs-join-work": [6, 36],
    // The lesson's 1,000-event tail; the number of snapshots × 0.02.
    "es-snapshot-load": [20, 1.2],
    // The calls sent to v2, not its errors; 4% read as 0.4%.
    "mesh-canary-errors": [600, 2.4],
    // Forgetting the 8 lines; forgetting both the services and the lines.
    "log-volume": [3, 0.6],
    // Every slow trace, as tail sampling keeps; 2% of the slow ones.
    "trace-head-sampling": [40000, 800],
    // The number of pages; 60 − 25, as if only one page came before.
    "pg-last-page": [3, 35],
    // One second per request; a minute.
    "rl-retry-after": [1, 60],
  };

  it("keeps the likely slips outside the margin, not just the trap", () => {
    const checked = new Set(subjects.filter((s) => SLIP_CHECKED.includes(s.id)).flatMap((s) => s.modules.flatMap((m) => m.lessons.filter((l) => isOwn(l, s.id)).map((l) => l.id))));
    for (const q of practiceQuestions) {
      if (q.type !== "number" || !checked.has(q.lesson)) continue;
      const slips = SLIPS[q.id];
      expect(slips, `${q.id} lists its likely slips`).toBeDefined();
      expect(slips!.length, `${q.id} lists at least one slip`).toBeGreaterThan(0);
      for (const x of [...(q.trap === undefined ? [] : [q.trap]), ...slips!]) {
        expect(Math.abs(x - q.answer), `${q.id}: ${x} against ${q.answer}`).toBeGreaterThan(NUMBER_TOLERANCE * Math.abs(q.answer));
      }
    }
    expect(Object.keys(SLIPS).filter((id) => !practiceQuestions.some((q) => q.id === id))).toEqual([]);
  });

  it("matches each number question to its lesson's model, to the answer's precision", () => {
    for (const q of practiceQuestions) {
      if (q.type !== "number" || !q.model) continue;
      const l = lessons.find((x) => x.id === q.lesson)!;
      const out = l.model.run({ ...l.model.defaults, ...q.model.inputs })[q.model.output]!;
      const decimals = (String(q.answer).split(".")[1] ?? "").length;
      expect(Math.abs(q.answer - out), q.id).toBeLessThanOrEqual(0.5 * 10 ** -decimals + 1e-9);
    }
    expect(practiceQuestions.filter((q) => q.type === "number" && !q.model && !WALK_FIGURES[q.id] && !DSA_FIGURES[q.id]).map((q) => q.id)).toEqual([]);
  });

  /**
   * Number questions on walkthrough lessons: the step whose checked figure is the answer. An APIs step's figure is its
   * item count or a reply header; a Linux step's is the bare number its last command printed (`stdout`), and that
   * command must count (wc -l, grep -c): an exit status, a status code or a permission is asked as a choice. A SQL
   * step's is what it checks against the database: its row count, a number in its first row (by column), the queries
   * the app sent, or the rows the query read.
   */
  const WALK_FIGURES: Record<
    string,
    { step: string; items?: true; header?: string; stdout?: true; rows?: true; first?: number; requests?: true; read?: true }
  > = {
    "pg-last-page": { step: "loop", items: true },
    "rl-retry-after": { step: "too-fast", header: "Retry-After" },
    "pipe-count": { step: "count-posts", stdout: true },
    "dis-country-rows": { step: "every-country", rows: true },
    "lo-deep-read": { step: "deep-page", read: true },
    "agg-average": { step: "shipped", first: 2 },
    "dt-days-since": { step: "days-since", first: 2 },
    "oj-comma": { step: "comma", first: 0 },
    "rk-top-three": { step: "top-three", rows: true },
    "ins-select-rows": { step: "insert-select", rows: true },
    "ci-full-scan": { step: "full-scan", read: true },
    "comp-one-col": { step: "one-column-only", read: true },
  };

  it("pins each walkthrough lesson's number question to a figure its walkthrough checks against the shop or the machine", () => {
    for (const [id, f] of Object.entries(WALK_FIGURES)) {
      const q = practiceQuestions.find((x) => x.id === id);
      expect(q?.type, id).toBe("number");
      if (q?.type !== "number") continue;
      // Linked to that step, so it's offered only once the figure has been shown.
      expect(q.step, id).toBe(f.step);
      const api = apiLessons.find((l) => l.id === q.lesson)?.walk.find((s) => s.id === f.step);
      const shell = linuxLessons.find((l) => l.id === q.lesson)?.walk.find((s) => s.id === f.step);
      const sql = sqlLessons.find((l) => l.id === q.lesson)?.walk.find((s) => s.id === f.step);
      expect(api ?? shell ?? sql, `${id}: step ${f.step}`).toBeDefined();
      if (sql) {
        const kinds = (["rows", "first", "requests", "read"] as const).filter((k) => f[k] !== undefined);
        expect(kinds, `${id}: one SQL figure`).toHaveLength(1);
        expect(f.items ?? f.header ?? f.stdout, `${id}: a SQL figure is checked against the database`).toBeUndefined();
        // Rows read are checked against the database only on a meter step, which also shows them.
        if (f.read) expect(sql.scene?.kind, `${id}: rows read show on a meter`).toBe("meter");
        const figure = f.rows ? sql.expect?.rows : f.requests ? sql.expect?.requests : f.read ? sql.expect?.read : sql.expect?.first?.[f.first!];
        expect(typeof figure, `${id}: the step checks a number`).toBe("number");
        expect(figure, id).toBe(q.answer);
        continue;
      }
      if (shell) {
        expect(f, `${id}: a Linux figure is what the step printed`).toEqual({ step: f.step, stdout: true });
        // A count the step's last command made, never an exit status (echo $?), a status code (%{http_code}) or a mode.
        const last = shell.commands?.trim().split("\n").at(-1) ?? "";
        expect(last, `${id}: a count, from wc -l or grep -c`).toMatch(/\bwc -l\b|\bgrep -c\b/);
        const printed = shell.expect?.stdout?.trim() ?? "";
        expect(printed, `${id}: prints a bare number`).toMatch(/^\d+(\.\d+)?$/);
        expect(Number(printed), id).toBe(q.answer);
        continue;
      }
      expect(f.stdout, `${id}: an APIs figure is an item count or a header`).toBeUndefined();
      const header = f.header ? Object.entries(api!.expect?.headers ?? {}).find(([k]) => k.toLowerCase() === f.header!.toLowerCase())?.[1] : undefined;
      expect(f.items ? api!.expect?.items : Number(header), id).toBe(q.answer);
    }
  });

  /**
   * Number questions on DSA lessons: the step whose figure is the answer. `run` is the count that run takes on the
   * step's own preset, which the step's text quotes as {<run>Steps}; `text` is a figure the step's text states.
   */
  const DSA_FIGURES: Record<string, { step: string; run?: string; text?: string }> = {
    "bs-billion": { step: "compare", text: "30" },
    "rec-memo-calls": { step: "compare", text: "79" },
    "bst-sorted-inserts": { step: "breaks", run: "pattern" },
  };

  it("pins each DSA number question to a count its step quotes on the step's own preset, or a figure its text states", () => {
    for (const [id, f] of Object.entries(DSA_FIGURES)) {
      const q = practiceQuestions.find((x) => x.id === id);
      expect(q?.type, id).toBe("number");
      if (q?.type !== "number") continue;
      expect(q.step, id).toBe(f.step);
      const lesson = dsaLessons.find((l) => l.id === q.lesson);
      const step = lesson?.steps.find((s) => s.id === f.step);
      expect(step, `${id}: step ${f.step}`).toBeDefined();
      const text = step!.text.join(" ");
      expect([f.run, f.text].filter((x) => x !== undefined), `${id}: one figure`).toHaveLength(1);
      if (f.run) {
        // The step shows this count, worked out on the preset it plays.
        expect(text, `${id}: the step quotes {${f.run}Steps}`).toContain(`{${f.run}Steps}`);
        const counts = runCounts(lesson!, step!.preset ?? lesson!.presets[0]!.id, dsaCode[lesson!.slug]!.algos);
        expect(counts[`${f.run}Steps`], id).toBe(q.answer);
      } else {
        expect(text, `${id}: the step states ${f.text}`).toContain(f.text!);
        expect(Number(f.text!.replace(/,/g, "")), id).toBe(q.answer);
      }
    }
  });

  const dsaIds = new Set(dsaLessons.map((l) => l.id));
  const dsaQuestions = () => practiceQuestions.filter((q) => dsaIds.has(q.lesson));

  it("never links a DSA question to a Your turn or recap step", () => {
    const parts = dsaQuestions().map((q) => ({ id: q.id, part: dsaLessons.find((l) => l.id === q.lesson)!.steps.find((s) => s.id === q.step)?.part }));
    expect(parts.filter((x) => x.part === "practice" || x.part === "recap").map((x) => x.id)).toEqual([]);
  });

  /** Every piece of text a question shows. */
  const textOf = (q: Question) =>
    [
      q.prompt,
      ...(q.type === "choice" ? [...q.options, q.why] : q.type === "tradeoff" ? q.options.flatMap((o) => [o.text, o.why]) : q.type === "order" ? [...q.items, q.why] : q.type === "pattern" ? [q.signal] : q.type === "guided" ? [q.restate, q.clarify, q.brute].flatMap((p) => [...p.options, p.why]).concat(q.edge.label, q.edge.why, q.pattern.why, q.test.label) : [q.why]),
    ].join(" \n ");

  it("keeps DSA questions readable in TypeScript and Python alike", () => {
    // Lessons switch between the two, so a question uses words, or code that reads the same in both.
    const oneLanguage = /===|!==|&&|\|\||\bconst |\blet |\bdef |\belif\b|\bNone\b|\bnull\b|\bTrue\b|\bFalse\b|\/\/|\blen\(|\.length\b|\bself\./;
    // Spot the pattern statements, Find the bug prompts and guided solves too, which this file's lesson rules otherwise leave out.
    expect([...dsaQuestions(), ...allQuestions.filter((q) => q.type === "pattern" || q.type === "bug" || q.type === "guided")].filter((q) => oneLanguage.test(textOf(q))).map((q) => q.id)).toEqual([]);
    expect(allQuestions.filter((q) => q.type === "pattern").length).toBe(42);
  });

  it("asks walkthrough-lesson questions of their own, never a predict step or a task word for word", () => {
    // Word for word once case, spaces and punctuation are set aside; a reworded repeat is the content check's to catch.
    const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
    for (const l of [...apiLessons, ...linuxLessons, ...sqlLessons]) {
      const theirs = new Set([...l.walk.flatMap((s) => (s.predict ? [squash(s.predict.ask)] : [])), ...l.tasks.map((t) => squash(t.prompt))]);
      for (const q of practiceQuestions.filter((x) => x.lesson === l.id)) expect(theirs.has(squash(q.prompt)), q.id).toBe(false);
    }
    // A DSA prediction pauses on a frame of its step; a question never asks it again word for word.
    for (const l of dsaLessons) {
      const theirs = new Set(l.steps.flatMap((s) => (s.predict ? [squash(s.predict.ask)] : [])));
      for (const q of practiceQuestions.filter((x) => x.lesson === l.id)) expect(theirs.has(squash(q.prompt)), q.id).toBe(false);
    }
  });

  it("sends a SQL question's review link to a step that shows what it asks about", () => {
    const q = (id: string) => practiceQuestions.find((x) => x.id === id)!;
    const stepOf = (id: string) => sqlLessons.find((l) => l.id === q(id).lesson)!.walk.find((s) => s.id === q(id).step)!;
    // sq-order walks through its step's own query: each total minus the average, as above.
    expect(stepOf("sq-order").sql).toContain("AS above");
    expect(JSON.stringify(q("sq-order"))).toContain("sorted by above");
    // A question on the EXCEPT step asks about EXCEPT.
    const onExcept = practiceQuestions.filter((x) => x.lesson === "sql-set-operations" && x.step === "except");
    expect(onExcept.map((x) => x.prompt).join(" ")).toContain("EXCEPT");
    // By aad-ask-less's step a desk fan has made 16 products, so it doesn't count 15.
    expect(JSON.stringify(q("aad-ask-less"))).not.toMatch(/\b15\b/);
  });

  it("asks about repeated emails in an imagined table, not the shop's customers, whose email is unique", () => {
    const q = practiceQuestions.find((x) => x.id === "hav-dupes")!;
    expect(JSON.stringify(q)).not.toContain("FROM customers");
    expect(JSON.stringify(q)).toContain("FROM accounts");
  });

  it("never makes the right option stand out by length: at most 1.5 times the longest wrong one", () => {
    const long = practiceQuestions.flatMap((q) => {
      if (q.type !== "choice" && q.type !== "tradeoff") return [];
      const texts = q.type === "choice" ? q.options : q.options.map((o) => o.text);
      const wrong = Math.max(...texts.filter((_, i) => i !== q.answer).map((t) => t.length));
      return texts[q.answer]!.length > 1.5 * wrong ? [q.id] : [];
    });
    expect(long).toEqual([]);
  });

  it("doesn't let the longest option give the answer away: in each module it's the right one at most half the time", () => {
    for (const m of coveredModules()) {
      const optioned = ownQuestions(m).filter((q) => q.type === "choice" || q.type === "tradeoff");
      const longest = optioned.filter((q) => {
        if (q.type !== "choice" && q.type !== "tradeoff") return false;
        const texts = q.type === "choice" ? q.options : q.options.map((o) => o.text);
        return texts.every((t, i) => i === q.answer || t.length < texts[q.answer]!.length);
      });
      expect(longest.length, `${m.title}: ${longest.map((q) => q.id).join(", ")}`).toBeLessThanOrEqual(optioned.length / 2);
    }
  });

  it("agrees with the lesson steps its case-study questions link to", () => {
    const step = (lesson: string, id: string) => lessons.find((l) => l.id === lesson)!.steps.find((x) => x.id === id)!.text.join(" ");
    // Orchestrator or choreography: offered once both sides of the trade are taught.
    expect(practiceQuestions.find((q) => q.id === "saga-who-runs-it")!.step).toBe("choreography");
    // NAT's out-and-back links to the step that tells the whole round trip, reply included.
    const nat = practiceQuestions.find((q) => q.id === "nat-out-and-back")!;
    expect(step("net-nat", nat.step)).toContain("40001");
    expect(step("net-nat", nat.step)).toContain("looks up that port");
    // INCR is atomic on its own; the script keeps the increment and the expiry together.
    expect(step("distributed-rate-limiter", "shared-counter")).toContain("never expires");
    expect(step("distributed-rate-limiter", "shared-counter")).not.toContain("slip past");
    const atomic = practiceQuestions.find((q) => q.id === "limiter-atomic")!;
    expect(atomic.type === "choice" && atomic.options[atomic.answer]).toContain("expiry");
    // A search from the start covers at least a circle as wide as the trip.
    expect(step("maps-navigation", "every-road")).toContain("as wide as the trip");
    const maps = lessons.find((l) => l.id === "maps-navigation")!;
    expect(JSON.stringify(maps.controls ?? maps)).toMatch(/at least \*?\*?\{naiveExplored\}/);
    expect(JSON.stringify(maps.cheatsheet)).toContain("at least");
    expect(step("distributed-rate-limiter", "shared-counter")).toContain("no two requests get the same count");
    // A race has two guests; the second one's room is the one sold twice, so count second guests, not races.
    expect(step("hotel-booking", "race")).toContain("the second guest in such a race");
    const race = practiceQuestions.find((q) => q.id === "hotel-race")!;
    expect(race.prompt).toContain("the second guest");
    expect(race.type === "number" && race.trap).toBe(400);
    // A PUT stores its pieces, then records where they are, then is confirmed.
    expect(step("object-store-internals", "names")).toContain("records where they are");
  });

  it("gives every figure a number question's answer needs: the CDN page time includes the server's 20 ms", () => {
    const q = practiceQuestions.find((x) => x.id === "cdn-round-trips")!;
    expect(q.prompt).toContain("20 ms");
  });

  it("makes each trap a mistake a learner would make", () => {
    const trap = (id: string) => {
      const q = practiceQuestions.find((x) => x.id === id)!;
      return q.type === "number" ? q.trap : undefined;
    };
    // 6% read as 0.6%; 0.5% read as 5%; dividing by 20,000 instead of 200,000.
    expect([trap("email-bounces"), trap("clicks-twice"), trap("photos-celebrity")]).toEqual([3000, 400, 4000]);
  });

  it("names each number question's common wrong answer, so the check can make sure it's marked wrong", () => {
    expect(practiceQuestions.filter((q) => q.type === "number" && q.trap === undefined).map((q) => q.id)).toEqual([]);
  });

  it("asks about SQL, not about how the lesson player keeps a step's change", () => {
    // Away from the lesson, a question about data-change steps teaches nothing about SQL.
    expect(practiceQuestions.filter((q) => /data-change step|keeps the change/.test(q.prompt)).map((q) => q.id)).toEqual([]);
  });

  it("leaves DSA questions one right answer where a second reading would make two", () => {
    const prompt = (id: string) => practiceQuestions.find((q) => q.id === id)!.prompt;
    // With coins 1, 2 and 5, biggest coin first is always fewest too; with 1, 3 and 4 it isn't (6 = 3 + 3).
    expect(prompt("dp-fewest-coins")).toContain("coins 1, 3 and 4");
    // Counted from 1, the children of 3 would be 6 and 7, one of the wrong options.
    expect(prompt("heap-children")).toContain("positions counted from 0");
  });

  it("asks counts whose likely slip sits inside the margin as a choice that offers that slip", () => {
    const options = (id: string) => {
      const q = practiceQuestions.find((x) => x.id === id)!;
      return q.type === "choice" ? q.options : [];
    };
    // Each number paired with itself too, n(n + 1) / 2 = 136, is within 25% of 120.
    expect(options("hts-pairs")).toContain("136");
    // Every day pushed and popped, 2n = 16, is within 25% of 15: 99 itself is never popped.
    expect(options("sq-look-ahead")).toContain("16");
  });

  it("knows every lesson's steps and page", () => {
    expect(lessonSteps().get("latency-percentiles")).toMatchObject({ subject: "System Design", topic: "Latency percentiles", href: "/system-design/latency-percentiles" });
    expect(lessonSteps().get("sql-having")?.href).toBe("/sql/having");
    expect(lessonSteps().get("sql-having")?.steps).toContain("both");
  });
});

describe("prediction cards", () => {
  it("names only real predict steps: SQL, API and Linux ones with code to show, and DSA ones", () => {
    expect(learnCards.length).toBeGreaterThan(30);
    for (const id of learnCards.filter((id) => !id.startsWith("dsa-"))) {
      const card = predictionCard(id);
      expect(card, id).not.toBeNull();
      expect(card!.code.length, id).toBeGreaterThan(0);
      expect(id).toMatch(/^(sql|api|linux)-/);
    }
    for (const id of learnCards.filter((id) => id.startsWith("dsa-"))) expect(dsaPredictionCard(id), id).not.toBeNull();
    expect(new Set(learnCards).size).toBe(learnCards.length);
  });

  it("lists every DSA prediction as a Practice card, since the card draws its paused frame, but lesson 23's", () => {
    const predicted = dsaLessons.flatMap((l) => l.steps.filter((s) => s.predict).map((s) => `${l.id}/${s.id}`));
    expect(predicted.length).toBe(41);
    // Lesson 23 asks which tool a problem needs while its stage already draws that tool (a map, a window, a heap):
    // fine as a lesson's prompt, but as a review card it would test nothing. The Spot the pattern drill covers it.
    expect(learnCards.filter((id) => id.startsWith("dsa-"))).toEqual(predicted.filter((id) => !id.startsWith("dsa-spotting-patterns/")));
  });

  it("describes each DSA prediction card with the run, preset and anchor its lesson step plays", () => {
    for (const l of dsaLessons)
      for (const s of l.steps.filter((s) => s.predict)) {
        expect(dsaPredictionCard(`${l.id}/${s.id}`), `${l.id}/${s.id}`).toEqual({
          lessonId: l.id,
          slug: l.slug,
          stepId: s.id,
          title: s.title,
          run: s.run ?? Object.keys(l.runs)[0],
          preset: s.preset ?? l.presets[0]!.id,
          at: s.predict!.at,
          ask: s.predict!.ask,
          options: s.predict!.options,
          answer: s.predict!.answer,
        });
      }
    expect(dsaPredictionCard("dsa-hashing/no-such-step")).toBeNull();
    expect(dsaPredictionCard("sql-null/not-mumbai")).toBeNull();
  });

  it("builds a card from a step", () => {
    expect(predictionCard("sql-null/not-mumbai")).toMatchObject({ lessonId: "sql-null", stepId: "not-mumbai", answer: 2, options: ["18", "16", "14"] });
    expect(predictionCard("sql-null/nope")).toBeNull();
  });
  it("marks the slips a learner makes on exact counts wrong, not near enough", () => {
    const byId = (id: string) => practiceQuestions.find((q) => q.id === id)!;
    // A 25% margin would accept 1,024 for a /22: forgetting the network and broadcast addresses.
    const usable = byId("ip-usable-22");
    expect(usable.type).toBe("choice");
    if (usable.type === "choice") {
      expect(usable.options[usable.answer]).toBe("1,022");
      expect(usable.options).toContain("1,024");
    }
    // HTTP/1.1 rounds: dividing files by 6 without rounding up must fall outside the margin.
    const rounds = byId("http1-rounds");
    if (rounds.type !== "number") throw new Error("http1-rounds is a number question");
    const files = rounds.model!.inputs.resources!;
    const near = (x: number) => Math.abs(x - rounds.answer) <= NUMBER_TOLERANCE * rounds.answer;
    expect(near(files / 6), `${files} / 6`).toBe(false);
    expect(rounds.answer).toBe(Math.ceil(files / 6));
  });

  it("quotes the email lesson's yearly total, now counted before attachment deduplication", () => {
    const email = JSON.stringify(practiceQuestions.filter((q) => q.lesson === "email-service"));
    expect(email).not.toContain("3,000 PB");
    expect(email).toContain("4,600 PB");
  });
});

describe("Spot the pattern", () => {
  const patterns = () => allQuestions.filter((q): q is PatternQuestion => q.type === "pattern");
  // The pattern lessons: 2 (Arrays and Big O) to 22 (Greedy and intervals). Lesson 1 teaches the method; 23 and 24 use the patterns.
  const patternLessons = dsaLessons.slice(1, 22).map((l) => l.id);
  const topic = (id: string) => dsaLessons.find((l) => l.id === id)!.topic;
  /** Words that hand over a lesson's pattern without the learner reading the problem's structure. A stem ends in *. */
  const GIVEAWAYS: Record<string, string[]> = {
    "dsa-arrays-big-o": ["prefix*", "big o"],
    "dsa-strings": ["string*", "palindrom*", "anagram*"],
    "dsa-hashing": ["hash*"],
    "dsa-two-pointers": ["pointer*"],
    "dsa-sliding-window": ["window*"],
    "dsa-binary-search": ["binary search*", "halv*", "bisect*"],
    "dsa-recursion": ["recursi*", "recurse*"],
    "dsa-backtracking": ["backtrack*"],
    "dsa-linked-lists": ["linked", "node*"],
    "dsa-stacks-queues": ["stack*", "queue*"],
    "dsa-binary-trees": ["binary tree*", "traversal*", "level order"],
    "dsa-binary-search-trees": ["binary search tree*", "bst*"],
    "dsa-heaps": ["heap*", "priority", "top k"],
    "dsa-tries": ["trie*", "prefix tree*", "autocomplet*"],
    "dsa-bfs-dfs": ["bfs", "dfs", "breadth", "depth first", "depth-first", "flood*", "island*"],
    "dsa-topological-sort": ["topolog*", "prerequisite*", "depend*"],
    "dsa-dijkstra": ["dijkstra*", "shortest path*"],
    "dsa-union-find": ["union*", "disjoint"],
    "dsa-dp-1d": ["dynamic programming", "memoi*", "memo", "memos"],
    "dsa-dp-tables": ["dynamic programming", "memoi*", "memo", "memos", "table*"],
    "dsa-greedy-intervals": ["greedy", "interval*"],
  };

  it("has 42 pattern questions, two for each of lessons 2–22, numbered spot-01 to spot-42", () => {
    expect(patterns().map((q) => q.id)).toEqual(Array.from({ length: 42 }, (_, i) => `spot-${String(i + 1).padStart(2, "0")}`));
    for (const id of patternLessons) expect(patterns().filter((q) => q.lesson === id).length, id).toBe(2);
  });

  it("offers four different lessons from 2–22, the right one the question's own, on its spot step at level 2", () => {
    for (const q of patterns()) {
      expect(new Set(q.options).size, q.id).toBe(4);
      expect(q.options.every((o) => patternLessons.includes(o)), q.id).toBe(true);
      expect(q.options[q.answer], q.id).toBe(q.lesson);
      expect([q.step, q.level], q.id).toEqual(["spot", 2]);
    }
  });

  it("never names an option's topic or a word that gives an option away", () => {
    // From the start of a word: a stem (ending in *) to any ending, so "heap*" catches "heaps" but not "cheapest";
    // anything else to the end of a word, so "big o" catches "Big O" but not "big order".
    const names = (text: string, w: string) => {
      const stem = w.endsWith("*");
      const body = (stem ? w.slice(0, -1) : w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`\\b${body}${stem ? "" : "\\b"}`, "i").test(text);
    };
    expect([names("two heaps", "heap*"), names("the cheapest", "heap*"), names("a Trie", "trie*")]).toEqual([true, false, true]);
    // A stem ends in *; anything else is a whole word or phrase, so "memo" stems can't catch "memory".
    expect([names("no extra memory", "memoi*"), names("recurring costs", "recursi*"), names("Big O", "big o"), names("big order", "big o"), names("the top k", "top k")]).toEqual([false, false, true, false, true]);
    // The bare words the DP and recursion lessons use: a memo, to recurse.
    const words = (o: string, text: string) => GIVEAWAYS[o]!.some((w) => names(text, w));
    expect([words("dsa-dp-1d", "keep a memo"), words("dsa-dp-tables", "a memo of answers"), words("dsa-recursion", "recurse on each half"), words("dsa-dp-1d", "spare memory")]).toEqual([true, true, true, false]);
    const leaks = patterns().flatMap((q) =>
      q.options.flatMap((o) => [topic(o), ...GIVEAWAYS[o]!].filter((w) => names(q.prompt, w)).map((w) => `${q.id}: "${w}"`)),
    );
    expect(leaks).toEqual([]);
  });

  it("never puts two questions with the same answer next to each other", () => {
    const ps = patterns();
    expect(ps.slice(1).filter((q, i) => q.lesson === ps[i]!.lesson).map((q) => q.id)).toEqual([]);
  });

  it("offers every lesson as a near miss at least twice, so no option is right more often than wrong", () => {
    const misses = new Map(patternLessons.map((id) => [id, 0]));
    for (const q of patterns()) for (const o of q.options) if (o !== q.lesson) misses.set(o, misses.get(o)! + 1);
    expect([...misses].filter(([, n]) => n < 2).map(([id, n]) => `${id}: ${n}`)).toEqual([]);
  });

  it("keeps the final review's content rulings", () => {
    const q = (id: string) => patterns().find((p) => p.id === id)!;
    // Values alone could be sorted and found with two pointers; positions are what need remembering.
    expect(q("spot-01").prompt).toMatch(/positions/);
    // A map from date to running total also answers range totals in one step.
    expect(q("spot-05").options).not.toContain("dsa-hashing");
    // An in-order walk is what the Binary trees lesson teaches for this tree.
    expect(q("spot-07").options).not.toContain("dsa-binary-trees");
    // With every page linking on, a finite site always loops: there'd be nothing to detect.
    expect(q("spot-26").prompt).toMatch(/at most one next page/);
    // Without one book a day, the answer is just total pages ÷ 10, with nothing to search.
    expect(q("spot-42").prompt).toMatch(/all from one book/);
    // Up to about 30 squarings plus up to 30 more multiplications.
    expect(q("spot-30").prompt).not.toMatch(/about 30 multiplications/);
    expect(q("spot-20").signal).not.toMatch(/1 plus/);
    expect(q("spot-35").signal).toMatch(/balanced/);
    // A statement asks for something its first sentence doesn't already answer: at scale, find the most urgent.
    expect(q("spot-11").prompt).not.toMatch(/say who goes in/);
    expect(q("spot-11").prompt).toMatch(/thousands/);
    expect(q("spot-11").prompt).toMatch(/find the most urgent patient still waiting\.$/);
    // Close to LeetCode's own wording: reskinned.
    expect(q("spot-28").prompt).not.toMatch(/zero/);
    expect(q("spot-13").prompt).not.toMatch(/robot/);
  });

  it("gives each a signal of one sentence", () => {
    expect(patterns().filter((q) => !q.signal.endsWith(".") || /[.!?] [A-Z]/.test(q.signal)).map((q) => q.id)).toEqual([]);
  });
});
