import type { TreeRow } from "@tintelix/shell";
import { Fragment } from "react";

const KIND = { dir: "folder", file: "file", link: "link" } as const;

/**
 * The file view: the tree from / to where the shell is, each row with its ls -l columns. It reads the same file
 * system as ls, so it always agrees with ls -l (the HLD's "live file view").
 */
export function FileView({ rows }: { rows: TreeRow[] }) {
  // Where an open folder holds more than it shows, a "… more" line follows its last row.
  const after = new Map<number, TreeRow[]>();
  rows.forEach((r) => {
    if (!r.more) return;
    let last = rows.indexOf(r);
    while (rows[last + 1] && rows[last + 1]!.depth > r.depth) last++;
    after.set(last, [...(after.get(last) ?? []), r]);
  });
  return (
    <table className="fv">
      <caption className="sr-only">Files: the tree from / to the folder you are in, with each entry&apos;s mode, owner, group, size and date</caption>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Mode</th>
          <th scope="col">Owner</th>
          <th scope="col">Group</th>
          <th scope="col">Size</th>
          <th scope="col">Date</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <Fragment key={r.path}>
            <tr className={`fv-${r.kind}${r.here ? " fv-here" : ""}${r.change ? ` fv-${r.change}` : ""}`}>
              <th scope="row" style={{ paddingLeft: `${8 + r.depth * 14}px` }}>
                <span className="fv-icon" aria-hidden="true">
                  {r.kind === "dir" ? (r.open ? "▾" : "▸") : r.kind === "link" ? "↪" : "·"}
                </span>
                <span className="fv-name" title={`${KIND[r.kind]} ${r.path}`}>
                  {r.name}
                  {r.kind === "dir" && r.name !== "/" ? "/" : ""}
                </span>
                {r.target && <span className="fv-target"> → {r.target}</span>}
                {r.here && <span className="fv-tag t-here">you are here</span>}
                {r.change && <span className={`fv-tag t-${r.change}`}>{r.change}</span>}
                {r.locked && <span className="fv-tag t-locked">can&apos;t list</span>}
              </th>
              <td>{r.mode}</td>
              <td>{r.owner}</td>
              <td>{r.group}</td>
              <td className="fv-num">{r.size}</td>
              <td>{r.date}</td>
            </tr>
            {after.get(i)?.map((d) => (
              <tr key={`${d.path}-more`} className="fv-more">
                <td colSpan={6} style={{ paddingLeft: `${8 + (d.depth + 1) * 14}px` }}>
                  … and {d.more} more in {d.name}
                </td>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
