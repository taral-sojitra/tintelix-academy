import { describe, expect, it } from "vitest";
import { trace, type Tracer } from "./trace";

const pairs = (t: Tracer, { nums }: { nums: number[] }) => {
  const a = t.array("nums", nums);
  const i = t.pointer("i", a, 0);
  t.set("best", null);
  for (; i.at < a.length; i.move(1)) {
    t.count();
    a.mark(i.at, "compare");
    t.at("look", `look at ${a.get(i.at)}`);
    a.mark(i.at, null);
  }
  t.at("done", "done");
  t.result(nums.length);
};

describe("trace", () => {
  it("records one frame per at() with a copy of the state", () => {
    const run = trace(pairs, { nums: [4, 7] });
    expect(run.frames.map((f) => f.site)).toEqual(["look", "look", "done"]);
    expect(run.frames[0]!.structs.nums).toEqual({ kind: "array", values: [4, 7], marks: ["compare", null] });
    expect((run.frames[1]!.structs.nums as { values: unknown[]; marks: unknown[] }).marks).toEqual([null, "compare"]);
    expect(run.result).toBe(2);
    expect(run.stopped).toBeUndefined();
  });

  it("shows a pointer move in the next frame only", () => {
    const run = trace(pairs, { nums: [4, 7] });
    expect(run.frames[0]!.pointers).toEqual([{ name: "i", on: "nums", at: 0 }]);
    expect(run.frames[1]!.pointers).toEqual([{ name: "i", on: "nums", at: 1 }]);
  });

  it("adds counts into the step counter and keeps variables", () => {
    const run = trace(pairs, { nums: [1, 2, 3] });
    expect(run.frames.map((f) => f.steps)).toEqual([1, 2, 3, 3]);
    expect(run.frames[0]!.vars).toEqual({ best: null });
  });

  it("lets later writes leave earlier frames alone", () => {
    const run = trace(
      (t: Tracer) => {
        const a = t.array("a", [1]);
        t.at("one", "one");
        a.put(0, 9);
        t.set("x", 2);
        t.at("two", "two");
      },
      {},
    );
    expect((run.frames[0]!.structs.a as { values: unknown[]; marks: unknown[] }).values).toEqual([1]);
    expect(run.frames[0]!.vars).toEqual({});
    expect((run.frames[1]!.structs.a as { values: unknown[]; marks: unknown[] }).values).toEqual([9]);
  });

  it("stops a run that never ends at the frame limit", () => {
    const run = trace(
      (t: Tracer) => {
        for (;;) t.at("spin", "again");
      },
      {},
    );
    expect(run.frames).toHaveLength(400);
    expect(run.stopped).toBe("limit");
  });

  it("hides a pointer that has left its structure", () => {
    const run = trace(pairs, { nums: [5] });
    expect(run.frames.at(-1)!.pointers).toEqual([]);
  });
});

describe("trace grids", () => {
  it("records a grid's cells and marks, copied per frame", () => {
    const run = trace(
      (t: Tracer) => {
        const g = t.grid("g", 2, 3);
        g.put(0, 1, 5);
        g.mark(0, 1, "active");
        t.at("one", "one");
        g.put(1, 2, 7);
        g.clearMarks();
        t.at("two", "two");
      },
      {},
    );
    expect(run.frames[0]!.structs.g).toEqual({ kind: "grid", rows: [[null, 5, null], [null, null, null]], marks: [[null, "active", null], [null, null, null]] });
    expect(run.frames[1]!.structs.g).toEqual({ kind: "grid", rows: [[null, 5, null], [null, null, 7]], marks: [[null, null, null], [null, null, null]] });
  });
});

describe("trace maps", () => {
  it("keeps entries in the order they were first set, with marks", () => {
    const run = trace(
      (t: Tracer) => {
        const m = t.map("counts");
        m.put("b", 1);
        m.put("a", 2);
        m.put("b", 3);
        m.mark("a", "active");
        t.at("one", "one");
        m.remove("b");
        t.at("two", "two");
      },
      {},
    );
    expect(run.frames[0]!.structs.counts).toEqual({ kind: "map", entries: [["b", 3], ["a", 2]], marks: [null, "active"] });
    expect(run.frames[1]!.structs.counts).toEqual({ kind: "map", entries: [["a", 2]], marks: ["active"] });
  });
});

describe("trace calls and trees", () => {
  it("keeps a call stack, newest last, with a return value before the pop", () => {
    const run = trace(
      (t: Tracer) => {
        const c = t.calls("calls");
        c.push("f", "3");
        c.push("f", "2");
        t.at("deep", "two calls");
        c.ret(1);
        t.at("ret", "returned");
        c.pop();
        t.at("back", "one call");
      },
      {},
    );
    expect(run.frames.map((f) => f.structs.calls)).toEqual([
      { kind: "calls", frames: [{ fn: "f", args: "3" }, { fn: "f", args: "2" }] },
      { kind: "calls", frames: [{ fn: "f", args: "3" }, { fn: "f", args: "2", ret: 1 }] },
      { kind: "calls", frames: [{ fn: "f", args: "3" }] },
    ]);
  });
  it("builds a tree with children, binary sides, sub-labels and marks", () => {
    const run = trace(
      (t: Tracer) => {
        const tr = t.tree("calls");
        tr.node("a", "f(2)");
        tr.node("b", "f(1)", "a");
        tr.node("c", "f(0)", "a");
        tr.sub("b", "= 1");
        tr.mark("c", "bad");
        const bt = t.tree("bst");
        bt.node("5", "5");
        bt.node("7", "7", "5", "right");
        t.at("one", "built");
      },
      {},
    );
    expect(run.frames[0]!.structs.calls).toEqual({
      kind: "tree",
      root: "a",
      nodes: [
        { id: "a", label: "f(2)", children: ["b", "c"], mark: null },
        { id: "b", label: "f(1)", sub: "= 1", children: [], mark: null },
        { id: "c", label: "f(0)", children: [], mark: "bad" },
      ],
    });
    expect(run.frames[0]!.structs.bst).toEqual({
      kind: "tree",
      root: "5",
      nodes: [
        { id: "5", label: "5", left: null, right: "7", mark: null },
        { id: "7", label: "7", left: null, right: null, mark: null },
      ],
    });
  });
});

describe("trace lists", () => {
  it("keeps nodes in the order made, with next links, the head and named tags", () => {
    const run = trace(
      (t: Tracer) => {
        const l = t.list("list");
        l.add("a", 1);
        l.add("b", 2);
        l.link("a", "b");
        l.head("a");
        l.tag("curr", "b");
        l.mark("a", "done");
        t.at("one", "built");
        l.link("b", "a");
        l.link("a", null);
        l.put("a", 9);
        l.head("b");
        l.tag("curr", null);
        t.at("two", "flipped");
      },
      {},
    );
    expect(run.frames[0]!.structs.list).toEqual({
      kind: "list",
      head: "a",
      nodes: [
        { id: "a", value: 1, next: "b", mark: "done" },
        { id: "b", value: 2, next: null, mark: null },
      ],
      tags: [{ name: "curr", at: "b" }],
    });
    expect(run.frames[1]!.structs.list).toMatchObject({ head: "b", nodes: [{ value: 9, next: null }, { next: "a" }], tags: [] });
  });
});

describe("trace stacks and queues", () => {
  it("records a stack bottom first and a queue front first, with marks", () => {
    const run = trace(
      (t: Tracer) => {
        const s = t.stack("stack");
        const q = t.queue("queue");
        s.push("(");
        s.push("[");
        s.mark(1, "active");
        q.push(1);
        q.push(2);
        t.at("one", "pushed");
        expect(s.pop()).toBe("[");
        expect(s.peek()).toBe("(");
        expect(q.shift()).toBe(1);
        expect(q.front()).toBe(2);
        t.at("two", "taken");
      },
      {},
    );
    expect(run.frames[0]!.structs).toEqual({
      stack: { kind: "stack", items: ["(", "["], marks: [null, "active"] },
      queue: { kind: "queue", items: [1, 2], marks: [null, null] },
    });
    expect(run.frames[1]!.structs).toEqual({ stack: { kind: "stack", items: ["("], marks: [null] }, queue: { kind: "queue", items: [2], marks: [null] } });
  });
});

describe("trace heaps", () => {
  it("keeps the heap's array with marks as values move", () => {
    const run = trace(
      (t: Tracer) => {
        const h = t.heap("heap");
        h.push(5);
        h.push(3);
        h.mark(1, "active");
        t.at("one", "pushed");
        h.swap(0, 1);
        expect(h.get(0)).toBe(3);
        expect(h.removeLast()).toBe(5);
        h.put(0, 9);
        t.at("two", "moved");
      },
      {},
    );
    expect(run.frames[0]!.structs.heap).toEqual({ kind: "heap", values: [5, 3], marks: [null, "active"] });
    expect(run.frames[1]!.structs.heap).toEqual({ kind: "heap", values: [9], marks: ["active"] });
  });
});

describe("trace heap second labels", () => {
  it("keeps a small second label with each value as it moves, and leaves it out when none is given", () => {
    const run = trace(
      (t: Tracer) => {
        const h = t.heap("frontier");
        h.push(7, "to 1");
        h.push(2, "to 2");
        h.swap(0, 1);
        t.at("one", "pushed");
        h.removeLast();
        h.put(0, 5, "to 3");
        t.at("two", "moved");
        t.heap("plain").push(1);
        t.at("three", "plain");
      },
      {},
    );
    expect(run.frames[0]!.structs.frontier).toEqual({ kind: "heap", values: [2, 7], marks: [null, null], subs: ["to 2", "to 1"] });
    expect(run.frames[1]!.structs.frontier).toEqual({ kind: "heap", values: [5], marks: [null], subs: ["to 3"] });
    expect(run.frames[2]!.structs.plain).toEqual({ kind: "heap", values: [1], marks: [null] });
  });
});

describe("trace compact trees and word ends", () => {
  it("records a compact tree and which nodes end a word", () => {
    const run = trace(
      (t: Tracer) => {
        const tr = t.tree("trie", { compact: true });
        tr.node("^", "·");
        tr.node("a", "a", "^");
        tr.end("a", true);
        t.at("one", "built");
      },
      {},
    );
    expect(run.frames[0]!.structs.trie).toEqual({
      kind: "tree",
      root: "^",
      compact: true,
      nodes: [
        { id: "^", label: "·", children: ["a"], mark: null },
        { id: "a", label: "a", children: [], mark: null, end: true },
      ],
    });
  });
});

describe("trace graphs", () => {
  it("keeps nodes, edges, marks and sub-labels", () => {
    const run = trace(
      (t: Tracer) => {
        const g = t.graph("g", [{ id: "0", label: "0", x: 0, y: 0 }, { id: "1", label: "1", x: 1, y: 0 }], [{ a: "0", b: "1", w: 4 }], { directed: true });
        g.mark("1", "active");
        g.markEdge(0, "found");
        g.sub("0", "in 0");
        t.at("one", "drawn");
      },
      {},
    );
    expect(run.frames[0]!.structs.g).toEqual({
      kind: "graph",
      directed: true,
      nodes: [
        { id: "0", label: "0", x: 0, y: 0, sub: "in 0", mark: null },
        { id: "1", label: "1", x: 1, y: 0, mark: "active" },
      ],
      edges: [{ a: "0", b: "1", w: 4, mark: "found" }],
    });
  });
});

describe("trace forests", () => {
  it("keeps a parent per node, with marks and a second label", () => {
    const run = trace(
      (t: Tracer) => {
        const f = t.forest("groups", 3);
        f.link("1", "0");
        f.mark("1", "active");
        f.sub("0", "size 2");
        t.at("one", "linked");
        f.link("2", "0");
        f.sub("0", null);
        f.clearMarks();
        t.at("two", "again");
      },
      {},
    );
    expect(run.frames[0]!.structs.groups).toEqual({
      kind: "forest",
      nodes: [
        { id: "0", label: "0", parent: null, sub: "size 2", mark: null },
        { id: "1", label: "1", parent: "0", mark: "active" },
        { id: "2", label: "2", parent: null, mark: null },
      ],
    });
    expect(run.frames[1]!.structs.groups).toEqual({
      kind: "forest",
      nodes: [
        { id: "0", label: "0", parent: null, mark: null },
        { id: "1", label: "1", parent: "0", mark: null },
        { id: "2", label: "2", parent: "0", mark: null },
      ],
    });
  });
});

describe("trace tables", () => {
  it("keeps a labelled grid of cells that start empty, with marks", () => {
    const run = trace(
      (t: Tracer) => {
        const tb = t.table("dp", ["money", "best"], ["0", "1", "2"]);
        tb.put(0, 0, 2);
        tb.put(1, 0, 2);
        tb.mark(1, 0, "active");
        expect(tb.get(0, 0)).toBe(2);
        expect(tb.get(1, 2)).toBe(null);
        t.at("one", "filled");
        tb.clearMarks();
        t.at("two", "cleared");
      },
      {},
    );
    expect(run.frames[0]!.structs.dp).toEqual({
      kind: "table",
      rows: ["money", "best"],
      cols: ["0", "1", "2"],
      cells: [[2, null, null], [2, null, null]],
      marks: [[null, null, null], ["active", null, null]],
    });
    expect((run.frames[1]!.structs.dp as { marks: unknown[][] }).marks[1]![0]).toBe(null);
  });
});

describe("trace intervals", () => {
  it("keeps bars on a number line, in their shown order, with marks", () => {
    const run = trace(
      (t: Tracer) => {
        const iv = t.intervals("bookings", { min: 0, max: 10 });
        iv.add("a", 2, 6);
        iv.add("b", 1, 3);
        iv.mark("a", "active");
        t.at("one", "added");
        iv.order(["b", "a"]);
        iv.set("b", 1, 6);
        iv.remove("a");
        t.at("two", "merged");
      },
      {},
    );
    expect(run.frames[0]!.structs.bookings).toEqual({ kind: "intervals", min: 0, max: 10, bars: [{ id: "a", from: 2, to: 6, mark: "active" }, { id: "b", from: 1, to: 3, mark: null }] });
    expect(run.frames[1]!.structs.bookings).toEqual({ kind: "intervals", min: 0, max: 10, bars: [{ id: "b", from: 1, to: 6, mark: null }] });
  });
});
