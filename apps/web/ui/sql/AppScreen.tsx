import type { AppView } from "@tintelix/schema";
import { Cell } from "./ResultTable";

const SHOWN = 12;

/** A price in rupees, grouped the Indian way: 249900 → ₹2,49,900. */
const rupees = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : String(v);
};

/** The screen a shop app would build from a step's real result: product cards or a list (LLD §13). */
export function AppScreen({ view, result }: { view: AppView; result: { columns: string[]; rows: unknown[][] } }) {
  const col = (name?: string) => (name ? result.columns.indexOf(name) : -1);
  const [t, m, a, b] = [col(view.fields.title), col(view.fields.meta), col(view.fields.amount), col(view.fields.badge)];
  const items = result.rows.slice(0, SHOWN);
  const more = result.rows.length - items.length;
  const parts = (row: unknown[]) => (
    <>
      <span className="app-title">{t >= 0 ? <Cell value={row[t]} /> : null}</span>
      {m >= 0 && (
        <span className="app-meta">
          <Cell value={row[m]} />
        </span>
      )}
      {a >= 0 && <span className="app-amount">{row[a] === null ? <Cell value={null} /> : rupees(row[a])}</span>}
      {b >= 0 && row[b] !== null && (
        <span className="app-badge">
          <Cell value={row[b]} />
        </span>
      )}
    </>
  );
  return (
    <div className={`app-screen app-kind-${view.kind}`}>
      <div className="app-bar">
        <span className="app-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="app-url">{view.url}</span>
      </div>
      <div className="app-body">
        <h4>{view.title}</h4>
        {items.length === 0 ? (
          <p className="app-empty">Nothing to show.</p>
        ) : view.kind === "cards" ? (
          <ul className="app-cards">
            {items.map((row, i) => (
              <li key={i} className="app-card">
                {parts(row)}
              </li>
            ))}
          </ul>
        ) : (
          <ul className="app-list">
            {items.map((row, i) => (
              <li key={i}>{parts(row)}</li>
            ))}
          </ul>
        )}
        {more > 0 && <p className="app-more">and {more} more</p>}
      </div>
    </div>
  );
}
