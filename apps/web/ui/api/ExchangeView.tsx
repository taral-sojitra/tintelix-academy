import { builtByBrowser, formatRequest, type Exchange, type HttpResponse } from "@tintelix/api";

/** A body as it reads best: JSON pretty-printed with two spaces, anything else as sent. */
export function prettyBody(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

/** The status family, for colour: 2 went well, 3 look elsewhere, 4 the request was wrong, 5 the server failed. */
export const family = (status: number) => Math.min(5, Math.max(1, Math.floor(status / 100)));

export function Reply({ response }: { response: HttpResponse }) {
  return (
    <div className="api-reply">
      <p className={`api-status st-${family(response.status)}`}>
        {response.status} {response.statusText}
      </p>
      <dl className="api-headers">
        {response.headers.map(([k, v], i) => (
          <div key={i}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {response.body ? (
        <pre className="api-body" role="region" aria-label="Reply body" tabIndex={0}>
          <code>{prettyBody(response.body)}</code>
        </pre>
      ) : (
        <p className="api-empty">No body.</p>
      )}
    </div>
  );
}

/** One side of an exchange: the request as the browser sent it, or the shop's reply. */
export function ExchangeView({ exchange, part, host }: { exchange: Exchange; part: "request" | "response"; host?: string }) {
  if (part === "response") return <Reply response={exchange.response} />;
  return (
    <div className="api-request">
      <pre className="api-msg">
        <code>{formatRequest(exchange.request, host || undefined)}</code>
      </pre>
      {builtByBrowser(exchange.request) && (
        <p className="api-note">
          Browsers write Origin and the Access-Control-Request headers themselves, so this request was answered inside the page, as the shop would see it from another site. It isn&apos;t in your
          Network tab.
        </p>
      )}
    </div>
  );
}

/** A wait as people say it: 10 s, 2 min, 25 h. */
const waitText = (s: number) => (s % 3600 === 0 ? `${s / 3600} h` : s % 60 === 0 ? `${s / 60} min` : `${s} s`);

/** Every exchange of a run, one side of each; all but the last folded away. */
export function ExchangeList({ exchanges, part, host }: { exchanges: Exchange[]; part: "request" | "response"; host?: string }) {
  if (exchanges.length === 1) return <ExchangeView exchange={exchanges[0]!} part={part} host={host} />;
  return (
    <ol className="api-exchanges">
      {exchanges.map((x, i) => {
        const waited = x.request.wait ? `, after a ${waitText(x.request.wait)} wait` : "";
        const label = `${part === "request" ? "Request" : "Reply"} ${i + 1}: ${part === "request" ? `${x.request.method} ${x.request.target}${waited}` : `${x.response.status} ${x.response.statusText}`}`;
        return (
          <li key={i}>
            {i < exchanges.length - 1 ? (
              <details>
                <summary>{label}</summary>
                <ExchangeView exchange={x} part={part} host={host} />
              </details>
            ) : (
              <>
                <span className="api-exchange-label">{label}</span>
                <ExchangeView exchange={x} part={part} host={host} />
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}
