"use client";

import { useEffect, useRef, useState } from "react";
import type { RunResult } from "@tintelix/shell";

/** Lines less shows at once: a 24-row terminal less its status line and a spare. */
export const PAGE = 22;
const pageLines = (text: string) => {
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
};

type PagerMove = "next" | "back" | "quit";

/**
 * One screen of less: the lines from `top`, and its status line (the file's name, ":" or "(END)"). A live pager also
 * has buttons, since a phone has no Space or q to press.
 */
function PagerScreen({ name, lines, top, onMove }: { name: string; lines: string[]; top: number; onMove?: (m: PagerMove) => void }) {
  const status = top + PAGE >= lines.length ? "(END)" : top === 0 ? name : ":";
  // A button press mustn't take the cursor from the terminal's input, which the keys go to.
  const button = (m: PagerMove, label: string) => (
    <button type="button" className="t-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => onMove!(m)}>
      {label}
    </button>
  );
  return (
    <div className="term-pager" role="region" aria-label={`less: ${name}, lines ${top + 1} to ${Math.min(lines.length, top + PAGE)} of ${lines.length}`}>
      <pre>{lines.slice(top, top + PAGE).join("\n")}</pre>
      <div className="t-status-line">
        <span className="t-status">{status}</span>
        {onMove && (
          <span className="t-btns">
            {button("back", "Back")}
            {button("next", "Next page")}
            {button("quit", "Quit")}
          </span>
        )}
        <span className="t-hint">Space: next page · b: back · q: quit</span>
      </div>
    </div>
  );
}

/**
 * Past command lines: each prompt and line, then what it printed, errors and notes styled apart. With `snapshots`
 * (the walkthrough), a line that opened less also shows less's first screen.
 */
export function Transcript({ entries, snapshots }: { entries: RunResult[]; snapshots?: boolean }) {
  return (
    <ol className="term-log" aria-label="Terminal output">
      {entries.map((e, i) => (
        <li key={i}>
          <span className="t-prompt">{e.prompt}</span>
          <span className="t-line">{e.line}</span>
          {"\n"}
          {e.chunks.map((c, k) =>
            // grep --color=auto: matches print bold red, as on a real terminal.
            c.stream === "match" ? (
              <mark key={k} className="t-match">
                {c.text}
              </mark>
            ) : (
              <span key={k} className={`t-${c.stream}`}>
                {c.text}
              </span>
            ),
          )}
          {snapshots && e.pager && <PagerScreen name={e.pager.name} lines={pageLines(e.pager.text)} top={0} />}
        </li>
      ))}
    </ol>
  );
}

/**
 * The practice terminal: the transcript and a real text input at the prompt. Enter runs the line; the arrow keys walk
 * through earlier lines; Ctrl+L clears and Ctrl+C empties the line (and drops an unfinished command); a pasted block
 * runs line by line. A new line that
 * opened less takes over the screen until q, as less's own screen does.
 */
export function Terminal({
  entries,
  prompt,
  value,
  onChange,
  onSubmit,
  onClear,
  onInterrupt,
  onEof,
  disabled,
  label,
}: {
  entries: RunResult[];
  prompt: string;
  value: string;
  onChange: (v: string) => void;
  onSubmit: (line: string) => void;
  onClear: () => void;
  /** Ctrl+C: stop an unfinished command (the > prompt) or a program's question. */
  onInterrupt?: () => void;
  /** Ctrl+D at an empty prompt: log out of the shell (an ssh session closes). */
  onEof?: () => void;
  disabled?: boolean;
  label: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef(entries.length);
  const [back, setBack] = useState(-1);
  const history = entries.map((e) => e.line).filter((l) => l.trim());
  // less opens only for a line added while this terminal is up, never for one it finds when it mounts.
  const [count, setCount] = useState(entries.length);
  const [paging, setPaging] = useState<{ index: number; top: number } | null>(null);
  if (entries.length !== count) {
    setCount(entries.length);
    setPaging(entries.length > count && entries.at(-1)?.pager ? { index: entries.length - 1, top: 0 } : null);
  }
  const pager = paging ? entries[paging.index]?.pager : undefined;
  const lines = pager ? pageLines(pager.text) : [];

  // New output scrolls the terminal's own box to its end; the page itself never moves, on load or after.
  useEffect(() => {
    if (entries.length > seen.current && box.current) box.current.scrollTop = box.current.scrollHeight;
    seen.current = entries.length;
  }, [entries.length]);

  const submit = (line: string) => {
    setBack(-1);
    onSubmit(line);
    onChange("");
  };

  const to = (t: number) => setPaging((p) => p && { ...p, top: Math.max(0, Math.min(Math.max(0, lines.length - PAGE), t)) });
  const move = (m: PagerMove) => (m === "quit" ? setPaging(null) : to((paging?.top ?? 0) + (m === "next" ? PAGE : -PAGE)));

  const onPagerKey = (e: React.KeyboardEvent<HTMLInputElement>, top: number) => {
    // Tab still moves on, to the pager's buttons and out of the terminal.
    if (e.key === "Tab") return;
    e.preventDefault();
    const max = Math.max(0, lines.length - PAGE);
    const k = e.key;
    if (k === " " || k === "f" || k === "PageDown") to(top + PAGE);
    else if (k === "b" || k === "PageUp") to(top - PAGE);
    else if (k === "Enter" || k === "j" || k === "ArrowDown") to(top + 1);
    else if (k === "k" || k === "ArrowUp") to(top - 1);
    else if (k === "g" || k === "Home") to(0);
    else if (k === "G" || k === "End") to(max);
    else if (k === "q" || k === "Q" || k === "Escape") setPaging(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (pager && paging) return onPagerKey(e, paging.top);
    if (e.key === "Enter") {
      e.preventDefault();
      submit(value);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (!history.length) return;
      e.preventDefault();
      const to = e.key === "ArrowUp" ? Math.min(back + 1, history.length - 1) : back - 1;
      setBack(Math.max(-1, to));
      onChange(to < 0 ? "" : history[history.length - 1 - to]!);
    } else if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      onClear();
    } else if (e.ctrlKey && e.key.toLowerCase() === "d" && !value && onEof) {
      e.preventDefault();
      onEof();
    } else if (e.ctrlKey && e.key.toLowerCase() === "c" && !window.getSelection?.()?.toString()) {
      e.preventDefault();
      setBack(-1);
      onChange("");
      onInterrupt?.();
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (pager) return e.preventDefault();
    const text = e.clipboardData.getData("text").replace(/\r/g, "");
    if (!text.includes("\n")) return;
    e.preventDefault();
    // Every line goes in, blank ones too (a heredoc keeps them); only the empty end after a final newline is dropped.
    const lines = (value + text).split("\n");
    if (lines.at(-1) === "") lines.pop();
    for (const line of lines) submit(line);
  };

  return (
    // Clicking anywhere in the terminal puts the cursor at the prompt, as a real one does.
    <div className="term" ref={box} onClick={() => (window.getSelection?.()?.toString() ? undefined : input.current?.focus())}>
      {pager && paging ? <PagerScreen name={pager.name} lines={lines} top={paging.top} onMove={move} /> : <Transcript entries={entries} />}
      <label className={`term-input${pager ? " term-input-paging" : ""}`}>
        <span className="t-prompt" aria-hidden="true">
          {prompt}
        </span>
        <input
          ref={input}
          aria-label={label}
          value={value}
          disabled={disabled}
          readOnly={!!pager}
          onChange={(e) => !pager && onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
        />
      </label>
    </div>
  );
}
