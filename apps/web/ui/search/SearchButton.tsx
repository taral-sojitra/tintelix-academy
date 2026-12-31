"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../Icon";
import { fetchIndex } from "./index-cache";

export { forgetIndex } from "./index-cache";

// The window and its styles load the first time search opens, so no page gets heavier.
const SearchDialog = lazy(() => import("./SearchDialog").then((m) => ({ default: m.SearchDialog })));

/** Where the key was pressed: somewhere text is typed, so "/" is a character and not a shortcut. */
function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || !!target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']");
}

/** An editor that may use Ctrl+K itself: a textarea or an editable area. */
function inEditor(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || !!target.closest("textarea, [contenteditable]:not([contenteditable='false'])");
}

/** The top bar's Search button: opens the search window, also with "/" and Ctrl+K (⌘K). */
export function SearchButton() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "k" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !inEditor(e.target)) {
        e.preventDefault();
        setOpen(true);
      } else if (e.key === "/" && !e.ctrlKey && !e.metaKey && !typingIn(e.target)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const close = useCallback((why: "dismiss" | "open") => {
    setOpen(false);
    // Dismissed, focus goes back where it came from; a result that opens a page moves on with it.
    if (why === "dismiss") button.current?.focus();
  }, []);

  return (
    <>
      <button ref={button} type="button" className="btn ghost search-button" aria-label="Search" aria-keyshortcuts="/ Control+K Meta+K" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Icon name="search" />
        <span>Search</span>
        <kbd aria-hidden="true">/</kbd>
      </button>
      {open && (
        <Suspense fallback={null}>
          <SearchDialog onClose={close} loadIndex={fetchIndex} />
        </Suspense>
      )}
    </>
  );
}
