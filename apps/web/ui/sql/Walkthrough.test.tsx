// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import type { SqlLesson, SqlStep } from "@tintelix/schema";
import type { StepRun } from "@tintelix/sql";
import { vi } from "vitest";
import { firstTab } from "./StepPanels";
import { Walkthrough } from "./Walkthrough";

const s = (over: Partial<SqlStep> & Pick<SqlStep, "id" | "tag" | "title">): SqlStep => ({ body: "Body text.", summary: `Summary of ${over.id}.`, ...over }) as SqlStep;
const walk: SqlStep[] = [
  s({ id: "intro", tag: "concept", title: "The app asks", tables: ["products"] }),
  s({ id: "all", tag: "query", title: "Every product", sql: "SELECT name, price\nFROM products", hl: [2], expect: { rows: 2 }, callouts: [{ on: { panel: "result", column: "price" }, text: "Prices are in rupees." }] }),
  s({ id: "guess", tag: "predict", title: "How many?", sql: "SELECT name FROM products WHERE price > 5000", expect: { rows: 1 }, predict: { ask: "How many rows come back?", options: ["0", "1", "2"], answer: 1, of: "rows", why: "Only the watch costs more." } }),
  s({ id: "typo", tag: "watch-out", title: "A typo", sql: "SELECT nmae FROM products", expect: { error: "nmae" } }),
  s({ id: "fan", tag: "data-change", title: "A new product", change: "INSERT INTO products VALUES (16)", sql: "SELECT name, price FROM products", expect: { rows: 3 } }),
  s({ id: "only", tag: "pattern", title: "Only what you show", sql: "SELECT name, price FROM products", expect: { rows: 2 }, app: null }),
];
const lesson = { id: "sql-x", slug: "x", walk, app: { kind: "cards", url: "shop.tintelix.app/products", title: "Products", fields: { title: "name", amount: "price" } } } as unknown as SqlLesson;

const ok = (rows: unknown[][]): StepRun => ({ outcome: { ok: true, result: { columns: ["name", "price"], rows }, command: "SELECT", rowCount: rows.length, ms: 1 }, replay: { supported: false, reason: "replay here" } });
const RUNS: StepRun[] = [
  { outcome: null, replay: null, snapshot: [{ table: "products", columns: ["id", "name"], rows: [[1, "Earbuds"]], total: 1 }] },
  ok([["Earbuds", "2499.00"], ["Watch", "5999.00"]]),
  {
    ...ok([["Watch", "5999.00"]]),
    replay: {
      supported: true,
      frames: [
        { clause: "FROM", note: "FROM starts with every row of products: 2 rows.", columns: ["name", "price"], rows: [["Earbuds", "2499.00"], ["Watch", "5999.00"]], total: 2 },
        { clause: "WHERE", note: "WHERE kept 1 of 2 rows.", columns: ["name", "price"], rows: [["Watch", "5999.00"]], total: 1 },
      ],
    },
  },
  { outcome: { ok: false, message: "There's no column called nmae." }, replay: null },
  ok([["Earbuds", "2499.00"], ["Watch", "5999.00"], ["Fan", "1899.00"]]),
  ok([["Earbuds", "2499.00"], ["Watch", "5999.00"]]),
];
const client = (fail = new Set<number>()) => ({
  step: vi.fn(async (_w: SqlStep[], i: number) => (fail.has(i) ? (fail.delete(i), { error: "The practice database restarted. Try it again." }) : RUNS[i]!)),
});

const title = () => screen.getByRole("heading", { level: 3 }).textContent;
const panel = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-panel='${name}']`)!;

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("Walkthrough", () => {
  it("reports the step it's on once opened, and each step moved to", async () => {
    const seen: number[] = [];
    render(<Walkthrough lesson={lesson} client={client()} onStep={(i) => seen.push(i)} />);
    await waitFor(() => expect(seen).toContain(0));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(seen).toContain(1));
  });

  it("shows step 1 of 6 with its tag, and moves with Next, Back and the arrow keys", async () => {
    const { container } = render(<Walkthrough lesson={lesson} client={client()} />);
    expect(screen.getByText("Step 1 of 6")).toBeTruthy();
    expect(container.querySelector(".walk-tag")!.textContent).toBe("Concept");
    expect(title()).toBe("The app asks");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(title()).toBe("Every product");
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(title()).toBe("How many?");
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(title()).toBe("The app asks");
  });

  it("leaves arrow keys to the editor and to anything outside the walkthrough", async () => {
    render(
      <>
        <Walkthrough lesson={lesson} client={client()} />
        <div className="cm-content" contentEditable suppressContentEditableWarning>
          SELECT
        </div>
        <button type="button">Task 2</button>
      </>,
    );
    fireEvent.keyDown(document.querySelector(".cm-content")!, { key: "ArrowRight" });
    fireEvent.keyDown(screen.getByRole("button", { name: "Task 2" }), { key: "ArrowRight" });
    expect(title()).toBe("The app asks");
  });

  it("opens at the step ?step= names, then drops it from the address", () => {
    window.history.replaceState(null, "", "/sql/x?step=typo#top");
    render(<Walkthrough lesson={lesson} client={client()} />);
    expect(title()).toBe("A typo");
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("#top");
  });

  it("keeps the linked step when effects run twice, as React's strict mode does in development", () => {
    window.history.replaceState(null, "", "/sql/x?step=typo");
    render(
      <StrictMode>
        <Walkthrough lesson={lesson} client={client()} />
      </StrictMode>,
    );
    expect(title()).toBe("A typo");
  });

  it.each([["nope"], ["100%"]])("opens at step 1 when the link names no step (?step=%s)", (id) => {
    window.history.replaceState(null, "", `/sql/x?step=${id}`);
    render(<Walkthrough lesson={lesson} client={client()} />);
    expect(title()).toBe("The app asks");
  });

  it("shows the step's query with its highlighted lines, and the real result", async () => {
    window.history.replaceState(null, "", "/sql/x?step=all");
    const { container } = render(<Walkthrough lesson={lesson} client={client()} />);
    expect([...container.querySelectorAll(".walk-sql .hl")].map((l) => l.textContent?.trim())).toEqual(["FROM products"]);
    await waitFor(() => expect(within(panel(container, "result")).getAllByRole("row")).toHaveLength(3));
  });

  it("covers Result and App during a prediction, then shows why and moves focus to the verdict", async () => {
    window.history.replaceState(null, "", "/sql/x?step=guess");
    const { container } = render(<Walkthrough lesson={lesson} client={client()} />);
    await waitFor(() => expect(panel(container, "result").textContent).toContain("Answer the question"));
    expect(panel(container, "result").querySelector("table")).toBeNull();
    expect(panel(container, "app").querySelector(".app-screen")).toBeNull();
    const one = screen.getByRole("button", { name: "1" });
    one.focus();
    fireEvent.click(one);
    expect(container.querySelector(".walk-verdict")!.textContent).toContain("Only the watch costs more.");
    expect(document.activeElement).toBe(container.querySelector(".walk-verdict"));
    expect(panel(container, "result").querySelector("table")).not.toBeNull();
    expect(panel(container, "app").querySelector(".app-screen")).not.toBeNull();
  });

  it("shows only the tables before the query while a prediction waits, so the replay can't give the answer away", async () => {
    window.history.replaceState(null, "", "/sql/x?step=guess");
    const { container } = render(<Walkthrough lesson={lesson} client={client()} />);
    const db = () => panel(container, "database");
    await waitFor(() => expect(db().textContent).toContain("Earbuds"));
    expect(db().textContent).not.toContain("WHERE kept");
    expect(db().querySelector(".sql-clauses")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "1" }));
    expect(db().querySelector(".sql-clauses")).not.toBeNull();
  });

  it("keeps focus on the same button at the last step, and that button takes focus to the tasks", async () => {
    render(
      <>
        <Walkthrough lesson={lesson} client={client()} />
        <div id="tasks" tabIndex={-1}>
          Tasks
        </div>
      </>,
    );
    window.history.replaceState(null, "", "/");
    const next = screen.getByRole("button", { name: "Next" });
    for (let i = 0; i < 5; i++) {
      next.focus();
      fireEvent.click(next);
    }
    expect(title()).toBe("Only what you show");
    expect(document.activeElement).toBe(next);
    expect(next.textContent).toBe("Go to the tasks");
    fireEvent.click(next);
    expect(document.activeElement).toBe(document.getElementById("tasks"));
  });

  it("puts focus on the step's heading after Try again, since the button goes away", async () => {
    const { container } = render(<Walkthrough lesson={lesson} client={client(new Set([0]))} />);
    await waitFor(() => screen.getByRole("button", { name: "Try again" }));
    screen.getByRole("button", { name: "Try again" }).focus();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(document.activeElement).toBe(container.querySelector(".walk-step h3"));
  });

  it("numbers each callout and pins the same number on its column", async () => {
    window.history.replaceState(null, "", "/sql/x?step=all");
    const { container } = render(<Walkthrough lesson={lesson} client={client()} />);
    expect(container.querySelector(".walk-callouts li")!.textContent).toBe("1Prices are in rupees.");
    await waitFor(() => expect(panel(container, "result").querySelector("th .pin")).not.toBeNull());
    const th = panel(container, "result").querySelector("th .pin")!.closest("th")!;
    expect(th.textContent).toBe("price1");
  });

  it("picks the first tab by the step's tag, and the tabs switch panels", async () => {
    const { container } = render(<Walkthrough lesson={lesson} client={client()} />);
    const selected = () => screen.getAllByRole("tab").find((t) => t.getAttribute("aria-selected") === "true")!.textContent;
    expect(selected()).toBe("Database");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(selected()).toBe("Result");
    fireEvent.click(screen.getByRole("tab", { name: "App" }));
    expect(selected()).toBe("App");
    expect(panel(container, "app").classList.contains("on")).toBe(true);
    expect(panel(container, "result").classList.contains("on")).toBe(false);
  });

  it("lets the phone tabs be moved with arrow keys, one tab in the Tab order at a time", async () => {
    render(<Walkthrough lesson={lesson} client={client()} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const tabs = () => screen.getAllByRole("tab");
    expect(tabs().map((t) => t.tabIndex)).toEqual(tabs().map((t) => (t.getAttribute("aria-selected") === "true" ? 0 : -1)));
    const result = screen.getByRole("tab", { name: "Result" });
    fireEvent.keyDown(result, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "App" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "App" }), { key: "Home" });
    expect(screen.getByRole("tab", { name: "Database" }).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Database" }));
    expect(screen.queryAllByRole("tabpanel")).toHaveLength(0);
  });

  it("opens a step with a scene on the Database tab, where the scene is drawn", () => {
    expect(firstTab({ id: "r", tag: "query", title: "t", body: "b", summary: "s", sql: "SELECT 1", scene: { kind: "rewind", of: "x" } } as SqlStep)).toBe("database");
    expect(firstTab({ id: "q", tag: "query", title: "t", body: "b", summary: "s", sql: "SELECT 1" } as SqlStep)).toBe("result");
  });

  it("hides the App panel and its tab when a step sets app to null", async () => {
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={lesson} client={client()} />);
    expect(panel(container, "app")).toBeNull();
    expect(screen.queryByRole("tab", { name: "App" })).toBeNull();
  });

  it("shows a failing step's plain error in Result", async () => {
    window.history.replaceState(null, "", "/sql/x?step=typo");
    const { container } = render(<Walkthrough lesson={lesson} client={client()} />);
    await waitFor(() => expect(panel(container, "result").textContent).toContain("There's no column called nmae."));
  });

  it("offers to try a step again after the worker restarts", async () => {
    const c = client(new Set([0]));
    const { container } = render(<Walkthrough lesson={lesson} client={c} />);
    await waitFor(() => expect(container.textContent).toContain("The practice database restarted."));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(panel(container, "database").textContent).toContain("Earbuds"));
  });

  it("asks for the next step ahead, once", async () => {
    const c = client();
    render(<Walkthrough lesson={lesson} client={c} />);
    await waitFor(() => expect(c.step).toHaveBeenCalledTimes(2));
    expect(c.step.mock.calls.map((call) => call[1])).toEqual([0, 1]);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
    await waitFor(() => expect(c.step).toHaveBeenCalledTimes(3));
    expect(c.step.mock.calls.map((call) => call[1])).toEqual([0, 1, 2]);
  });

  it("announces only the step title, and describes the step on request", () => {
    const { container } = render(<Walkthrough lesson={lesson} client={client()} />);
    const live = container.querySelectorAll("[aria-live]");
    expect(live).toHaveLength(1);
    expect(live[0]!.textContent).toBe("Step 1 of 6: The app asks");
    fireEvent.click(screen.getByText("Describe this step"));
    expect(container.querySelector(".walk-describe")!.textContent).toContain("Summary of intro.");
  });

  it("shows a meter step's rows read, pages and rows returned in the Database panel", async () => {
    const metered = [...walk.slice(0, 5), s({ id: "only", tag: "pattern", title: "Deep page", sql: "SELECT id FROM page_views LIMIT 10 OFFSET 10000", expect: { rows: 10, read: 10010 }, scene: { kind: "meter" }, app: null })];
    const runs = [...RUNS.slice(0, 5), { ...ok([[10001, "x"]]), scene: { kind: "meter", rowsRead: 10010, pages: 175, returned: 10 } } as StepRun];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={{ ...lesson, walk: metered } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(panel(container, "database").querySelector(".walk-meter")).not.toBeNull());
    const meter = panel(container, "database").querySelector(".walk-meter")!;
    expect(meter.querySelector("[data-measure='read']")!.textContent).toContain("10,010");
    expect(meter.querySelector("[data-measure='pages']")!.textContent).toContain("175");
    expect(meter.textContent).toContain("to return 10");
  });

  describe("a plan scene", () => {
    const root = {
      type: "Hash Join", label: "Hash Join", detail: "Hash Cond: (o.customer_id = c.id)", est: 680, actual: 60, loops: 1,
      children: [
        { type: "Seq Scan", label: "Seq Scan on orders o", est: 680, actual: 60, loops: 1, children: [] },
        { type: "Hash", label: "Hash", est: 490, actual: 20, loops: 1, children: [{ type: "Seq Scan", label: "Seq Scan on customers c", est: 490, actual: 20, loops: 1, removed: 3, children: [] }] },
      ],
    };
    const open = (predict = false) => {
      const steps = [...walk.slice(0, 5), s({ id: "only", tag: predict ? "predict" : "query", title: "A join's plan", sql: "SELECT c.name FROM orders o JOIN customers c ON c.id = o.customer_id", expect: { rows: 60 }, scene: { kind: "plan", analyze: true }, app: null, ...(predict ? { predict: { ask: "Which table is hashed?", options: ["orders", "customers"], answer: 1, of: "free" as const, why: "The smaller one." } } : {}) })];
      const runs = [...RUNS.slice(0, 5), { ...ok([["Aarav Shah"]]), scene: { kind: "plan", analyze: true, root } } as StepRun];
      window.history.replaceState(null, "", "/sql/x?step=only");
      return render(<Walkthrough lesson={{ ...lesson, walk: steps } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    };

    it("draws the nodes as EXPLAIN prints them, indented, with estimated and actual rows, read from the bottom up", async () => {
      const { container } = open();
      await waitFor(() => expect(panel(container, "database").querySelector(".walk-plan")).not.toBeNull());
      const nodes = [...panel(container, "database").querySelectorAll(".plan-node")];
      expect(nodes.map((n) => n.querySelector(".plan-label")!.textContent)).toEqual(["Hash Join", "Seq Scan on orders o", "Hash", "Seq Scan on customers c"]);
      expect(nodes.map((n) => n.getAttribute("data-depth"))).toEqual(["0", "1", "1", "2"]);
      expect(nodes[0]!.querySelector(".plan-detail")!.textContent).toBe("Hash Cond: (o.customer_id = c.id)");
      expect(nodes[3]!.querySelector(".plan-rows")!.textContent).toBe("estimated 490 rows · actual 20");
      expect(nodes[3]!.querySelector(".plan-removed")!.textContent).toBe("3 rows removed by the filter");
      expect(panel(container, "database").querySelector(".plan-note")!.textContent).toBe("Read it from the bottom up: the scans at the bottom read the tables, and each line passes its rows up to the line it sits under. The top line returns the result.");
    });

    it("shows no row counts on a write node, whose estimate and actual are the rows it returns, not the rows it wrote", async () => {
      const del = { type: "ModifyTable", label: "Delete on order_items", est: 0, actual: 0, loops: 1, children: [{ type: "Seq Scan", label: "Seq Scan on order_items", detail: "Filter: (quantity > 2)", est: 21, actual: 21, loops: 1, removed: 129, children: [] }] };
      const steps = [...walk.slice(0, 5), s({ id: "only", tag: "watch-out", title: "Delete", sql: "DELETE FROM order_items WHERE quantity > 2", expect: { rows: 21 }, scene: { kind: "plan", analyze: true }, app: null })];
      const runs = [...RUNS.slice(0, 5), { ...ok([]), scene: { kind: "plan", analyze: true, root: del } } as StepRun];
      window.history.replaceState(null, "", "/sql/x?step=only");
      const { container } = render(<Walkthrough lesson={{ ...lesson, walk: steps } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
      await waitFor(() => expect(panel(container, "database").querySelector(".walk-plan")).not.toBeNull());
      const nodes = panel(container, "database").querySelectorAll(".plan-node");
      expect(nodes[0]!.querySelector(".plan-rows")).toBeNull();
      expect(nodes[1]!.querySelector(".plan-rows")!.textContent).toBe("estimated 21 rows · actual 21");
    });

    it("stays covered while its prediction is open", async () => {
      const { container } = open(true);
      await waitFor(() => expect(panel(container, "database").textContent).toContain("Answer the question above"));
      expect(panel(container, "database").querySelector(".walk-plan")).toBeNull();
    });
  });

  it("words a write's meter by what it wrote: pages touched to insert, no rows read", async () => {
    const metered = [...walk.slice(0, 5), s({ id: "only", tag: "query", title: "Insert", sql: "INSERT INTO events (n) SELECT g FROM generate_series(1, 1000) AS g", expect: { rows: 1000, read: 0 }, scene: { kind: "meter" }, app: null })];
    const runs = [...RUNS.slice(0, 5), { ...ok([]), scene: { kind: "meter", command: "INSERT", rowsRead: 0, pages: 3612, returned: 1000 } } as StepRun];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={{ ...lesson, walk: metered } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(panel(container, "database").querySelector(".walk-meter")).not.toBeNull());
    const meter = panel(container, "database").querySelector(".walk-meter")!;
    expect(meter.querySelector("[data-measure='read']")).toBeNull();
    expect(meter.querySelector("[data-measure='pages']")!.textContent).toBe("3,612 page visits");
    expect(meter.querySelector(".meter-note")!.textContent).toBe("Postgres went to a page 3,612 times to insert 1,000 rows.");
  });

  it("shows what was sent with a step's $1 under its query", async () => {
    const steps = [...walk.slice(0, 5), s({ id: "only", tag: "query", title: "Log in", sql: "SELECT id, name FROM customers WHERE email = $1", params: ["' OR '1'='1"], expect: { rows: 0 }, app: null })];
    const runs = [...RUNS.slice(0, 5), ok([])];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={{ ...lesson, walk: steps } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(container.querySelector(".walk-params")).not.toBeNull());
    expect(container.querySelector(".walk-params")!.textContent).toBe("Sent with $1 = “' OR '1'='1”");
  });

  it("folds a long run of requests: the first three, how many more, and where the walkthrough stopped", async () => {
    const steps = [...walk.slice(0, 5), s({ id: "only", tag: "query", title: "N+1", sql: "SELECT id, customer_id FROM orders ORDER BY id", expect: { rows: 60, requests: 50 }, scene: { kind: "requests", each: { sql: "SELECT name FROM customers WHERE id = $1", param: "customer_id" } }, app: null })];
    const sent = [{ sql: "SELECT id, customer_id FROM orders ORDER BY id", rows: 60, ms: 1 }, ...Array.from({ length: 49 }, (_, k) => ({ sql: "SELECT name FROM customers WHERE id = $1", param: String(k + 1), rows: 1, ms: 1 }))];
    const runs = [...RUNS.slice(0, 5), { ...ok([[1, 1]]), scene: { kind: "requests", sent, capped: true, wanted: 61 } } as StepRun];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={{ ...lesson, walk: steps } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(panel(container, "database").querySelector(".walk-requests")).not.toBeNull());
    const db = panel(container, "database");
    expect(db.querySelectorAll(".walk-requests li")).toHaveLength(3);
    expect(db.querySelectorAll(".req-sql")[1]!.textContent).toBe("SELECT name FROM customers WHERE id = $1   ($1 = 1)");
    expect(db.querySelector(".req-more")!.textContent).toBe("and 47 more like it");
    expect(db.querySelector(".req-count")!.textContent).toBe("50 requests sent");
    expect(db.querySelector(".req-cap")!.textContent).toBe("This page would send 61 requests; the walkthrough stops at 50.");
  });

  it("says 1 row read, not 1 rows", async () => {
    const metered = [...walk.slice(0, 5), s({ id: "only", tag: "pattern", title: "One row", sql: "SELECT id FROM page_views WHERE id = 1", expect: { rows: 1, read: 1 }, scene: { kind: "meter" }, app: null })];
    const runs = [...RUNS.slice(0, 5), { ...ok([[1]]), scene: { kind: "meter", rowsRead: 1, pages: 3, returned: 1 } } as StepRun];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={{ ...lesson, walk: metered } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(panel(container, "database").querySelector(".walk-meter")).not.toBeNull());
    expect(panel(container, "database").querySelector("[data-measure='read']")!.textContent).toBe("1 row read");
  });

  it("covers a meter while its prediction is open, so the numbers can't give the answer away", async () => {
    const metered = [...walk.slice(0, 5), s({ id: "only", tag: "predict", title: "How many now?", sql: "SELECT id FROM page_views WHERE id = 1", expect: { rows: 1, read: 1 }, scene: { kind: "meter" }, app: null, predict: { ask: "How many rows does it read?", options: ["1", "20,000"], answer: 0, of: "free", why: "The index finds it." } })];
    const runs = [...RUNS.slice(0, 5), { ...ok([[1]]), scene: { kind: "meter", rowsRead: 1, pages: 3, returned: 1 } } as StepRun];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={{ ...lesson, walk: metered } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(panel(container, "database").textContent).toContain("Answer the question above"));
    expect(panel(container, "database").querySelector(".walk-meter")).toBeNull();
  });

  it("covers a requests scene while its prediction is open, so the request count can't give the answer away", async () => {
    const asked = [...walk.slice(0, 5), s({ id: "only", tag: "predict", title: "How many requests?", sql: "SELECT id, customer_id FROM orders LIMIT 2", expect: { rows: 2, requests: 3 }, scene: { kind: "requests", each: { sql: "SELECT name FROM customers WHERE id = $1", param: "customer_id" } }, app: null, predict: { ask: "How many requests does the page send?", options: ["1", "3"], answer: 1, of: "free", why: "One, then one per order." } })];
    const sent = [{ sql: "SELECT id, customer_id FROM orders LIMIT 2", rows: 2, ms: 1 }, { sql: "SELECT name FROM customers WHERE id = $1", param: "4", rows: 1, ms: 1 }, { sql: "SELECT name FROM customers WHERE id = $1", param: "7", rows: 1, ms: 1 }];
    const runs = [...RUNS.slice(0, 5), { ...ok([[1, 4], [2, 7]]), scene: { kind: "requests", sent } } as StepRun];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={{ ...lesson, walk: asked } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(panel(container, "database").textContent).toContain("Answer the question above"));
    expect(panel(container, "database").querySelector(".req-count")).toBeNull();
  });

  it("shows why the replay can't follow a query, then the step's tables", async () => {
    const runs = [...RUNS.slice(0, 5), { ...ok([["Earbuds", "2499.00"]]), replay: { supported: false, reason: "The replay can't follow UNION yet, so here's just its result." }, snapshot: [{ table: "products", columns: ["id", "name"], rows: [[1, "Earbuds"]], total: 1 }] } as StepRun];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={lesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(panel(container, "database").querySelector(".walk-table")).not.toBeNull());
    const db = panel(container, "database");
    expect(db.querySelector(".walk-wait")!.textContent).toBe("The replay can't follow UNION yet. These are the tables it reads.");
    expect(db.querySelector(".walk-table-name")!.textContent).toBe("products");
  });

  it("says why the replay can't follow a step with no tables to show, without pointing at a result that isn't in the panel", async () => {
    const runs = [...RUNS.slice(0, 5), { ...ok([["61"]]), replay: { supported: false, reason: "The replay can't step through a transaction yet, so here's just its result." } } as StepRun];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={lesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(panel(container, "result").textContent).toContain("61"));
    expect(panel(container, "database").querySelector(".walk-wait")!.textContent).toBe("The replay can't step through a transaction yet.");
  });

  it("shows the value a lane read when its SELECT returns one value, so a story about reading the stock can be followed", async () => {
    const read = { ok: true, command: "SELECT", rowCount: 1, ms: 1, result: { columns: ["stock"], rows: [[1]] } };
    const lanes = { kind: "lanes", names: ["Aarav", "Priya"], played: [
      { lane: 0, sql: "SELECT stock FROM products WHERE id = 8", note: "Reads one left.", outcome: read },
      { lane: 1, sql: "SELECT name, stock FROM products WHERE id = 8", note: "Reads it too.", outcome: { ...read, result: { columns: ["name", "stock"], rows: [["Table Lamp", 1]] } } },
    ] };
    const steps = [...walk.slice(0, 5), s({ id: "only", tag: "watch-out", title: "Both read", sql: "SELECT stock FROM products WHERE id = 8", expect: { rows: 1 }, scene: { kind: "lanes", names: ["Aarav", "Priya"], statements: [{ lane: 0, sql: "SELECT 1", note: "a" }, { lane: 1, sql: "SELECT 1", note: "b" }] }, app: null })];
    const runs = [...RUNS.slice(0, 5), { ...ok([[1]]), scene: lanes } as StepRun];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={{ ...lesson, walk: steps } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(container.querySelector(".walk-lanes")).not.toBeNull());
    expect([...container.querySelectorAll(".lane-ok")].map((e) => e.textContent)).toEqual(["Read stock = 1", "1 row"]);
  });

  it("draws a lanes scene: both lanes, each statement in its lane, its outcome, and why they're played in turn", async () => {
    const runs = [...RUNS.slice(0, 5), { ...ok([["61"]]), scene: { kind: "lanes", names: ["No transaction", "In a transaction"], played: [
      { lane: 0, sql: "INSERT …", note: "The order is saved.", outcome: { ok: true, result: { columns: [], rows: [] }, command: "INSERT", rowCount: 1, ms: 1 } },
      { lane: 1, sql: "INSERT …", note: "The item fails.", waitsFor: 0, outcome: { ok: false, message: "Boom." } },
    ] } } as StepRun];
    window.history.replaceState(null, "", "/sql/x?step=only");
    const { container } = render(<Walkthrough lesson={lesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    await waitFor(() => expect(panel(container, "database").querySelector(".walk-lanes")).not.toBeNull());
    const lanes = panel(container, "database").querySelector(".walk-lanes")!;
    expect([...lanes.querySelectorAll(".lane-head")].map((h) => h.textContent)).toEqual(["No transaction", "In a transaction"]);
    expect([...lanes.querySelectorAll(".lane-stmt")].map((x) => x.getAttribute("data-lane"))).toEqual(["0", "1"]);
    expect(lanes.querySelector(".lane-ok")!.textContent).toBe("1 row inserted");
    expect(lanes.querySelector(".lane-fail")!.textContent).toBe("Boom.");
    expect(lanes.querySelector(".lane-wait")!.textContent).toBe("Waits for 1");
    expect(lanes.textContent).toContain("The lanes are played in turn: this database has one connection.");
  });

  describe("rewind", () => {
    const rewound = (tag: SqlStep["tag"] = "pattern") => [
      ...walk.slice(0, 5),
      s({ id: "only", tag, title: "Move it into ON", sql: "SELECT name, price FROM products", expect: { rows: 3 }, scene: { kind: "rewind", of: "all" }, app: null, ...(tag === "predict" ? { predict: { ask: "How many?", options: ["2", "3"], answer: 1, of: "rows" as const, why: "One came back." } } : {}) }),
    ];
    const runs = [
      ...RUNS.slice(0, 5),
      {
        ...ok([["Earbuds", "2499.00"], ["Fan", "1899.00"], ["Watch", "5999.00"]]),
        scene: {
          kind: "rewind",
          of: "all",
          title: "Every product",
          before: { ok: true, result: { columns: ["name", "price"], rows: [["Earbuds", "2499.00"], ["Lamp", "1299.00"]] }, command: "SELECT", rowCount: 2, ms: 1 },
          beforeMarks: ["plain", "gone"],
          afterMarks: ["plain", "new", "new"],
        },
      } as StepRun,
    ];
    const open = (tag?: SqlStep["tag"]) => {
      window.history.replaceState(null, "", "/sql/x?step=only");
      return render(<Walkthrough lesson={{ ...lesson, walk: rewound(tag) } as SqlLesson} client={{ step: vi.fn(async (_w: SqlStep[], i: number) => runs[i]!) }} />);
    };

    it("shows the earlier step's result in the Database panel, its gone rows marked, and counts what changed", async () => {
      const { container } = open();
      await waitFor(() => expect(panel(container, "database").querySelector(".walk-rewind")).not.toBeNull());
      const rw = panel(container, "database").querySelector(".walk-rewind")!;
      expect(rw.textContent).toContain("Step 2, Every product");
      expect(rw.querySelectorAll("tbody tr")).toHaveLength(2);
      expect(rw.querySelectorAll("tbody tr.m-gone")).toHaveLength(1);
      expect(rw.querySelector(".rewind-note")!.textContent).toBe("Step 2 returned 2 rows; this step returns 3. 2 rows are new and 1 is gone.");
    });

    it("marks the rows that came back in the Result panel", async () => {
      const { container } = open();
      await waitFor(() => expect(panel(container, "result").querySelectorAll("tbody tr.m-new")).toHaveLength(2));
    });

    it("keeps the earlier result covered while a prediction is open", async () => {
      const { container } = open("predict");
      await waitFor(() => expect(panel(container, "database").textContent).toContain("Answer the question above"));
      expect(panel(container, "database").querySelector(".walk-rewind")).toBeNull();
    });
  });

  it("waits quietly for the database before the first step", () => {
    const { container } = render(<Walkthrough lesson={lesson} client={null} />);
    expect(panel(container, "database").textContent).toContain("Starting Postgres");
  });
});
