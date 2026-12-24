/**
 * Bash arithmetic, for `$(( … ))` and `(( … ))`: integers, C's operators and precedence, variables by bare name
 * (an unset or empty one is 0), assignment and ++/--. Errors use bash's words: `1/0: division by 0 (error token is
 * "0")`, `1 +: syntax error: operand expected (error token is "+")`.
 */

export class ArithError extends Error {}

type Tok = { kind: "num"; value: number; at: number } | { kind: "name"; name: string; at: number } | { kind: "op"; op: string; at: number } | { kind: "end"; at: number };

const OPS = ["<<=", ">>=", "**", "++", "--", "<=", ">=", "==", "!=", "&&", "||", "<<", ">>", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "+", "-", "*", "/", "%", "<", ">", "!", "~", "&", "|", "^", "=", "(", ")", "?", ":", ","];

export interface ArithVars {
  get(name: string): string | undefined;
  set(name: string, value: string): void;
}

function tokenize(expr: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < expr.length) {
    const c = expr[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(0[xX][0-9a-fA-F]+|[0-9]+)/.exec(expr.slice(i));
    if (num) {
      const t = num[1]!;
      if (/^0[0-7]+$/.test(t)) out.push({ kind: "num", value: parseInt(t, 8), at: i });
      else if (/^0[0-9]+$/.test(t)) throw new ArithError(`${expr}: value too great for base (error token is "${t}")`);
      else out.push({ kind: "num", value: Number(t), at: i });
      i += t.length;
      continue;
    }
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(expr.slice(i));
    if (name) {
      out.push({ kind: "name", name: name[0], at: i });
      i += name[0].length;
      continue;
    }
    const op = OPS.find((o) => expr.startsWith(o, i));
    if (!op) throw new ArithError(`${expr}: syntax error: invalid arithmetic operator (error token is "${expr.slice(i)}")`);
    out.push({ kind: "op", op, at: i });
    i += op.length;
  }
  out.push({ kind: "end", at: expr.length });
  return out;
}

const BINARY: Record<string, number> = { ",": 1, "||": 4, "&&": 5, "|": 6, "^": 7, "&": 8, "==": 9, "!=": 9, "<": 10, ">": 10, "<=": 10, ">=": 10, "<<": 11, ">>": 11, "+": 12, "-": 12, "*": 13, "/": 13, "%": 13, "**": 14 };
const ASSIGN = new Set(["=", "+=", "-=", "*=", "/=", "%=", "<<=", ">>=", "&=", "|=", "^="]);
const trunc = (n: number) => (Number.isFinite(n) ? Math.trunc(n) : 0);

/** Works out `expr`, reading and setting variables through `vars`. */
export function evalArith(expr: string, vars: ArithVars, depth = 0): number {
  if (depth > 16) throw new ArithError(`${expr}: expression recursion level exceeded`);
  const toks = tokenize(expr);
  let k = 0;
  const peek = () => toks[k]!;
  const take = () => toks[k++]!;
  const rest = (t: Tok) => expr.slice(t.at).trim();
  const operandExpected = (t: Tok): never => {
    throw new ArithError(`${expr.trim()}: syntax error: operand expected (error token is "${t.kind === "end" ? expr.trim().slice(-1) : rest(t)}")`);
  };
  const valueOf = (name: string): number => {
    const v = vars.get(name);
    if (v === undefined || v.trim() === "") return 0;
    if (/^\s*-?\d+\s*$/.test(v)) return Number(v);
    return evalArith(v, vars, depth + 1);
  };

  // Each returns [value, the variable it names (for assignment), or null].
  const primary = (): [number, string | null] => {
    const t = take();
    if (t.kind === "num") return [t.value, null];
    if (t.kind === "name") {
      const n = peek();
      if (n.kind === "op" && (n.op === "++" || n.op === "--")) {
        take();
        const old = valueOf(t.name);
        vars.set(t.name, String(n.op === "++" ? old + 1 : old - 1));
        return [old, null];
      }
      return [valueOf(t.name), t.name];
    }
    if (t.kind === "op" && t.op === "(") {
      const v = comma();
      const close = take();
      if (close.kind !== "op" || close.op !== ")") throw new ArithError(`${expr.trim()}: syntax error: missing \`)'`);
      return [v, null];
    }
    if (t.kind === "op" && (t.op === "++" || t.op === "--")) {
      const n = take();
      if (n.kind !== "name") operandExpected(n);
      const name = (n as { name: string }).name;
      const v = valueOf(name) + (t.op === "++" ? 1 : -1);
      vars.set(name, String(v));
      return [v, null];
    }
    if (t.kind === "op" && ["-", "+", "!", "~"].includes(t.op)) {
      const [v] = unary();
      return [t.op === "-" ? -v : t.op === "+" ? v : t.op === "!" ? (v ? 0 : 1) : ~v, null];
    }
    return operandExpected(t);
  };
  const unary = primary;

  const binary = (min: number): number => {
    let [left] = unary();
    for (;;) {
      const t = peek();
      if (t.kind !== "op" || !(t.op in BINARY) || BINARY[t.op]! < min || t.op === ",") break;
      const prec = BINARY[t.op]!;
      take();
      if (t.op === "&&" && !left) {
        binary(prec + 1);
        left = 0;
        continue;
      }
      if (t.op === "||" && left) {
        binary(prec + 1);
        left = 1;
        continue;
      }
      const at = peek();
      const right = t.op === "**" ? binary(prec) : binary(prec + 1);
      left = apply(t.op, left, right, at);
    }
    return left;
  };

  const apply = (op: string, a: number, b: number, at: Tok): number => {
    switch (op) {
      case "+":
        return a + b;
      case "-":
        return a - b;
      case "*":
        return a * b;
      case "/":
      case "%":
        if (b === 0) throw new ArithError(`${expr.trim()}: division by 0 (error token is "${rest(at)}")`);
        return op === "/" ? trunc(a / b) : a % b;
      case "**":
        if (b < 0) throw new ArithError(`${expr.trim()}: exponent less than 0 (error token is "${rest(at)}")`);
        return a ** b;
      case "<<":
        return a << b;
      case ">>":
        return a >> b;
      case "<":
        return a < b ? 1 : 0;
      case ">":
        return a > b ? 1 : 0;
      case "<=":
        return a <= b ? 1 : 0;
      case ">=":
        return a >= b ? 1 : 0;
      case "==":
        return a === b ? 1 : 0;
      case "!=":
        return a !== b ? 1 : 0;
      case "&":
        return a & b;
      case "|":
        return a | b;
      case "^":
        return a ^ b;
      case "&&":
        return a && b ? 1 : 0;
      case "||":
        return a || b ? 1 : 0;
    }
    return 0;
  };

  const ternary = (): number => {
    const start = k;
    const first = peek();
    if (first.kind === "name") {
      const n = toks[k + 1]!;
      if (n.kind === "op" && ASSIGN.has(n.op)) {
        k += 2;
        const v = ternary();
        const old = valueOf(first.name);
        const next = n.op === "=" ? v : apply(n.op.slice(0, -1), old, v, n);
        vars.set(first.name, String(next));
        return next;
      }
    }
    k = start;
    const cond = binary(2);
    const q = peek();
    if (q.kind === "op" && q.op === "?") {
      take();
      const a = ternary();
      const colon = take();
      if (colon.kind !== "op" || colon.op !== ":") operandExpected(colon);
      const b = ternary();
      return cond ? a : b;
    }
    return cond;
  };

  const comma = (): number => {
    let v = ternary();
    while (peek().kind === "op" && (peek() as { op: string }).op === ",") {
      take();
      v = ternary();
    }
    return v;
  };

  if (peek().kind === "end") return 0;
  const v = comma();
  const end = peek();
  if (end.kind !== "end") throw new ArithError(`${expr.trim()}: syntax error in expression (error token is "${rest(end)}")`);
  return trunc(v);
}
