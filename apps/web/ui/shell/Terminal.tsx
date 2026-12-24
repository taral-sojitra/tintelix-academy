"use client";

import { useEffect, useRef, useState } from "react";
import type { RunResult } from "@tintelix/shell";

/** Past command lines: each prompt and line, then what it printed, errors and notes styled apart. */
export function Transcript({ entries }: { entries: RunResult[] }) {
  return (
    <ol className="term-log" aria-label="Terminal output">
      {entries.map((e, i) => (
        <li key={i}>
          <span className="t-prompt">{e.prompt}</span>
          <span className="t-line">{e.line}</span>
          {"\n"}
          {e.chunks.map((c, k) => (
            <span key={k} className={`t-${c.stream}`}>
              {c.text}
            </span>
          ))}
        </li>
      ))}
    </ol>
  );
}

/**
 * The practice terminal: the transcript and a real text input at the prompt. Enter runs the line; the arrow keys walk
 * through earlier lines; Ctrl+L clears and Ctrl+C empties the line; a pasted block runs line by line.
 */
export function Terminal({
  entries,
  prompt,
  value,
  onChange,
  onSubmit,
  onClear,
  disabled,
  label,
}: {
  entries: RunResult[];
  prompt: string;
  value: string;
  onChange: (v: string) => void;
  onSubmit: (line: string) => void;
  onClear: () => void;
  disabled?: boolean;
  label: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef(entries.length);
  const [back, setBack] = useState(-1);
  const history = entries.map((e) => e.line).filter((l) => l.trim());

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

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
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
    } else if (e.ctrlKey && e.key.toLowerCase() === "c" && !window.getSelection?.()?.toString()) {
      e.preventDefault();
      setBack(-1);
      onChange("");
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text").replace(/\r/g, "");
    if (!text.includes("\n")) return;
    e.preventDefault();
    const lines = (value + text).split("\n");
    for (const line of lines) if (line.trim()) submit(line);
  };

  return (
    // Clicking anywhere in the terminal puts the cursor at the prompt, as a real one does.
    <div className="term" ref={box} onClick={() => (window.getSelection?.()?.toString() ? undefined : input.current?.focus())}>
      <Transcript entries={entries} />
      <label className="term-input">
        <span className="t-prompt" aria-hidden="true">
          {prompt}
        </span>
        <input
          ref={input}
          aria-label={label}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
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
