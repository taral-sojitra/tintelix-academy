import { useId } from "react";
import type { ShellFeedback } from "@tintelix/shell";
import { Icon } from "../Icon";

const TITLE = { error: "That command failed", output: "Check the output", files: "Check the files", folder: "Check where you are", processes: "Check the processes", environment: "Check the variables", script: "Check the script" } as const;

/** What the last command got right or wrong, in plain words, with what should print beside what printed. */
export function ShellFeedbackCard({ feedback, onNext }: { feedback: ShellFeedback | null; onNext?: () => void }) {
  const id = useId();
  if (!feedback)
    return (
      <section className="fb fb-idle" aria-live="polite">
        <p>Run a command in the terminal to check it. Each command is checked as soon as it runs.</p>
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
    <section className={`fb ${feedback.kind === "error" ? "fb-error" : "fb-warn"}`} aria-live="polite">
      <h3>
        <Icon name="alert" />
        {TITLE[feedback.kind]}
      </h3>
      <p>{feedback.message}</p>
      {feedback.want !== undefined && (
        <div className="fb-compare">
          <div>
            <span className="eyebrow" id={`${id}-want`}>{feedback.kind === "files" ? "Should contain" : "Should print"}</span>
            <pre className="api-msg term-out" role="region" aria-labelledby={`${id}-want`} tabIndex={0}>
              <code>{feedback.want || "(nothing)"}</code>
            </pre>
          </div>
          <div>
            <span className="eyebrow" id={`${id}-got`}>{feedback.kind === "files" ? "Contains" : "Printed"}</span>
            <pre className="api-msg term-out" role="region" aria-labelledby={`${id}-got`} tabIndex={0}>
              <code>{feedback.got || "(nothing)"}</code>
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
