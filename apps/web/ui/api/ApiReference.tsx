import { Fragment } from "react";
import { endpoints, SHOP_PROTO, type ShopOptions } from "@tintelix/api";

/** A path with a break chance after each slash and dot: a narrow table wraps it between its parts, never mid-word. */
function Path({ path }: { path: string }) {
  const parts = path.split(/(?<=[/.])/);
  return parts.map((p, i) => (
    <Fragment key={i}>
      {p}
      {i < parts.length - 1 && <wbr />}
    </Fragment>
  ));
}

/** The shop API's endpoint list, as its docs would show it: the lesson's shop's, when it has more than the plain one. */
export function ApiReference({ caption = "The Tintelix Shop API", options }: { caption?: string; options?: ShopOptions }) {
  return (
    <div className="api-ref">
      <table className="sql-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Request</th>
            <th scope="col">What it does</th>
          </tr>
        </thead>
        <tbody>
          {endpoints(options).map((e) => (
            <tr key={`${e.method} ${e.path}`}>
              <td>
                <span className="api-method">{e.method}</span> <Path path={e.path} />
              </td>
              <td className="api-does">
                {e.does[0]!.toUpperCase() + e.does.slice(1)}.{e.note ? ` ${e.note}` : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {options?.rpc && (
        <details className="api-proto">
          <summary>The shop&apos;s .proto</summary>
          <pre className="api-msg">
            <code>{SHOP_PROTO}</code>
          </pre>
        </details>
      )}
    </div>
  );
}
