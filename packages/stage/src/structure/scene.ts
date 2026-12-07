import type { Frame, Snapshot, Value } from "@tintelix/schema";

export interface StructureScene {
  /** Draws a frame. Elements are kept by key, so what moved animates instead of being redrawn. */
  render(frame: Frame, opts?: { counter?: string }): void;
  destroy(): void;
}

const text = (v: Value) => (v === null ? "—" : String(v));

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
}

/**
 * The DSA stage: each structure in a frame drawn as plain HTML (framework-free, like the system scene's
 * boxes), pointers under their cells, and a data panel with the variables and the step counter.
 */
export function createStructureScene(root: HTMLElement): StructureScene {
  root.classList.add("tx-struct");
  const main = el("div", "ts-main", root);
  const side = el("div", "ts-side", root);
  const arrays = new Map<string, { box: HTMLElement; row: HTMLElement; ptrs: HTMLElement }>();

  const grids = new Map<string, HTMLElement>();

  function drawGrid(id: string, snap: Extract<Snapshot, { kind: "grid" }>) {
    let box = grids.get(id);
    if (!box) {
      box = el("div", "ts-grid", main);
      box.dataset.id = id;
      el("span", "ts-name", box).textContent = id;
      el("table", "", box);
      grids.set(id, box);
    }
    const cols = snap.rows[0]?.length ?? 0;
    const table = box.querySelector("table")!;
    const head = `<thead><tr><th></th>${Array.from({ length: cols }, (_, c) => `<th>${c}</th>`).join("")}</tr></thead>`;
    const body = snap.rows
      .map((row, r) => `<tr><th>${r}</th>${row.map((v, c) => `<td${snap.marks[r]?.[c] ? ` class="m-${snap.marks[r]![c]}"` : ""}>${v === null ? "" : String(v).replace(/[&<>]/g, "")}</td>`).join("")}</tr>`)
      .join("");
    table.innerHTML = head + `<tbody>${body}</tbody>`;
  }

  const maps = new Map<string, HTMLElement>();

  /** Call stacks and trees: redrawn whole each frame. */
  const boxes = new Map<string, { kind: string; box: HTMLElement }>();
  const box = (id: string, kind: string, cls: string) => {
    const had = boxes.get(id);
    if (had?.kind === kind) return had.box;
    had?.box.remove();
    const b = el("div", cls, main);
    b.dataset.id = id;
    boxes.set(id, { kind, box: b });
    return b;
  };

  /** The newest cards shown; the rest are counted. */
  const CALLS_SHOWN = 6;

  function drawCalls(id: string, snap: Extract<Snapshot, { kind: "calls" }>) {
    const b = box(id, "calls", "ts-calls");
    b.replaceChildren();
    el("span", "ts-name", b).textContent = "call stack";
    const ol = el("ol", "", b);
    const newest = snap.frames.slice(-CALLS_SHOWN).reverse();
    newest.forEach((f, i) => {
      const li = el("li", i === 0 ? "top" : "", ol);
      el("span", "", li).textContent = `${f.fn}(${f.args})`;
      if (f.ret !== undefined) el("b", "", li).textContent = `= ${text(f.ret)}`;
    });
    const rest = snap.frames.length - newest.length;
    if (rest > 0) el("li", "more", ol).textContent = `${rest} more call${rest === 1 ? "" : "s"} below`;
    if (!snap.frames.length) el("li", "ts-empty", ol).textContent = "empty";
  }

  /** Tree layout, in SVG units: a slot per leaf, a level per depth (set per tree in treeSvg). */

  function drawTree(id: string, snap: Extract<Snapshot, { kind: "tree" }>) {
    const b = box(id, "tree", "ts-tree");
    b.replaceChildren();
    el("span", "ts-name", b).textContent = id;
    const svg = treeSvg(id, snap);
    if (svg) b.append(svg);
    else el("span", "ts-empty", b).textContent = "empty";
  }

  /** Intervals: a bar per interval, each on its own row, over a number line with a tick per whole number. */
  function drawIntervals(id: string, snap: Extract<Snapshot, { kind: "intervals" }>) {
    const b = box(id, "intervals", "ts-intervals");
    b.replaceChildren();
    el("span", "ts-name", b).textContent = id;
    const NS = "http://www.w3.org/2000/svg";
    const make = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element, textContent?: string) => {
      const e = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      if (textContent !== undefined) e.textContent = textContent;
      parent.append(e);
      return e;
    };
    const UNIT = 26;
    const ROW = 30;
    const PAD = 14;
    const x = (v: number) => PAD + (v - snap.min) * UNIT;
    const w = PAD * 2 + (snap.max - snap.min) * UNIT;
    const h = Math.max(snap.bars.length, 1) * ROW + 30;
    const svg = make("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": `${id}: ${snap.bars.map((s) => `${s.from} to ${s.to}`).join(", ") || "none"}` }, b);
    svg.style.setProperty("--w", String(w));
    const axis = h - 22;
    make("line", { class: "ts-axis", x1: x(snap.min), y1: axis, x2: x(snap.max), y2: axis }, svg);
    for (let v = snap.min; v <= snap.max; v++) {
      make("line", { class: "ts-tickmark", x1: x(v), y1: axis - 3, x2: x(v), y2: axis + 3 }, svg);
      make("text", { class: "ts-tick", x: x(v), y: axis + 16 }, svg, String(v));
    }
    snap.bars.forEach((s, i) => {
      const g = make("g", { class: s.mark ? `ts-bar m-${s.mark}` : "ts-bar" }, svg);
      const y = 4 + i * ROW;
      const bw = Math.max((s.to - s.from) * UNIT, 8);
      make("rect", { x: x(s.from) - (s.to === s.from ? 4 : 0), y, width: bw, height: 20, rx: 6 }, g);
      make("text", { x: x(s.from) + (s.to - s.from) * UNIT / 2, y: y + 14 }, g, s.from === s.to ? String(s.from) : `${s.from}–${s.to}`);
    });
  }

  /** A DP table: column labels across the top, row labels down the side. */
  function drawTable(id: string, snap: Extract<Snapshot, { kind: "table" }>) {
    const b = box(id, "table", "ts-table");
    b.replaceChildren();
    el("span", "ts-name", b).textContent = id;
    const wrap = el("div", "ts-tscroll", b);
    const table = el("table", "", wrap);
    const head = el("tr", "", el("thead", "", table));
    el("th", "", head);
    for (const c of snap.cols) el("th", "", head).textContent = c;
    const body = el("tbody", "", table);
    snap.cells.forEach((row, r) => {
      const tr = el("tr", "", body);
      el("th", "", tr).textContent = snap.rows[r] ?? "";
      row.forEach((v, c) => {
        const m = snap.marks[r]?.[c];
        el("td", m ? `m-${m}` : "", tr).textContent = v === null ? "" : text(v);
      });
    });
  }

  /** A forest: each root's tree drawn small, side by side, captioned with the root's second label. */
  function drawForest(id: string, snap: Extract<Snapshot, { kind: "forest" }>) {
    const b = box(id, "forest", "ts-tree ts-forest");
    b.replaceChildren();
    el("span", "ts-name", b).textContent = id;
    const row = el("div", "ts-trees", b);
    const kids = new Map<string, string[]>(snap.nodes.map((n) => [n.id, []]));
    for (const n of snap.nodes) if (n.parent !== null) kids.get(n.parent)?.push(n.id);
    const under = (root: string): string[] => [root, ...kids.get(root)!.flatMap(under)];
    for (const root of snap.nodes.filter((n) => n.parent === null)) {
      const ids = new Set(under(root.id));
      const nodes = snap.nodes.filter((n) => ids.has(n.id)).map((n) => ({ id: n.id, label: n.label, children: kids.get(n.id)!, mark: n.mark }));
      const fig = el("figure", "", row);
      const svg = treeSvg(`${id} ${root.label}`, { kind: "tree", root: root.id, nodes, compact: true });
      if (svg) fig.append(svg);
      if (root.sub) el("figcaption", "", fig).textContent = root.sub;
    }
  }

  /** A heap: its array as a row of cells, and the same values as a tree beneath. */
  function drawHeap(id: string, snap: Extract<Snapshot, { kind: "heap" }>) {
    const b = box(id, "heap", "ts-heap");
    b.replaceChildren();
    el("span", "ts-name", b).textContent = `${id} · smallest on top`;
    if (!snap.values.length) {
      el("span", "ts-empty", b).textContent = "empty";
      return;
    }
    const row = el("ol", "ts-hcells", b);
    snap.values.forEach((v, i) => {
      const li = el("li", snap.marks[i] ? `m-${snap.marks[i]}` : "", row);
      el("i", "", li).textContent = String(i);
      el("b", "", li).textContent = text(v);
      if (snap.subs?.[i]) el("small", "", li).textContent = snap.subs[i]!;
    });
    const id2 = (i: number) => `h${i}`;
    const nodes = snap.values.map((v, i) => ({
      id: id2(i),
      label: text(v),
      ...(snap.subs?.[i] ? { sub: snap.subs[i]! } : {}),
      left: 2 * i + 1 < snap.values.length ? id2(2 * i + 1) : null,
      right: 2 * i + 2 < snap.values.length ? id2(2 * i + 2) : null,
      mark: snap.marks[i] ?? null,
    }));
    const svg = treeSvg(id, { kind: "tree", root: id2(0), nodes });
    if (svg) b.append(svg);
  }

  /** The SVG for a tree, or null when it has no nodes to draw. */
  function treeSvg(id: string, snap: Extract<Snapshot, { kind: "tree" }>): SVGSVGElement | null {
    // Compact trees (tries: a letter per node) pack tighter, since they run deep.
    const SLOT = snap.compact ? 40 : 64;
    const LEVEL = snap.compact ? 52 : 72;
    const W = snap.compact ? 30 : 52;
    const nodes = new Map(snap.nodes.map((n) => [n.id, n]));
    const pos = new Map<string, { x: number; y: number }>();
    let next = 0;
    let depth = 0;
    // Leaves take the next slot left to right; a parent sits midway over its first and last child.
    // A binary node with one child keeps an empty slot for the missing side, so left stays left.
    const place = (nid: string | null, d: number): number => {
      depth = Math.max(depth, d);
      const n = nid === null ? undefined : nodes.get(nid);
      if (!n) return next++;
      const kids = n.children ?? (n.left || n.right ? [n.left ?? null, n.right ?? null] : []);
      const x = kids.length ? (() => {
        const xs = kids.map((k) => place(k, d + 1));
        return (xs[0]! + xs.at(-1)!) / 2;
      })() : next++;
      pos.set(n.id, { x, y: d });
      return x;
    };
    if (snap.root !== null && nodes.has(snap.root)) place(snap.root, 0);
    if (!pos.size) return null;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    const w = Math.max(next, 1) * SLOT;
    const h = (depth + 1) * LEVEL;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.style.setProperty("--w", String(w));
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `${id}: ${pos.size} node${pos.size === 1 ? "" : "s"}`);
    const at = (p: { x: number; y: number }) => ({ cx: p.x * SLOT + SLOT / 2, cy: p.y * LEVEL + 24 });
    for (const n of snap.nodes) {
      const from = pos.get(n.id);
      if (!from) continue;
      for (const k of n.children ?? [n.left ?? null, n.right ?? null]) {
        const to = k === null ? undefined : pos.get(k);
        if (!to) continue;
        const a = at(from);
        const c = at(to);
        const line = document.createElementNS(NS, "line");
        line.setAttribute("x1", String(a.cx));
        line.setAttribute("y1", String(a.cy + 15));
        line.setAttribute("x2", String(c.cx));
        line.setAttribute("y2", String(c.cy - 15));
        svg.append(line);
      }
    }
    for (const n of snap.nodes) {
      const p = pos.get(n.id);
      if (!p) continue;
      const { cx, cy } = at(p);
      const g = document.createElementNS(NS, "g");
      g.setAttribute("class", ["ts-node", n.mark ? `m-${n.mark}` : "", n.end ? "end" : ""].filter(Boolean).join(" "));
      g.setAttribute("data-x", String(p.x));
      if (n.end) {
        // A second outline marks the last letter of a word.
        const ring = document.createElementNS(NS, "rect");
        ring.setAttribute("class", "ring");
        ring.setAttribute("x", String(cx - W / 2 - 3));
        ring.setAttribute("y", String(cy - 18));
        ring.setAttribute("width", String(W + 6));
        ring.setAttribute("height", "36");
        ring.setAttribute("rx", "11");
        g.append(ring);
      }
      const rect = document.createElementNS(NS, "rect");
      rect.setAttribute("x", String(cx - W / 2));
      rect.setAttribute("y", String(cy - 15));
      rect.setAttribute("width", String(W));
      rect.setAttribute("height", "30");
      rect.setAttribute("rx", "8");
      const label = document.createElementNS(NS, "text");
      label.setAttribute("x", String(cx));
      label.setAttribute("y", String(cy + 5));
      label.textContent = n.label;
      g.append(rect, label);
      if (n.sub) {
        const sub = document.createElementNS(NS, "text");
        sub.setAttribute("class", "ts-sub");
        sub.setAttribute("x", String(cx));
        sub.setAttribute("y", String(cy + 32));
        sub.textContent = n.sub;
        g.append(sub);
      }
      svg.append(g);
    }
    return svg;
  }

  /** The newest stack items shown; the rest are counted. */
  const STACK_SHOWN = 8;

  function drawStack(id: string, snap: Extract<Snapshot, { kind: "stack" }>) {
    const b = box(id, "stack", "ts-stack");
    b.replaceChildren();
    el("span", "ts-name", b).textContent = `${id} · top`;
    const ol = el("ol", "", b);
    if (!snap.items.length) el("li", "ts-empty", ol).textContent = "empty";
    const from = Math.max(0, snap.items.length - STACK_SHOWN);
    for (let i = snap.items.length - 1; i >= from; i--) el("li", snap.marks[i] ? `m-${snap.marks[i]}` : "", ol).textContent = text(snap.items[i]!);
    if (from > 0) el("li", "more", ol).textContent = `${from} more below`;
  }

  function drawQueue(id: string, snap: Extract<Snapshot, { kind: "queue" }>) {
    const b = box(id, "queue", "ts-queue");
    b.replaceChildren();
    el("span", "ts-name", b).textContent = id;
    const row = el("div", "ts-qrow", b);
    el("span", "ts-qend", row).textContent = "front";
    const ol = el("ol", "", row);
    if (!snap.items.length) el("li", "ts-empty", ol).textContent = "empty";
    // A queue that keeps growing (a search with no visited set) shows its front 12 and a count of the rest.
    snap.items.slice(0, 12).forEach((v, i) => {
      const li = el("li", snap.marks[i] ? `m-${snap.marks[i]}` : "", ol);
      el("b", "", li).textContent = text(v);
    });
    if (snap.items.length > 12) el("li", "ts-more", ol).textContent = `+${snap.items.length - 12} more`;
    el("span", "ts-qend", row).textContent = "back";
  }

  /** Graph layout, in SVG units: placed nodes sit on a grid of columns and rows; others go round a circle. */
  const G = { col: 96, row: 72, pad: 30, r: 18 };
  const gArrow = `ts-garrow-${Math.random().toString(36).slice(2, 8)}`;

  function drawGraph(id: string, snap: Extract<Snapshot, { kind: "graph" }>) {
    const b = box(id, "graph", "ts-graph");
    b.replaceChildren();
    el("span", "ts-name", b).textContent = id;
    if (!snap.nodes.length) {
      el("span", "ts-empty", b).textContent = "empty";
      return;
    }
    const NS = "http://www.w3.org/2000/svg";
    const make = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element, textContent?: string) => {
      const e = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      if (textContent !== undefined) e.textContent = textContent;
      parent.append(e);
      return e;
    };
    const placed = snap.nodes.every((n) => n.x !== undefined && n.y !== undefined);
    const pos = new Map<string, { x: number; y: number }>();
    let w: number;
    let h: number;
    if (placed) {
      const maxX = Math.max(...snap.nodes.map((n) => n.x!));
      const maxY = Math.max(...snap.nodes.map((n) => n.y!));
      for (const n of snap.nodes) pos.set(n.id, { x: G.pad + n.x! * G.col, y: G.pad + n.y! * G.row });
      w = G.pad * 2 + maxX * G.col;
      h = G.pad * 2 + maxY * G.row + 16;
    } else {
      const radius = Math.max(70, snap.nodes.length * 16);
      w = h = radius * 2 + G.pad * 2;
      snap.nodes.forEach((n, i) => {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / snap.nodes.length;
        pos.set(n.id, { x: w / 2 + radius * Math.cos(a), y: h / 2 + radius * Math.sin(a) });
      });
    }
    const svg = make("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": `${id}: ${snap.nodes.length} nodes, ${snap.edges.length} edges` }, b);
    svg.style.setProperty("--w", String(w));
    const marker = make("marker", { id: gArrow, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, make("defs", {}, svg));
    make("path", { d: "M0,0 L10,5 L0,10 z" }, marker);
    for (const e of snap.edges) {
      const p = pos.get(e.a);
      const q = pos.get(e.b);
      if (!p || !q) continue;
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const ux = (q.x - p.x) / len;
      const uy = (q.y - p.y) / len;
      const end = G.r + (snap.directed ? 3 : 0);
      make(
        "line",
        {
          class: e.mark ? `ts-edge m-${e.mark}` : "ts-edge",
          x1: p.x + ux * G.r,
          y1: p.y + uy * G.r,
          x2: q.x - ux * end,
          y2: q.y - uy * end,
          ...(snap.directed ? { "marker-end": `url(#${gArrow})` } : {}),
        },
        svg,
      );
      if (e.w !== undefined) make("text", { class: "ts-w", x: (p.x + q.x) / 2 - uy * 11, y: (p.y + q.y) / 2 + ux * 11 + 4 }, svg, e.w < 0 ? `−${-e.w}` : String(e.w));
    }
    for (const n of snap.nodes) {
      const c = pos.get(n.id)!;
      const g = make("g", { class: n.mark ? `ts-gnode m-${n.mark}` : "ts-gnode" }, svg);
      make("circle", { cx: c.x, cy: c.y, r: G.r }, g);
      // Four letters or more would fill the circle at the normal size, so they're set smaller.
      make("text", { x: c.x, y: c.y + 5, ...(n.label.length >= 4 ? { class: "ts-long" } : {}) }, g, n.label);
      if (n.sub) {
        // A badge on the upper-right corner, clear of edges arriving from below or the side.
        const badge = make("g", { class: "ts-badge" }, g);
        const bw = Math.max(18, n.sub.length * 7 + 8);
        make("rect", { x: c.x + G.r * 0.55, y: c.y - G.r - 6, width: bw, height: 16, rx: 8 }, badge);
        make("text", { x: c.x + G.r * 0.55 + bw / 2, y: c.y - G.r + 6 }, badge, n.sub);
      }
    }
  }

  /** List layout, in SVG units. */
  const STEP = 92;
  const BOX = { w: 52, h: 36, top: 30 };
  const arrowId = `ts-arrow-${Math.random().toString(36).slice(2, 8)}`;

  function drawList(id: string, snap: Extract<Snapshot, { kind: "list" }>) {
    const b = box(id, "list", "ts-list");
    b.replaceChildren();
    el("span", "ts-name", b).textContent = id;
    if (!snap.nodes.length) {
      el("span", "ts-empty", b).textContent = "empty";
      return;
    }
    const NS = "http://www.w3.org/2000/svg";
    const make = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element, textContent?: string) => {
      const e = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      if (textContent !== undefined) e.textContent = textContent;
      parent.append(e);
      return e;
    };
    const index = new Map(snap.nodes.map((n, i) => [n.id, i]));
    const left = (i: number) => 16 + i * STEP;
    const mid = BOX.top + BOX.h / 2;
    const tagsAt = new Map<string, string[]>();
    for (const t of snap.tags) tagsAt.set(t.at, [...(tagsAt.get(t.at) ?? []), t.name]);
    const rows = Math.max(0, ...[...tagsAt.values()].map((t) => t.length));
    const bot = BOX.top + BOX.h;
    const dipOf = (i: number, j: number) => bot + 18 + Math.min(i - j, 4) * 4;
    // Tags go below the deepest back-link arc, so the arc never runs through a label.
    let deepest = bot;
    snap.nodes.forEach((n, i) => {
      const j = n.next === null ? undefined : index.get(n.next);
      if (j !== undefined && j <= i) deepest = Math.max(deepest, dipOf(i, j) - 6);
    });
    const tagTop = deepest + 16;
    const w = 16 + snap.nodes.length * STEP;
    const h = tagTop + 8 + rows * 16;
    const svg = make("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": `${id}: ${snap.nodes.length} node${snap.nodes.length === 1 ? "" : "s"}` }, b);
    svg.style.setProperty("--w", String(w));
    const marker = make("marker", { id: arrowId, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, make("defs", {}, svg));
    make("path", { d: "M0,0 L10,5 L0,10 z" }, marker);
    snap.nodes.forEach((n, i) => {
      const x = left(i);
      if (n.next === null) {
        make("text", { class: "nil", x: x + BOX.w + 14, y: mid + 5 }, svg, "∅");
        return;
      }
      const j = index.get(n.next);
      if (j === undefined) return;
      let d: string;
      let cls = "ts-link";
      if (j === i + 1) d = `M${x + BOX.w},${mid} L${left(j) - 2},${mid}`;
      else if (j > i) d = `M${x + BOX.w / 2},${BOX.top} C${x + BOX.w / 2},${BOX.top - 26} ${left(j) + BOX.w / 2},${BOX.top - 26} ${left(j) + BOX.w / 2},${BOX.top - 2}`;
      else {
        // Back to the same or an earlier node: an arc under the boxes.
        cls = "ts-link back";
        const dip = dipOf(i, j);
        d = `M${x + BOX.w / 2 + 6},${bot} C${x + BOX.w / 2 + 6},${dip} ${left(j) + BOX.w / 2 - 6},${dip} ${left(j) + BOX.w / 2 - 6},${bot + 2}`;
      }
      make("path", { class: cls, d, "marker-end": `url(#${arrowId})` }, svg);
    });
    snap.nodes.forEach((n, i) => {
      const g = make("g", { class: n.mark ? `ts-lnode m-${n.mark}` : "ts-lnode" }, svg);
      make("rect", { x: left(i), y: BOX.top, width: BOX.w, height: BOX.h, rx: 8 }, g);
      make("text", { class: "v", x: left(i) + BOX.w / 2, y: mid + 5 }, g, n.value === null ? "—" : String(n.value));
    });
    const hi = snap.head === null ? undefined : index.get(snap.head);
    if (hi !== undefined) make("text", { class: "ts-tag head", x: left(hi) + BOX.w / 2, y: BOX.top - 8 }, svg, "head");
    for (const [at, names] of tagsAt) {
      const i = index.get(at);
      if (i === undefined) continue;
      names.forEach((name, r) => make("text", { class: `ts-tag t${snap.tags.findIndex((t) => t.name === name) % 4}`, x: left(i) + BOX.w / 2, y: tagTop + r * 16 }, svg, name));
    }
  }

  /** Rows per column: longer maps wrap into side-by-side tables so the stage stays short. */
  const MAP_ROWS = 8;

  function drawMap(id: string, snap: Extract<Snapshot, { kind: "map" }>) {
    let box = maps.get(id);
    if (!box) {
      box = el("div", "ts-map", main);
      box.dataset.id = id;
      el("span", "ts-name", box).textContent = id;
      el("div", "ts-cols", box);
      maps.set(id, box);
    }
    const cols = box.querySelector<HTMLElement>(".ts-cols")!;
    cols.replaceChildren();
    if (!snap.entries.length) {
      el("span", "ts-empty", cols).textContent = "empty";
      return;
    }
    for (let start = 0; start < snap.entries.length; start += MAP_ROWS) {
      const body = el("tbody", "", el("table", "", cols));
      snap.entries.slice(start, start + MAP_ROWS).forEach(([k, v], i) => {
        const mark = snap.marks[start + i];
        const tr = el("tr", mark ? `m-${mark}` : "", body);
        el("td", "", tr).textContent = k;
        el("td", "", tr).textContent = text(v);
      });
    }
  }

  function drawArray(id: string, snap: Extract<Snapshot, { kind: "array" }>, frame: Frame) {
    let a = arrays.get(id);
    if (!a) {
      const box = el("div", "ts-array", main);
      box.dataset.id = id;
      el("span", "ts-name", box).textContent = id;
      a = { box, row: el("ol", "ts-row", box), ptrs: el("div", "ts-ptrs", box) };
      a.ptrs.setAttribute("aria-hidden", "true");
      arrays.set(id, a);
    }
    a.box.style.setProperty("--n", String(Math.max(snap.values.length, 1)));
    const cells = a.row.children;
    while (cells.length > snap.values.length) a.row.lastElementChild!.remove();
    if (!snap.values.length) {
      if (!a.row.querySelector(".ts-empty")) el("li", "ts-empty", a.row).textContent = "empty";
    } else a.row.querySelector(".ts-empty")?.remove();
    snap.values.forEach((v, i) => {
      let c = a.row.children[i] as HTMLElement | undefined;
      if (!c) {
        c = el("li", "ts-cell", a.row);
        c.dataset.i = String(i);
        el("i", "", c).textContent = String(i);
        el("b", "", c);
      }
      c.className = snap.marks[i] ? `ts-cell m-${snap.marks[i]}` : "ts-cell";
      c.querySelector("b")!.textContent = text(v);
    });
    const mine = frame.pointers.filter((p) => p.on === id);
    const keep = new Set(mine.map((p) => p.name));
    for (const p of [...a.ptrs.children] as HTMLElement[]) if (!keep.has(p.dataset.name!)) p.remove();
    const rows = new Map<number, number>();
    for (const p of mine) {
      let e = a.ptrs.querySelector<HTMLElement>(`.ts-ptr[data-name='${p.name}']`);
      if (!e) {
        e = el("span", "ts-ptr", a.ptrs);
        e.dataset.name = p.name;
        e.textContent = p.name;
      }
      const row = rows.get(p.at) ?? 0;
      rows.set(p.at, row + 1);
      e.style.setProperty("--at", String(p.at));
      e.style.setProperty("--row", String(row));
    }
  }

  return {
    render(frame, opts = {}) {
      const ids = new Set(Object.keys(frame.structs));
      for (const [id, a] of arrays)
        if (!ids.has(id)) {
          a.box.remove();
          arrays.delete(id);
        }
      for (const [id, g] of grids)
        if (!ids.has(id)) {
          g.remove();
          grids.delete(id);
        }
      for (const [id, m] of maps)
        if (!ids.has(id)) {
          m.remove();
          maps.delete(id);
        }
      for (const [id, b] of boxes)
        if (!ids.has(id)) {
          b.box.remove();
          boxes.delete(id);
        }
      for (const [id, snap] of Object.entries(frame.structs)) {
        if (snap.kind === "array") drawArray(id, snap, frame);
        else if (snap.kind === "grid") drawGrid(id, snap);
        else if (snap.kind === "map") drawMap(id, snap);
        else if (snap.kind === "calls") drawCalls(id, snap);
        else if (snap.kind === "list") drawList(id, snap);
        else if (snap.kind === "stack") drawStack(id, snap);
        else if (snap.kind === "queue") drawQueue(id, snap);
        else if (snap.kind === "heap") drawHeap(id, snap);
        else if (snap.kind === "graph") drawGraph(id, snap);
        else if (snap.kind === "forest") drawForest(id, snap);
        else if (snap.kind === "table") drawTable(id, snap);
        else if (snap.kind === "intervals") drawIntervals(id, snap);
        else drawTree(id, snap);
      }
      // Keep the stage in the frame's order: a box kept from an earlier frame would otherwise stay where it was first drawn.
      const placed = new Map([...main.querySelectorAll<HTMLElement>(":scope > [data-id]")].map((e) => [e.dataset.id!, e]));
      for (const id of Object.keys(frame.structs)) {
        const e = placed.get(id);
        if (e) main.append(e);
      }

      side.replaceChildren();
      const vars = Object.entries(frame.vars);
      if (vars.length) {
        const dl = el("dl", "ts-vars", side);
        for (const [k, v] of vars) {
          el("dt", "", dl).textContent = k;
          el("dd", "", dl).textContent = text(v);
        }
      }
      if (opts.counter) el("p", "ts-steps", side).textContent = `${opts.counter}: ${frame.steps}`;
    },
    destroy() {
      root.replaceChildren();
      root.classList.remove("tx-struct");
      arrays.clear();
      grids.clear();
      maps.clear();
      boxes.clear();
    },
  };
}
