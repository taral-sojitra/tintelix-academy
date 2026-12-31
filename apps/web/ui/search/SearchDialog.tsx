"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../Icon";
import type { SearchDoc } from "@tintelix/content/search";
import { fetchDocs, LOAD_FAILED } from "./index-cache";
import { EXAMPLES, prepareIndex, search, type Hit, type Prepared } from "./match";
import "./search.css";

interface Props {
  onClose: (why: "dismiss" | "open") => void;
  /** The site's index by default; tests pass their own. */
  loadIndex?: () => Promise<Prepared>;
}

// The index is prepared once per fetch, so reopening the window doesn't redo the work.
let prepared: { docs: SearchDoc[]; index: Prepared } | null = null;
function preparedIndex(): Promise<Prepared> {
  return fetchDocs().then((docs) => {
    if (prepared?.docs !== docs) prepared = { docs, index: prepareIndex(docs) };
    return prepared.index;
  });
}

/** A snippet with its matched words in <mark>. */
function Marked({ snippet }: { snippet: Hit["snippet"] }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  snippet.marks.forEach(([a, b], i) => {
    if (a > at) out.push(<Fragment key={`t${i}`}>{snippet.text.slice(at, a)}</Fragment>);
    out.push(<mark key={`m${i}`}>{snippet.text.slice(a, b)}</mark>);
    at = b;
  });
  if (at < snippet.text.length) out.push(<Fragment key="end">{snippet.text.slice(at)}</Fragment>);
  return <>{out}</>;
}

const PLACEHOLDER = "Search lessons, cheatsheets and challenges";

/** The search window: a box, examples while it's empty, and results that open with Enter or a click. */
export function SearchDialog({ onClose, loadIndex = preparedIndex }: Props) {
  const router = useRouter();
  const [index, setIndex] = useState<Prepared | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [announce, setAnnounce] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    setFailed(false);
    loadIndex().then(setIndex, () => setFailed(true));
  }, [loadIndex]);

  useEffect(() => {
    load();
    input.current?.focus();
    // The page behind stays still while the window is open.
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, [load]);

  const query = q.trim();
  const hits = useMemo(() => (index && query ? search(index, query) : []), [index, query]);
  useEffect(() => setActive(0), [hits]);

  // The count is said once typing pauses, not on every key.
  useEffect(() => {
    if (failed) {
      setAnnounce(LOAD_FAILED);
      return;
    }
    if (!index || !query) {
      setAnnounce("");
      return;
    }
    const t = setTimeout(() => setAnnounce(hits.length ? `${hits.length} ${hits.length === 1 ? "result" : "results"}` : `No results for “${query}”`), 300);
    return () => clearTimeout(t);
  }, [hits, index, query, failed]);

  useEffect(() => {
    document.getElementById(`search-hit-${active}`)?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

  const open = (h: Hit) => {
    onClose("open");
    router.push(h.href);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" && hits.length) {
      e.preventDefault();
      setActive((a) => (a + 1) % hits.length);
    } else if (e.key === "ArrowUp" && hits.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + hits.length) % hits.length);
    } else if (e.key === "Enter" && hits[active]) {
      e.preventDefault();
      open(hits[active]!);
    }
  };

  // Esc closes from anywhere in the window, Tab and Shift+Tab stay inside it, and no key reaches the page's own shortcuts behind it.
  const onPanelKey = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      onClose("dismiss");
      return;
    }
    if (e.key !== "Tab" || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>("input, button:not([disabled])")];
    if (!items.length) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  // Drawn at the end of <body>: the top bar's blur makes it a containing block, so a window inside it would be trapped in the bar.
  return createPortal(
    <div className="search-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose("dismiss")}>
      <div ref={panel} className="search-dialog" role="dialog" aria-modal="true" aria-label="Search" onKeyDown={onPanelKey}>
        <div className="search-field">
          <Icon name="search" />
          <input
            ref={input}
            type="search"
            role="combobox"
            aria-label={PLACEHOLDER}
            aria-expanded={hits.length > 0}
            aria-controls="search-results"
            aria-autocomplete="list"
            aria-activedescendant={hits.length ? `search-hit-${active}` : undefined}
            placeholder={PLACEHOLDER}
            autoComplete="off"
            spellCheck={false}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
          />
          <button type="button" className="btn sm ghost" onClick={() => onClose("dismiss")}>
            Close
          </button>
        </div>
        {failed ? (
          <p className="search-note">
            {LOAD_FAILED}{" "}
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                // The button goes as soon as loading starts again; focus stays in the window, on the box.
                input.current?.focus();
                load();
              }}
            >
              Try again
            </button>
          </p>
        ) : !index ? (
          <p className="search-note">Loading…</p>
        ) : !query ? (
          <div className="search-examples" role="group" aria-label="Try">
            <span aria-hidden="true">Try</span>
            {EXAMPLES.map((x) => (
              <button
                key={x}
                type="button"
                className="pill"
                onClick={() => {
                  setQ(x);
                  input.current?.focus();
                }}
              >
                {x}
              </button>
            ))}
          </div>
        ) : hits.length ? null : (
          <p className="search-note">No results for “{query}”</p>
        )}
        <ul id="search-results" className="search-results" role="listbox" aria-label="Results">
          {hits.map((h, i) => (
            // The link is the option itself: a link inside an option is a control nested in a control.
            <li key={`${h.doc.id}:${h.href}`} role="none">
              <Link
                href={h.href}
                id={`search-hit-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? "on" : undefined}
                tabIndex={-1}
                onMouseMove={() => i !== active && setActive(i)}
                onClick={() => onClose("open")}
              >
                <span className="search-where">
                  {h.label} · {h.doc.where}
                </span>
                <span className="search-name">
                  {h.doc.name}
                  {h.doc.subtitle && <> — {h.doc.subtitle}</>}
                </span>
                {h.snippet.text && (
                  <span className="search-snippet">
                    <Marked snippet={h.snippet} />
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
        <p className="sr-only" role="status" aria-live="polite">
          {announce}
        </p>
      </div>
    </div>,
    document.body,
  );
}
