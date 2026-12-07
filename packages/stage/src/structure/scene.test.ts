// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { Frame } from "@tintelix/schema";
import { createStructureScene } from "./scene";

const frame = (over: Partial<Frame> = {}): Frame => ({
  site: "check",
  note: "3 + 8 = 11",
  structs: { nums: { kind: "array", values: [3, 8, 1, 9, 4, 6], marks: ["compare", "compare", null, null, null, null] } },
  pointers: [
    { name: "i", on: "nums", at: 0 },
    { name: "j", on: "nums", at: 1 },
  ],
  vars: { target: 10, sum: 11 },
  steps: 1,
  ...over,
});

describe("createStructureScene", () => {
  it("draws an array's cells with their indexes, values and marks", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame(), { counter: "Pairs checked" });
    const cells = el.querySelectorAll<HTMLElement>(".ts-array[data-id='nums'] .ts-cell");
    expect(cells).toHaveLength(6);
    expect([...cells].map((c) => c.querySelector("b")!.textContent)).toEqual(["3", "8", "1", "9", "4", "6"]);
    expect(cells[0]!.querySelector("i")!.textContent).toBe("0");
    expect(cells[0]!.classList.contains("m-compare")).toBe(true);
    expect(cells[2]!.className).toBe("ts-cell");
  });

  it("moves the same pointer element when a pointer moves", () => {
    const el = document.createElement("div");
    const scene = createStructureScene(el);
    scene.render(frame());
    const j = el.querySelector<HTMLElement>(".ts-ptr[data-name='j']")!;
    expect(j.style.getPropertyValue("--at")).toBe("1");
    scene.render(frame({ pointers: [{ name: "i", on: "nums", at: 0 }, { name: "j", on: "nums", at: 2 }] }));
    expect(el.querySelector(".ts-ptr[data-name='j']")).toBe(j);
    expect(j.style.getPropertyValue("--at")).toBe("2");
    expect(j.textContent).toBe("j");
  });

  it("stacks two pointers on one cell", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame({ pointers: [{ name: "i", on: "nums", at: 3 }, { name: "j", on: "nums", at: 3 }] }));
    const [i, j] = [...el.querySelectorAll<HTMLElement>(".ts-ptr")];
    expect(i!.style.getPropertyValue("--row")).toBe("0");
    expect(j!.style.getPropertyValue("--row")).toBe("1");
  });

  it("lists variables and the step counter", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame({ steps: 4 }), { counter: "Pairs checked" });
    expect([...el.querySelectorAll(".ts-vars dt")].map((d) => d.textContent)).toEqual(["target", "sum"]);
    expect([...el.querySelectorAll(".ts-vars dd")].map((d) => d.textContent)).toEqual(["10", "11"]);
    expect(el.querySelector(".ts-steps")!.textContent).toBe("Pairs checked: 4");
  });

  it("says an empty array is empty and hides the counter without a label", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame({ structs: { nums: { kind: "array", values: [], marks: [] } }, pointers: [], vars: {} }));
    expect(el.querySelector(".ts-array .ts-empty")!.textContent).toBe("empty");
    expect(el.querySelector(".ts-steps")).toBeNull();
    expect(el.querySelector(".ts-vars")).toBeNull();
  });

  it("shows null as a dash and clears the scene on destroy", () => {
    const el = document.createElement("div");
    const scene = createStructureScene(el);
    scene.render(frame({ vars: { best: null } }));
    expect(el.querySelector(".ts-vars dd")!.textContent).toBe("—");
    scene.destroy();
    expect(el.innerHTML).toBe("");
  });
});

describe("createStructureScene grids", () => {
  it("draws a grid's rows and columns with marks", () => {
    const el = document.createElement("div");
    const f = frame({ structs: { g: { kind: "grid", rows: [[1, 2, 3], [4, null, null]], marks: [[null, "active", null], [null, null, null]] } }, pointers: [] });
    createStructureScene(el).render(f);
    const rows = el.querySelectorAll(".ts-grid[data-id='g'] tbody tr");
    expect(rows).toHaveLength(2);
    expect([...rows[0]!.querySelectorAll("td")].map((c) => c.textContent)).toEqual(["1", "2", "3"]);
    expect(rows[1]!.querySelectorAll("td")[1]!.textContent).toBe("");
    expect(rows[0]!.querySelectorAll("td")[1]!.className).toBe("m-active");
    expect([...el.querySelectorAll(".ts-grid thead th")].map((c) => c.textContent)).toEqual(["", "0", "1", "2"]);
    expect([...el.querySelectorAll(".ts-grid tbody th")].map((c) => c.textContent)).toEqual(["0", "1"]);
  });
});

describe("createStructureScene maps", () => {
  it("draws a map as key and value rows", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame({ structs: { counts: { kind: "map", entries: [["r", 2], ["a", 0]], marks: ["active", null] } }, pointers: [] }));
    const rows = el.querySelectorAll(".ts-map[data-id='counts'] tbody tr");
    expect([...rows].map((r) => [...r.children].map((c) => c.textContent))).toEqual([["r", "2"], ["a", "0"]]);
    expect(rows[0]!.className).toBe("m-active");
  });
  it("says an empty map is empty", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame({ structs: { counts: { kind: "map", entries: [], marks: [] } }, pointers: [] }));
    expect(el.querySelector(".ts-map .ts-empty")!.textContent).toBe("empty");
  });
});

describe("createStructureScene long maps", () => {
  it("splits a map into columns of at most 8 rows, in order", () => {
    const el = document.createElement("div");
    const entries = Array.from({ length: 11 }, (_, i) => [String(i), i] as [string, number]);
    createStructureScene(el).render(frame({ structs: { seen: { kind: "map", entries, marks: entries.map(() => null) } }, pointers: [] }));
    const tables = el.querySelectorAll(".ts-map[data-id='seen'] table");
    expect([...tables].map((t) => t.querySelectorAll("tr").length)).toEqual([8, 3]);
    expect([...el.querySelectorAll(".ts-map td:first-child")].map((c) => c.textContent)).toEqual(entries.map(([k]) => k));
  });
});

describe("createStructureScene calls and trees", () => {
  it("draws the call stack newest on top, with return values", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame({ structs: { calls: { kind: "calls", frames: [{ fn: "f", args: "3" }, { fn: "f", args: "2", ret: 1 }] } }, pointers: [] }));
    expect([...el.querySelectorAll(".ts-calls li")].map((li) => li.textContent)).toEqual(["f(2)= 1", "f(3)"]);
  });
  it("shows the newest 6 calls and counts the rest", () => {
    const el = document.createElement("div");
    const frames = Array.from({ length: 9 }, (_, i) => ({ fn: "f", args: String(9 - i) }));
    createStructureScene(el).render(frame({ structs: { calls: { kind: "calls", frames } }, pointers: [] }));
    const items = [...el.querySelectorAll(".ts-calls li")].map((li) => li.textContent);
    expect(items).toEqual(["f(1)", "f(2)", "f(3)", "f(4)", "f(5)", "f(6)", "3 more calls below"]);
  });
  it("draws a tree top down: one group per node, one line per parent link", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(
      frame({
        structs: {
          calls: {
            kind: "tree",
            root: "a",
            nodes: [
              { id: "a", label: "f(2)", children: ["b", "c"], mark: null },
              { id: "b", label: "f(1)", sub: "= 1", children: [], mark: "done" },
              { id: "c", label: "f(0)", children: [], mark: "bad" },
            ],
          },
        },
        pointers: [],
      }),
    );
    const svg = el.querySelector(".ts-tree[data-id='calls'] svg")!;
    expect([...svg.querySelectorAll("g.ts-node")].map((g) => [g.getAttribute("class"), g.querySelector("text")!.textContent])).toEqual([
      ["ts-node", "f(2)"],
      ["ts-node m-done", "f(1)"],
      ["ts-node m-bad", "f(0)"],
    ]);
    expect(svg.querySelectorAll("line")).toHaveLength(2);
    expect(svg.querySelector("g.ts-node.m-done .ts-sub")!.textContent).toBe("= 1");
    // The parent sits midway over its two children.
    const x = (i: number) => Number(svg.querySelectorAll("g.ts-node")[i]!.getAttribute("data-x"));
    expect(x(0)).toBe((x(1) + x(2)) / 2);
  });
});

describe("createStructureScene lists", () => {
  const list = (nodes: { id: string; value: number; next: string | null }[], head: string | null, tags: { name: string; at: string }[] = []) =>
    frame({ structs: { list: { kind: "list", head, nodes: nodes.map((n) => ({ ...n, mark: null })), tags } }, pointers: [] });
  it("draws a box per node in the order made, an arrow per link, and the head", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(list([{ id: "a", value: 1, next: "b" }, { id: "b", value: 2, next: null }], "a", [{ name: "curr", at: "b" }]));
    const svg = el.querySelector(".ts-list[data-id='list'] svg")!;
    expect([...svg.querySelectorAll("g.ts-lnode text.v")].map((t) => t.textContent)).toEqual(["1", "2"]);
    expect(svg.querySelectorAll("path.ts-link")).toHaveLength(1);
    expect(svg.querySelector("path.ts-link")!.getAttribute("class")).toBe("ts-link");
    expect([...svg.querySelectorAll("text.ts-tag")].map((t) => t.textContent)).toEqual(["head", "curr"]);
  });
  it("bends a link that points back to an earlier node", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(list([{ id: "a", value: 1, next: null }, { id: "b", value: 2, next: "a" }], "b"));
    expect(el.querySelector("path.ts-link")!.getAttribute("class")).toBe("ts-link back");
  });
});

describe("createStructureScene stacks and queues", () => {
  it("draws a stack top first and a queue front first, labelled", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(
      frame({
        structs: { stack: { kind: "stack", items: ["(", "["], marks: [null, "active"] }, queue: { kind: "queue", items: [1, 2, 3], marks: [null, null, null] } },
        pointers: [],
      }),
    );
    expect([...el.querySelectorAll(".ts-stack li")].map((li) => [li.textContent, li.className])).toEqual([
      ["[", "m-active"],
      ["(", ""],
    ]);
    expect([...el.querySelectorAll(".ts-queue li b")].map((b) => b.textContent)).toEqual(["1", "2", "3"]);
    expect(el.querySelector(".ts-queue")!.textContent).toContain("front");
  });
  it("says an empty stack is empty", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame({ structs: { stack: { kind: "stack", items: [], marks: [] } }, pointers: [] }));
    expect(el.querySelector(".ts-stack .ts-empty")!.textContent).toBe("empty");
  });
});

describe("createStructureScene heaps", () => {
  it("draws the array and the same values as a tree, children of i at 2i + 1 and 2i + 2", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame({ structs: { heap: { kind: "heap", values: [1, 3, 2, 7], marks: [null, "active", null, null] } }, pointers: [] }));
    expect([...el.querySelectorAll(".ts-heap .ts-hcells b")].map((b) => b.textContent)).toEqual(["1", "3", "2", "7"]);
    const svg = el.querySelector(".ts-heap svg")!;
    expect([...svg.querySelectorAll("g.ts-node text")].map((t) => t.textContent)).toEqual(["1", "3", "2", "7"]);
    expect(svg.querySelectorAll("line")).toHaveLength(3);
    expect(svg.querySelectorAll("g.ts-node.m-active")).toHaveLength(1);
  });
});

describe("createStructureScene compact trees", () => {
  it("draws compact nodes narrower, and a word's last letter with a second outline", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(
      frame({
        structs: {
          trie: { kind: "tree", root: "^", compact: true, nodes: [{ id: "^", label: "·", children: ["a"], mark: null }, { id: "a", label: "a", children: [], mark: null, end: true }] },
        },
        pointers: [],
      }),
    );
    const rects = el.querySelectorAll(".ts-tree g.ts-node rect");
    expect(rects[0]!.getAttribute("width")).toBe("30");
    expect(el.querySelectorAll(".ts-tree g.ts-node.end rect")).toHaveLength(2);
  });
});

describe("createStructureScene order", () => {
  it("lays structures out in the frame's order, whatever earlier frames drew first", () => {
    const el = document.createElement("div");
    const scene = createStructureScene(el);
    scene.render(frame({ structs: { matches: { kind: "map", entries: [], marks: [] } }, pointers: [] }));
    scene.render(
      frame({
        structs: {
          trie: { kind: "tree", root: "^", nodes: [{ id: "^", label: "·", children: [], mark: null }] },
          matches: { kind: "map", entries: [], marks: [] },
        },
        pointers: [],
      }),
    );
    expect([...el.querySelectorAll(".ts-main > [data-id]")].map((e) => e.getAttribute("data-id"))).toEqual(["trie", "matches"]);
  });
});

describe("createStructureScene graphs", () => {
  it("draws a circle per node and an arrow per edge, with weights", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(
      frame({
        structs: {
          g: {
            kind: "graph",
            directed: true,
            nodes: [
              { id: "0", label: "0", mark: "done" },
              { id: "1", label: "1", mark: null },
              { id: "2", label: "2", mark: null },
            ],
            edges: [{ a: "0", b: "1", w: 4, mark: null }, { a: "1", b: "2", mark: "found" }],
          },
        },
        pointers: [],
      }),
    );
    const svg = el.querySelector(".ts-graph[data-id='g'] svg")!;
    expect([...svg.querySelectorAll("g.ts-gnode text")].map((t) => t.textContent)).toEqual(["0", "1", "2"]);
    expect(svg.querySelectorAll("line.ts-edge")).toHaveLength(2);
    expect(svg.querySelectorAll("line.ts-edge[marker-end]")).toHaveLength(2);
    expect(svg.querySelector("text.ts-w")!.textContent).toBe("4");
    expect(svg.querySelectorAll("g.ts-gnode.m-done")).toHaveLength(1);
    expect(svg.querySelectorAll("line.ts-edge.m-found")).toHaveLength(1);
  });
});

describe("createStructureScene graph labels", () => {
  it("sets labels of four or more letters smaller, so a word like cold sits inside its circle", () => {
    const el = document.createElement("div");
    const nodes = [{ id: "a", label: "cog", mark: null }, { id: "b", label: "cold", mark: null }];
    createStructureScene(el).render(frame({ structs: { g: { kind: "graph", directed: false, nodes, edges: [] } }, pointers: [] }));
    const texts = [...el.querySelectorAll<SVGTextElement>(".ts-graph g.ts-gnode > text")];
    expect(texts.map((t) => t.classList.contains("ts-long"))).toEqual([false, true]);
  });
});

describe("createStructureScene graph badges", () => {
  it("shows a node's second label as a badge on its corner", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame({ structs: { g: { kind: "graph", directed: true, nodes: [{ id: "0", label: "0", sub: "2", mark: null }], edges: [] } }, pointers: [] }));
    expect(el.querySelector(".ts-graph g.ts-badge text")!.textContent).toBe("2");
  });
});

describe("createStructureScene heap second labels", () => {
  it("writes each value's second label in its cell and under its tree node", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(frame({ structs: { frontier: { kind: "heap", values: [2, 7], marks: [null, null], subs: ["to 2", "to 1"] } }, pointers: [] }));
    expect([...el.querySelectorAll(".ts-heap .ts-hcells small")].map((s) => s.textContent)).toEqual(["to 2", "to 1"]);
    expect([...el.querySelectorAll(".ts-heap svg text.ts-sub")].map((s) => s.textContent)).toEqual(["to 2", "to 1"]);
  });
});

describe("createStructureScene negative weights", () => {
  it("writes a negative weight with a minus sign", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(
      frame({ structs: { g: { kind: "graph", directed: true, nodes: [{ id: "0", label: "0", mark: null }, { id: "1", label: "1", mark: null }], edges: [{ a: "0", b: "1", w: -4, mark: null }] } }, pointers: [] }),
    );
    expect(el.querySelector(".ts-graph text.ts-w")!.textContent).toBe("−4");
  });
});

describe("createStructureScene forests", () => {
  it("draws each root's tree side by side, captioned with the root's second label", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(
      frame({
        structs: {
          groups: {
            kind: "forest",
            nodes: [
              { id: "0", label: "0", parent: null, sub: "size 3", mark: null },
              { id: "1", label: "1", parent: "0", mark: "active" },
              { id: "2", label: "2", parent: "1", mark: null },
              { id: "3", label: "3", parent: null, sub: "size 1", mark: null },
            ],
          },
        },
        pointers: [],
      }),
    );
    const figs = [...el.querySelectorAll(".ts-forest figure")];
    expect(figs).toHaveLength(2);
    expect(figs.map((f) => f.querySelector("figcaption")!.textContent)).toEqual(["size 3", "size 1"]);
    expect([...figs[0]!.querySelectorAll("g.ts-node text")].map((t) => t.textContent)).toEqual(["0", "1", "2"]);
    expect(figs[0]!.querySelectorAll("line")).toHaveLength(2);
    expect(figs[0]!.querySelectorAll("g.ts-node.m-active")).toHaveLength(1);
  });
});

describe("createStructureScene tables", () => {
  it("draws a table with column labels on top, row labels down the side and marked cells", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(
      frame({ structs: { dp: { kind: "table", rows: ["money", "best"], cols: ["0", "1"], cells: [[2, 7], [2, null]], marks: [[null, null], [null, "active"]] } }, pointers: [] }),
    );
    expect([...el.querySelectorAll(".ts-table thead th")].map((th) => th.textContent)).toEqual(["", "0", "1"]);
    expect([...el.querySelectorAll(".ts-table tbody th")].map((th) => th.textContent)).toEqual(["money", "best"]);
    expect([...el.querySelectorAll(".ts-table tbody td")].map((td) => td.textContent)).toEqual(["2", "7", "2", ""]);
    expect(el.querySelectorAll(".ts-table td.m-active")).toHaveLength(1);
  });
});

describe("createStructureScene intervals", () => {
  it("draws a bar per interval over a number line, each labelled with its ends", () => {
    const el = document.createElement("div");
    createStructureScene(el).render(
      frame({ structs: { bookings: { kind: "intervals", min: 0, max: 10, bars: [{ id: "a", from: 1, to: 3, mark: "active" }, { id: "b", from: 9, to: 9, mark: null }] } }, pointers: [] }),
    );
    const bars = [...el.querySelectorAll(".ts-intervals g.ts-bar")];
    expect(bars).toHaveLength(2);
    expect(bars.map((b) => b.querySelector("text")!.textContent)).toEqual(["1–3", "9"]);
    expect(el.querySelectorAll(".ts-intervals g.ts-bar.m-active")).toHaveLength(1);
    expect(el.querySelectorAll(".ts-intervals text.ts-tick")).toHaveLength(11);
  });
});

describe("createStructureScene long queues", () => {
  it("shows a long queue's first 12 items and how many more wait behind them", () => {
    const el = document.createElement("div");
    const items = Array.from({ length: 30 }, (_, i) => `w${i}`);
    createStructureScene(el).render(frame({ structs: { queue: { kind: "queue", items, marks: items.map(() => null) } }, pointers: [] }));
    expect(el.querySelectorAll(".ts-queue ol li b")).toHaveLength(12);
    expect(el.querySelector(".ts-queue .ts-more")!.textContent).toBe("+18 more");
  });
});
