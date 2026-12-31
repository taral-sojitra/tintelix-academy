// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { apiFlood, evaluate, offeredParts, orderEmails, partnerBreaker, recipeRush, type PartLoad } from "@tintelix/content/lab";
import type { LabChallenge, LabDesign } from "@tintelix/schema";
import { addPart, removePart, setMachines, setShards, toggleLink } from "./design";
import { LabCanvas } from "./LabCanvas";
import { Palette } from "./Palette";
import { PartPanel } from "./PartPanel";

let problems: string[] = [];

function Harness({ initial = recipeRush.start, loads, challenge }: { initial?: LabDesign; loads?: Record<string, PartLoad>; challenge?: LabChallenge }) {
  const [design, setDesign] = useState(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const part = design.parts.find((p) => p.id === selected);
  const t = challenge?.traffic;
  return (
    <>
      <Palette design={design} onAdd={(kind, at) => setDesign((d) => addPart(d, kind, at))} parts={challenge && offeredParts(challenge)} traffic={t} />
      <LabCanvas design={design} selected={selected} onSelect={setSelected} onChange={setDesign} onProblem={(m) => problems.push(m)} loads={loads} traffic={t} label="Your design" />
      {part && <PartPanel design={design} part={part} onChange={setDesign} shards={!challenge} traffic={t} partner={!!t?.partner} parts={challenge && offeredParts(challenge)} />}
      <output data-testid="design">{JSON.stringify(design)}</output>
    </>
  );
}

const current = (): LabDesign => JSON.parse(screen.getByTestId("design").textContent!);
const box = (id: string) => document.querySelector<HTMLElement>(`.lab-box[data-part="${id}"]`)!;
/** A box button's name: its one hidden label. */
const named = (id: string) => box(id).querySelector(".sr-only")?.textContent ?? null;
const links = () => [...document.querySelectorAll(".lab-wire")].map((w) => w.getAttribute("data-link")).sort();

beforeEach(() => {
  problems = [];
});

describe("the Design Lab canvas", () => {
  it("names each box with one label that starts with its part and says what the box shows", () => {
    const r = evaluate(recipeRush.start, recipeRush.traffic);
    if (!r.ok) throw new Error("expected a run");
    render(<Harness initial={recipeRush.start} loads={r.parts} />);
    const app = box("app");
    expect(app.hasAttribute("aria-label")).toBe(false);
    const label = app.querySelector(".sr-only")!.textContent!;
    expect(label).toMatch(/^App server, \d+ machines?, /);
    expect(screen.getByRole("button", { name: label })).toBe(app);
    // What the box shows is drawn for the eye only, so it isn't read twice.
    expect(app.querySelector(".lab-tilewrap")!.closest("[aria-hidden=true]")).toBeTruthy();
    expect(app.querySelector(".lab-box-text")!.closest("[aria-hidden=true]")).toBeTruthy();
  });

  it("draws a box for every part and a wire for every link", () => {
    render(<Harness />);
    expect([...document.querySelectorAll(".lab-box")].map((b) => b.getAttribute("data-part"))).toEqual(["users", "app", "db"]);
    expect(links()).toEqual(["app>db", "users>app"]);
    expect(box("app").textContent).toContain("App server");
  });

  it("adds a part from the palette, and says when it's already on the canvas", () => {
    render(<Harness />);
    const cache = screen.getByRole("button", { name: "Cache" });
    expect(cache.getAttribute("aria-describedby")).toBeTruthy();
    expect(document.getElementById(cache.getAttribute("aria-describedby")!)!.textContent).toBe("About 100,000 requests a second per machine");
    fireEvent.click(cache);
    expect(box("cache")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Cache" }) as HTMLButtonElement).disabled).toBe(true);
    expect(document.getElementById(screen.getByRole("button", { name: "Cache" }).getAttribute("aria-describedby")!)!.textContent).toBe("On the canvas");
    expect(screen.getByRole("button", { name: "App server" }).hasAttribute("disabled")).toBe(true);
    expect(within(screen.getByRole("group", { name: "Add a part" })).queryByRole("button", { name: "Users" })).toBeNull();
  });

  it("selects a box with a click or Enter, and the panel shows that part", () => {
    render(<Harness />);
    fireEvent.click(box("app"));
    expect(box("app").getAttribute("aria-pressed")).toBe("true");
    const panel = screen.getByRole("region", { name: "App server" });
    expect(within(panel).getByText(/Runs your code/).textContent).toContain("About 1,600 requests a second per machine.");
    expect(within(panel).getByRole("link", { name: "About this part" }).getAttribute("href")).toBe("/components#app-server");
    // A button's Enter is a click.
    fireEvent.click(box("db"));
    expect(screen.getByRole("region", { name: "Database" })).toBeTruthy();
    expect(box("app").getAttribute("aria-pressed")).toBe("false");
  });

  it("steps machines within the part's limits, with the database's primary and replicas spelled out", () => {
    render(<Harness />);
    fireEvent.click(box("app"));
    const fewer = screen.getByRole("button", { name: "Fewer app servers" }) as HTMLButtonElement;
    expect(fewer.disabled).toBe(true);
    for (let i = 0; i < 25; i++) fireEvent.click(screen.getByRole("button", { name: "More app servers" }));
    expect(current().parts.find((p) => p.id === "app")!.machines).toBe(20);
    expect((screen.getByRole("button", { name: "More app servers" }) as HTMLButtonElement).disabled).toBe(true);
    expect(box("app").textContent).toContain("×20");
    fireEvent.click(box("db"));
    expect(screen.getByRole("region", { name: "Database" }).textContent).toContain("One machine takes every read and write.");
    fireEvent.click(screen.getByRole("button", { name: "More database machines" }));
    expect(screen.getByRole("region", { name: "Database" }).textContent).toContain("1 primary for writes, 1 read replica");
    fireEvent.click(screen.getByRole("button", { name: "More database machines" }));
    expect(screen.getByRole("region", { name: "Database" }).textContent).toContain("1 primary for writes, 2 read replicas");
  });

  it("offers only allowed links to parts on the canvas, and toggles them", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Cache" }));
    fireEvent.click(box("app"));
    const sends = screen.getByRole("group", { name: "Sends requests to" });
    expect(within(sends).getAllByRole("button").map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
      ["Cache", "false"],
      ["Database", "true"],
    ]);
    fireEvent.click(within(sends).getByRole("button", { name: "Cache" }));
    expect(links()).toEqual(["app>cache", "app>db", "users>app"]);
    fireEvent.click(within(sends).getByRole("button", { name: "Database" }));
    expect(links()).toEqual(["app>cache", "users>app"]);
    fireEvent.click(box("db"));
    expect(screen.getByRole("region", { name: "Database" }).textContent).toContain("A database is the end of the line.");
    expect(screen.queryByRole("group", { name: "Sends requests to" })).toBeNull();
  });

  it("removes a part with its wires, and offers no Remove for Users", () => {
    render(<Harness />);
    fireEvent.click(box("users"));
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    fireEvent.click(box("app"));
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(document.querySelector('.lab-box[data-part="app"]')).toBeNull();
    expect(links()).toEqual([]);
    expect(screen.queryByRole("region", { name: "App server" })).toBeNull();
  });

  it("moves the selected box with the arrow keys", () => {
    render(<Harness />);
    const before = current().parts.find((p) => p.id === "app")!;
    fireEvent.keyDown(box("app"), { key: "ArrowRight" });
    expect(current().parts.find((p) => p.id === "app")!.x).toBe(before.x);
    fireEvent.click(box("app"));
    fireEvent.keyDown(box("app"), { key: "ArrowRight" });
    fireEvent.keyDown(box("app"), { key: "ArrowDown" });
    expect(current().parts.find((p) => p.id === "app")!).toMatchObject({ x: before.x + 10, y: before.y + 10 });
  });

  const drag = (from: HTMLElement, to: Element | null) => {
    // jsdom has no layout, so the element under the pointer is stubbed.
    document.elementFromPoint ??= () => null;
    const spy = vi.spyOn(document, "elementFromPoint").mockReturnValue(to);
    act(() => {
      fireEvent.pointerDown(from, { pointerId: 1, clientX: 10, clientY: 10, button: 0 });
      fireEvent.pointerMove(from, { pointerId: 1, clientX: 200, clientY: 40 });
      fireEvent.pointerUp(from, { pointerId: 1, clientX: 200, clientY: 40 });
    });
    spy.mockRestore();
  };
  const handle = (id: string) => document.querySelector<HTMLElement>(`.lab-handle[data-handle="${id}"]`)!;

  it("connects by dragging from a handle to another box", () => {
    render(<Harness initial={addPart(recipeRush.start, "lb")} />);
    drag(handle("users"), box("lb"));
    expect(links()).toEqual(["app>db", "users>lb"]);
    drag(handle("lb"), box("app").querySelector("b"));
    expect(links()).toEqual(["app>db", "lb>app", "users>lb"]);
    expect(document.querySelector(".lab-rubber")).toBeNull();
  });

  it("explains a refused link at the end of a drag", () => {
    render(<Harness initial={addPart(addPart(recipeRush.start, "lb"), "cache")} />);
    drag(handle("cache"), box("lb"));
    expect(problems).toEqual(["A cache can't send to a load balancer."]);
    expect(links()).toEqual(["app>db", "users>app"]);
  });

  it("makes no link when a drag ends on the same box, on empty canvas or off the canvas", () => {
    render(<Harness />);
    drag(handle("app"), box("app"));
    drag(handle("app"), document.querySelector(".lab-inner"));
    drag(handle("app"), null);
    expect(links()).toEqual(["app>db", "users>app"]);
    expect(problems).toEqual([]);
    expect(document.querySelector(".lab-rubber")).toBeNull();
  });

  it("shows how busy each box is from a result, and which parts are off the path", () => {
    const d = setMachines(addPart(toggleLink(addPart(recipeRush.start, "cache"), "app", "cache"), "lb"), "app", 4);
    const r = evaluate(d, recipeRush.traffic);
    if (!r.ok) throw new Error("expected a run");
    render(<Harness initial={d} loads={r.parts} />);
    expect(box("app").querySelector(".lab-busy")!.textContent).toBe("Overloaded: 394% busy · 3 idle");
    expect(box("app").querySelector(".lab-busy")!.className).toContain("busy-over");
    expect(box("cache").querySelector(".lab-busy")!.textContent).toBe("2% busy");
    expect(box("cache").querySelector(".lab-busy")!.className).toContain("busy-ok");
    expect(box("lb").querySelector(".lab-busy")!.textContent).toBe("Not on the path: it costs machines and does nothing");
  });

  it("adds a part dropped from the palette, and still takes the next click after the drag", async () => {
    render(<Harness />);
    document.elementFromPoint ??= () => null;
    const spy = vi.spyOn(document, "elementFromPoint").mockReturnValue(document.querySelector(".lab-inner"));
    const lb = screen.getByRole("button", { name: "Load balancer" });
    act(() => {
      fireEvent.pointerDown(lb, { pointerId: 1, clientX: 5, clientY: 5, button: 0 });
      fireEvent.pointerMove(lb, { pointerId: 1, clientX: 300, clientY: 100 });
      fireEvent.pointerUp(lb, { pointerId: 1, clientX: 300, clientY: 100 });
    });
    spy.mockRestore();
    expect(box("lb")).toBeTruthy();
    // The browser sends no click to the dragged button once it's disabled; the next click elsewhere still counts.
    await act(() => new Promise((r) => setTimeout(r, 0)));
    fireEvent.click(screen.getByRole("button", { name: "Cache" }));
    expect(box("cache")).toBeTruthy();
  });

  it("names each box for a screen reader: part, machines and load", () => {
    const d = setMachines(recipeRush.start, "app", 5);
    const r = evaluate(d, recipeRush.traffic);
    if (!r.ok) throw new Error("expected a run");
    render(<Harness initial={d} loads={r.parts} />);
    expect(named("app")).toBe("App server, 5 machines, Overloaded: 394% busy · 4 idle");
    expect(named("db")).toBe(`Database, 1 machine, ${box("db").querySelector(".lab-busy")!.textContent}`);
    expect(named("users")).toBe("Users");
  });

  it("never shows 100% busy for a part that isn't overloaded", () => {
    render(<Harness loads={{ app: { id: "app", kind: "app", onPath: true, busy: 0.996, idle: 0 } }} />);
    expect(box("app").querySelector(".lab-busy")!.textContent).toBe("99% busy");
  });

  it("ignores drops on another canvas, such as the lesson's design", () => {
    render(
      <>
        <Harness initial={addPart(recipeRush.start, "lb")} />
        <LabCanvas design={addPart(recipeRush.start, "lb")} readOnly label="The lesson's design" />
      </>,
    );
    const other = screen.getByRole("group", { name: "The lesson's design" });
    const mine = () => [...screen.getByRole("group", { name: "Your design" }).querySelectorAll(".lab-wire")].map((w) => w.getAttribute("data-link")).sort();
    drag(handle("users"), other.querySelector('.lab-box[data-part="lb"]'));
    expect(mine()).toEqual(["app>db", "users>app"]);
    document.elementFromPoint ??= () => null;
    const spy = vi.spyOn(document, "elementFromPoint").mockReturnValue(other.querySelector(".lab-inner"));
    const cache = screen.getByRole("button", { name: "Cache" });
    act(() => {
      fireEvent.pointerDown(cache, { pointerId: 1, clientX: 5, clientY: 5, button: 0 });
      fireEvent.pointerMove(cache, { pointerId: 1, clientX: 300, clientY: 100 });
      fireEvent.pointerUp(cache, { pointerId: 1, clientX: 300, clientY: 100 });
    });
    spy.mockRestore();
    expect(current().parts.some((p) => p.kind === "cache")).toBe(false);
  });

  it("steps a database's shards, with the spec's line for one machine and for more per shard", () => {
    render(<Harness />);
    fireEvent.click(box("db"));
    const panel = () => screen.getByRole("region", { name: "Database" });
    expect((screen.getByRole("button", { name: "Fewer shards" }) as HTMLButtonElement).disabled).toBe(true);
    expect(panel().textContent).toContain("Machines");
    fireEvent.click(screen.getByRole("button", { name: "More shards" }));
    fireEvent.click(screen.getByRole("button", { name: "More shards" }));
    expect(current().parts.find((p) => p.id === "db")!.shards).toBe(3);
    expect(panel().textContent).toContain("Machines per shard");
    expect(panel().textContent).toContain("3 shards, each one machine taking its share of reads and writes");
    fireEvent.click(screen.getByRole("button", { name: "More database machines per shard" }));
    expect(panel().textContent).toContain("3 shards, each with 1 primary for writes and 1 read replica");
    fireEvent.click(screen.getByRole("button", { name: "More database machines per shard" }));
    expect(panel().textContent).toContain("3 shards, each with 1 primary for writes and 2 read replicas");
    for (let i = 0; i < 9; i++) fireEvent.click(screen.getByRole("button", { name: "More shards" }));
    expect(current().parts.find((p) => p.id === "db")!.shards).toBe(8);
    expect((screen.getByRole("button", { name: "More shards" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows a sharded database\'s total machines on its badge and "3 shards" under its name', () => {
    render(<Harness initial={setMachines(setShards(recipeRush.start, "db", 3), "db", 2)} />);
    expect(box("db").querySelector(".lab-count")!.textContent).toBe("×6");
    expect(box("db").querySelector(".lab-sub")!.textContent).toBe("3 shards");
    expect(named("db")).toBe("Database, 6 machines in 3 shards");
  });

  it("makes the link handle bigger on touch screens", () => {
    const css = readFileSync(join(__dirname, "lab.css"), "utf8");
    expect(css).toMatch(/@media \(pointer: coarse\)\s*\{[^}]*\.lab-handle\s*\{[^}]*width:\s*26px;\s*height:\s*26px/);
  });

  it("offers no shards on a challenge that doesn't teach them, and names per-shard machines for screen readers", () => {
    const { unmount } = render(<PartPanel design={recipeRush.start} part={recipeRush.start.parts.find((p) => p.id === "db")!} onChange={() => {}} />);
    expect(screen.queryByRole("button", { name: "More shards" })).toBeNull();
    unmount();
    const d = setShards(recipeRush.start, "db", 3);
    render(<PartPanel design={d} part={d.parts.find((p) => p.id === "db")!} onChange={() => {}} shards />);
    expect(screen.getByRole("button", { name: "More database machines per shard" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fewer database machines per shard" })).toBeTruthy();
  });

  const palette = () => [...within(screen.getByRole("group", { name: "Add a part" })).getAllByRole("button")];
  const note = (name: string) => document.getElementById(within(screen.getByRole("group", { name: "Add a part" })).getByRole("button", { name }).getAttribute("aria-describedby")!)!.textContent;

  it("offers only the challenge's parts in the palette, with workers' capacity from the job", () => {
    const a = render(<Harness initial={orderEmails.start} challenge={orderEmails} />);
    expect(palette().map((b) => b.querySelector("b")!.textContent)).toEqual(["Load balancer", "App server", "Database", "Message queue", "Workers"]);
    // Named by what it shows (WCAG 2.5.3): the part's name; its note is the description, not part of the name.
    for (const b of palette()) {
      const name = b.querySelector("b")!.textContent!;
      expect(b.hasAttribute("aria-label")).toBe(false);
      expect(b.dataset.kind).toBeTruthy();
      expect(screen.getByRole("button", { name })).toBe(b);
      const note = document.getElementById(b.getAttribute("aria-describedby")!)!;
      expect(note.classList.contains("lab-add-note") && note.textContent!.length > 0).toBe(true);
    }
    expect(note("Workers")).toBe("About 200 emails a second per machine");
    expect(note("Message queue")).toBe("About 50,000 messages a second per machine");
    a.unmount();
    const b = render(<Harness initial={apiFlood.start} challenge={apiFlood} />);
    expect(palette().map((x) => x.querySelector("b")!.textContent)).toEqual(["Load balancer", "API gateway", "App server", "Database"]);
    expect(note("API gateway")).toBe("About 20,000 requests a second per machine");
    b.unmount();
    render(<Harness initial={partnerBreaker.start} challenge={partnerBreaker} />);
    expect(palette().map((x) => x.querySelector("b")!.textContent)).toEqual(["Load balancer", "App server", "Database"]);
  });

  it('switches the gateway\'s rate limit and the app servers\' breaker in the panel, and shows "Limit on" and "Breaker on" on the boxes', () => {
    const a = render(<Harness initial={addPart(apiFlood.start, "gateway")} challenge={apiFlood} />);
    fireEvent.click(box("gateway"));
    const limit = screen.getByRole("button", { name: "Limit each client to 100 a second" });
    expect(limit.getAttribute("aria-pressed")).toBe("false");
    expect(box("gateway").textContent).not.toContain("Limit on");
    fireEvent.click(limit);
    expect(screen.getByRole("button", { name: "Limit each client to 100 a second" }).getAttribute("aria-pressed")).toBe("true");
    expect(box("gateway").textContent).toContain("Limit on");
    expect(named("gateway")).toBe("API gateway, 1 machine, limit on");
    expect(current().parts.find((p) => p.id === "gateway")!.limit).toBe(true);
    fireEvent.click(box("app"));
    expect(screen.queryByRole("button", { name: "Circuit breaker on calls to the payment partner" })).toBeNull();
    a.unmount();
    render(<Harness initial={partnerBreaker.start} challenge={partnerBreaker} />);
    fireEvent.click(box("app"));
    fireEvent.click(screen.getByRole("button", { name: "Circuit breaker on calls to the payment partner" }));
    expect(screen.getByRole("button", { name: "Circuit breaker on calls to the payment partner" }).getAttribute("aria-pressed")).toBe("true");
    expect(box("app").textContent).toContain("Breaker on");
    expect(current().parts.find((p) => p.id === "app")!.breaker).toBe(true);
  });

  it("shows the partner fixed, with its time, and no Remove", () => {
    render(<Harness initial={partnerBreaker.start} challenge={partnerBreaker} />);
    expect(box("partner").textContent).toContain("Takes 2,000 ms");
    expect(box("partner").querySelector(".lab-count")).toBeNull();
    expect(named("partner")).toBe("Payment partner, takes 2,000 ms");
    expect(links()).toEqual(["app>db", "app>partner", "users>app"]);
    fireEvent.click(box("partner"));
    const panel = screen.getByRole("region", { name: "Payment partner" });
    expect(panel.textContent).toContain("Today it takes 2,000 ms to answer.");
    expect(within(panel).queryByRole("button", { name: "Remove" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: /More/ })).toBeNull();
    expect(within(panel).getByRole("link", { name: "About this part" }).getAttribute("href")).toBe("/system-design/retries-and-circuit-breakers");
  });

  it("says what the partner and the workers do after a run, without a busy figure for the partner", () => {
    const shop = (breaker: boolean): LabDesign => ({ ...partnerBreaker.reference, parts: partnerBreaker.reference.parts.map((p) => (p.kind === "app" ? { ...p, breaker } : p)) });
    const on = evaluate(shop(true), partnerBreaker.traffic);
    const a = render(<Harness initial={shop(true)} challenge={partnerBreaker} loads={on.ok ? on.parts : undefined} />);
    expect(box("partner").querySelector(".lab-busy")!.textContent).toBe("Not called");
    expect(box("partner").querySelector(".lab-busy")!.className).toContain("busy-off");
    a.unmount();
    const off = evaluate(shop(false), partnerBreaker.traffic);
    render(<Harness initial={shop(false)} challenge={partnerBreaker} loads={off.ok ? off.parts : undefined} />);
    expect(box("partner").querySelector(".lab-busy")!.textContent).toBe("Checkouts call it");
    expect(box("app").querySelector(".lab-busy")!.textContent).toBe("Overloaded: 4,229% busy");
  });

  it("names only parts the challenge offers when there's nothing to connect", () => {
    const a = render(<Harness initial={removePart(recipeRush.start, "db")} />);
    fireEvent.click(box("app"));
    expect(screen.getByRole("group", { name: "Sends requests to" }).textContent).toContain("Nothing to connect yet. Add cache machines or database machines first.");
    a.unmount();
    render(<Harness initial={removePart(orderEmails.start, "db")} challenge={orderEmails} />);
    fireEvent.click(box("app"));
    expect(screen.getByRole("group", { name: "Sends requests to" }).textContent).toContain("Nothing to connect yet. Add database machines or message queue machines first.");
    fireEvent.click(box("users"));
    expect(screen.getByRole("group", { name: "Sends requests to" }).textContent).not.toContain("API gateways");
  });
});
