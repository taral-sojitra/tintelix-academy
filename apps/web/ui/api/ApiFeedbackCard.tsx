import type { ApiFeedback } from "@tintelix/api";
import { Icon } from "../Icon";

const TITLE = {
  parse: "Not a request yet",
  method: "Check the method",
  path: "Check the path",
  header: "A header is missing",
  status: "Check the status",
  "reply-header": "Check the reply's headers",
  body: "Check the body",
  after: "Check what changed",
} as const;

/** What the last send got right or wrong, in plain words, with a line diff when the body differs. */
export function ApiFeedbackCard({ feedback, onNext }: { feedback: ApiFeedback | null; onNext?: () => void }) {
  if (!feedback)
    return (
      <section className="fb fb-idle" aria-live="polite">
        <p>
          Send the request to check it. <kbd>Ctrl</kbd> + <kbd>Enter</kbd> sends it from the editor.
        </p>
      </section>
    );
  if (feedback.ok)
    return (
      <section className="fb fb-ok" aria-live="polite">
        <h3>
          <Icon name="checkCircle" />
          Task solved
        </h3>
        {onNext && (
          <button type="button" className="btn primary" onClick={onNext}>
            Next task
            <Icon name="arrowRight" />
          </button>
        )}
      </section>
    );
  return (
    <section className={`fb ${feedback.kind === "parse" ? "fb-error" : "fb-warn"}`} aria-live="polite">
      <h3>
        <Icon name="alert" />
        {TITLE[feedback.kind]}
      </h3>
      <p>{feedback.message}</p>
      {feedback.diff && feedback.diff.length > 0 && (
        <>
          <pre className="fb-diff" role="region" aria-label="How the body differs" tabIndex={0}>
            <code>
              {feedback.diff.map((l, i) => (
                <span key={i} className={l.op === "-" ? "d-del" : l.op === "+" ? "d-add" : undefined}>
                  {`${l.op === "-" ? "−" : l.op} ${l.text}`}
                </span>
              ))}
            </code>
          </pre>
          <p className="fb-diff-key">
            <span>− Should come back</span>
            <span>+ Came back</span>
          </p>
        </>
      )}
    </section>
  );
}
