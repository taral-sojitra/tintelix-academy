import type { AppView } from "@tintelix/schema";
import { Cell } from "./ResultTable";

const SHOWN = 12;

/** An amount grouped the Indian way, in rupees by default: 249900 → ₹2,49,900, or 1500 → 1,500 for a count. */
const amount = (v: unknown, unit: AppView["unit"]) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  const grouped = n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return unit === "number" ? grouped : `₹${grouped}`;
};

/** A bar's width: its share of the widest positive amount shown, so bars stay between 0 and 100%. */
const share = (v: unknown, widest: number) => {
  const n = Number(v);
  return widest > 0 && Number.isFinite(n) && n > 0 ? `${Math.round((n / widest) * 100)}%` : "0%";
};

/** The screen a shop app would build from a step's real result: product cards, a list, a report or a form (LLD §13). */
export function AppScreen({ view, result }: { view: AppView; result: { columns: string[]; rows: unknown[][] } }) {
  const col = (name?: string) => (name ? result.columns.indexOf(name) : -1);
  const [t, m, a, b] = [col(view.fields.title), col(view.fields.meta), col(view.fields.amount), col(view.fields.badge)];
  // A form shows one record: the first row, field by field.
  const items = result.rows.slice(0, view.kind === "form" ? 1 : SHOWN);
  const more = result.rows.length - items.length;
  const widest = a < 0 ? 0 : Math.max(0, ...items.map((row) => Number(row[a])).filter((n) => Number.isFinite(n)));
  const parts = (row: unknown[]) => (
    <>
      <span className="app-title">{t >= 0 ? <Cell value={row[t]} /> : null}</span>
      {m >= 0 && (
        <span className="app-meta">
          <Cell value={row[m]} />
        </span>
      )}
      {a >= 0 && <span className="app-amount">{row[a] === null ? <Cell value={null} /> : amount(row[a], view.unit)}</span>}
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
        ) : view.kind === "form" ? (
          <div className="app-form">
            {result.columns.map((name, k) => (
              <div key={name} className="app-field">
                <span className="app-field-label">{name}</span>
                <span className="app-field-value">{items[0]![k] === null ? <Cell value={null} /> : k === a ? amount(items[0]![k], view.unit) : <Cell value={items[0]![k]} />}</span>
              </div>
            ))}
          </div>
        ) : view.kind === "report" ? (
          <ul className="app-report">
            {items.map((row, i) => (
              <li key={i}>
                {parts(row)}
                {a >= 0 && row[a] !== null && (
                  <span className="app-bar-track" aria-hidden="true">
                    <span className="app-bar-fill" style={{ width: share(row[a], widest) }} />
                  </span>
                )}
              </li>
            ))}
          </ul>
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
