import type { TCalls, Tracer, TTree } from "@tintelix/dsa";

type In = { n: number };

function enter(t: Tracer, calls: TCalls, tree: TTree, ids: { n: number }, k: number, parent: string | undefined) {
  t.count();
  const id = `c${++ids.n}`;
  calls.push("fib", String(k));
  tree.node(id, `f(${k})`, parent);
  tree.mark(id, "active");
  if (parent) tree.mark(parent, "compare");
  return id;
}
function leave(calls: TCalls, tree: TTree, id: string, v: number, mark: "done" | "found" | "bad" = "done") {
  calls.ret(v);
  tree.sub(id, `= ${v}`);
  tree.mark(id, mark);
}

/** Memoised Fibonacci whose base case returns 1: fib(0) comes back as 1, and every answer above it is too big. */
export function baseOne(t: Tracer, { n }: In) {
  const tree = t.tree("calls");
  const calls = t.calls("stack");
  const memo = t.map("memo");
  const ids = { n: 0 };
  t.at("start", `fib(${n}), with an empty memo`);
  const go = (k: number, parent?: string): number => {
    const id = enter(t, calls, tree, ids, k, parent);
    t.at("call", `fib(${k}) starts: is it in the memo?`);
    const key = String(k);
    if (memo.has(key)) {
      const v = memo.get(key) as number;
      leave(calls, tree, id, v, "found");
      memo.clearMarks();
      memo.mark(key, "found");
      t.at("memo", `fib(${k}) is in the memo: ${v}, no more calls`);
      memo.clearMarks();
      calls.pop();
      return v;
    }
    if (k <= 1) {
      leave(calls, tree, id, 1, k === 1 ? "done" : "bad");
      // fib(1) is 1 anyway; fib(0) is where the base case goes wrong.
      if (k === 1) t.at("base", "fib(1) is a base case: 1");
      else t.at("bad", "fib(0) is a base case, and it returns 1: but fib(0) is 0");
      calls.pop();
      return 1;
    }
    const v = go(k - 1, id) + go(k - 2, id);
    memo.put(key, v);
    leave(calls, tree, id, v);
    memo.clearMarks();
    memo.mark(key, "active");
    t.at("ret", `fib(${k}) = ${v}: stored in the memo`);
    memo.clearMarks();
    calls.pop();
    return v;
  };
  const v = go(n);
  t.at("done", `It says fib(${n}) = ${v}`);
  t.result(v);
}
