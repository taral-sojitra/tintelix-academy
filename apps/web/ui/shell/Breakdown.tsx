import type { Part } from "@tintelix/shell";

/** A command split into its parts, each labelled by the parser that runs it (the HLD's "command breakdown"). */
export function Breakdown({ parts }: { parts: Part[] }) {
  if (!parts.length) return <p className="sql-more">Run a command to see its parts.</p>;
  return (
    <ol className="bd">
      {parts.map((p, i) => (
        <li key={i} className={`bd-part r-${p.role}`}>
          <span className="bd-label">{p.label}</span>
          <code>{p.text}</code>
          {p.note && <span className="bd-note">{p.note}</span>}
        </li>
      ))}
    </ol>
  );
}
