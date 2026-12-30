import type { Tracer } from "@tintelix/dsa";

type In = { s: string; temps: number[]; pings: number[] };
const OPEN: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

/** Bracket matching that returns true at the end without looking at the stack: brackets left open pass. */
export function ignoresLeftovers(t: Tracer, { s }: In) {
  const a = t.array("s", [...s]);
  const stack = t.stack("stack");
  const i = t.pointer("i", a, 0);
  t.at("start", s ? "Read the brackets left to right" : "No brackets: nothing to match");
  for (; i.at < s.length; i.move(1)) {
    t.count();
    const ch = s[i.at]!;
    a.clearMarks();
    a.mark(i.at, "active");
    if (!(ch in OPEN)) {
      stack.push(ch);
      t.at("push", `${ch} opens: push it`);
      continue;
    }
    if (stack.size === 0 || stack.peek() !== OPEN[ch]) {
      a.mark(i.at, "bad");
      if (stack.size) stack.mark(stack.size - 1, "bad");
      t.at("mismatch", stack.size ? `${ch} can't close ${stack.peek()}: no match` : `${ch} has nothing to close: no match`);
      return t.result(false);
    }
    stack.pop();
    a.mark(i.at, "done");
    t.at("pop", `${ch} closes the ${OPEN[ch]} on top: pop it`);
  }
  a.clearMarks();
  for (let k = 0; k < stack.size; k++) stack.mark(k, "bad");
  t.at("bad", stack.size ? `It says yes without looking at the stack: ${stack.size} bracket${stack.size === 1 ? " is" : "s are"} never closed` : "It says yes without looking at the stack, which happens to be empty");
  t.result(true);
}
