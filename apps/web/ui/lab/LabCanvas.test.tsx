// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { evaluate, recipeRush, type PartLoad } from "@tintelix/content/lab";
import type { LabDesign } from "@tintelix/schema";
import { addPart, setMachines, setShards, toggleLink } from "./design";
import { LabCanvas } from "./LabCanvas";
import { Palette } from "./Palette";
import { PartPanel } from "./PartPanel";

let problems: string[] = [];

function Harness({ initial = recipeRush.start, loads }: { initial?: LabDesign; loads?: Record<string, PartLoad> }) {
  const [design, setDesign] = useState(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const part = design.parts.find((p) => p.id === selected);
  return (
    <>
      <Palette design={design} onAdd={(kind, at) => setDesign((d) => addPart(d, kind, at))} />
      <LabCanvas design={design} selected={selected} onSelect={setSelected} onChange={setDesign} onProblem={(m) => problems.push(m)} loads={loads} label="Your design" />
      {part && <PartPanel design={design} part={part} onChange={setDesign} shards />}
      <output data-testid="design">{JSON.stringify(design)}</output>
    </>
  );
}

const current = (): LabDesign => JSON.parse(screen.getByTestId("design").textContent!);
const box = (id: string) => document.querySelector<HTMLElement>(`.lab-box[data-part="${id}"]`)!;
const links = () => [...document.querySelectorAll(".lab-wire")].map((w) => w.getAttribute("data-link")).sort();

beforeEach(() => {
  problems = [];
});

describe("the Design Lab canvas", () => {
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
    expect(box("app").getAttribute("aria-label")).toBe("App server, 5 machines, Overloaded: 394% busy · 4 idle");
    expect(box("db").getAttribute("aria-label")).toBe(`Database, 1 machine, ${box("db").querySelector(".lab-busy")!.textContent}`);
    expect(box("users").getAttribute("aria-label")).toBe("Users");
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
    expect(box("db").getAttribute("aria-label")).toBe("Database, 6 machines in 3 shards");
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
});
