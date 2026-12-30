import type { TGrid, Tracer } from "@tintelix/dsa";

type In = { nums: number[]; n: number };

const paintBoard = (g: TGrid, n: number, cols: number[]) => {
  g.clearMarks();
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) g.put(r, c, cols[r] === c ? "Q" : null);
};
/** The changed check: same column, or the one diagonal where the earlier queen is to the right. */
const looksSafe = (cols: number[], r: number, c: number) => cols.every((qc, qr) => qr >= r || (qc !== c && qc - c !== r - qr));
const attacker = (cols: number[], r: number, c: number) => cols.findIndex((qc, qr) => qr < r && (qc === c || Math.abs(qc - c) === r - qr));

/** N queens whose safety check drops Math.abs: it catches one diagonal and misses the other. */
export function oneDiagonal(t: Tracer, { n }: In) {
  const g = t.grid("board", n, n);
  const cols: number[] = [];
  t.at("start", `Place ${n} queen${n === 1 ? "" : "s"}, one row at a time`);
  const go = (r: number): boolean => {
    if (r === n) return true;
    for (let c = 0; c < n; c++) {
      t.count();
      paintBoard(g, n, cols);
      if (!looksSafe(cols, r, c)) {
        g.mark(r, c, "bad");
        t.at("try", `Row ${r}, column ${c} is attacked`);
        continue;
      }
      const q = attacker(cols, r, c);
      if (q >= 0) {
        g.mark(q, cols[q]!, "bad");
        g.mark(r, c, "bad");
        t.at("bad", `Row ${r}, column ${c} looks safe: the check misses the queen at row ${q}, column ${cols[q]}, on the other diagonal`);
      }
      cols.push(c);
      paintBoard(g, n, cols);
      g.mark(r, c, "active");
      t.at("place", `Place a queen on row ${r}, column ${c}`);
      if (go(r + 1)) return true;
      cols.pop();
      paintBoard(g, n, cols);
      g.mark(r, c, "dim");
      t.at("undo", `Nothing works below: take the queen off row ${r}, column ${c}`);
    }
    paintBoard(g, n, cols);
    t.at("dead", `Row ${r} has nowhere left to try`);
    return false;
  };
  if (go(0)) {
    paintBoard(g, n, cols);
    for (let r = 0; r < n; r++) g.mark(r, cols[r]!, "found");
    t.at("solved", `It says all ${n} queens are placed: ${cols.join(" ")}, though some attack each other`);
    return t.result([...cols]);
  }
  t.at("none", `Every square was tried: it says ${n} queens can't fit`);
  t.result(null);
}
