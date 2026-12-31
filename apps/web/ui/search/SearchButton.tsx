"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../Icon";
import { LOAD_FAILED } from "./index-cache";

type Dialog = (typeof import("./SearchDialog"))["SearchDialog"];

// The window, its matcher and its styles download the first time search opens, so no page gets heavier.
// A failed download (offline, or a tab opened before a deploy) is forgotten, so Try again downloads it afresh.
let download: Promise<Dialog> | null = null;
function loadDialog(): Promise<Dialog> {
  download ??= import("./SearchDialog").then(
    (m) => m.SearchDialog,
    (e: unknown) => {
      download = null;
      throw e;
    },
  );
  return download;
}

/** Inputs that take no typing: "/" pressed on a slider or a checkbox is meant for the page. */
const NOT_TYPED = new Set(["range", "checkbox", "radio", "button", "submit", "reset", "color", "file", "image"]);

/** Where the key was pressed: somewhere text is typed, so "/" is a character and not a shortcut. */
function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.closest("textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']")) return true;
  const field = target.closest("input");
  return !!field && !NOT_TYPED.has(field.type);
}

/** A Mac, where Ctrl+K in a text field deletes to the end of the line (⌘K is the search shortcut there). */
const onMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** An editor that may use Ctrl+K itself: a textarea or an editable area. */
function inEditor(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || !!target.closest("textarea, [contenteditable]:not([contenteditable='false'])");
}

/** The top bar's Search button: opens the search window, also with "/" and Ctrl+K (⌘K). */
export function SearchButton() {
  const [open, setOpen] = useState(false);
  const [SearchDialog, setSearchDialog] = useState<Dialog | null>(null);
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  const show = useCallback(() => {
    setOpen(true);
    setFailed(false);
    loadDialog().then(
      (d) => setSearchDialog(() => d),
      () => setFailed(true),
    );
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Autofill sends keydowns with no key at all.
      if (e.defaultPrevented || e.altKey || typeof e.key !== "string") return;
      const k = e.key.toLowerCase();
      const fieldsOwn = inEditor(e.target) || (e.ctrlKey && !e.metaKey && onMac() && typingIn(e.target));
      if (k === "k" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !fieldsOwn) {
        e.preventDefault();
        show();
      } else if (e.key === "/" && !e.ctrlKey && !e.metaKey && !typingIn(e.target)) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show]);

  const close = useCallback((why: "dismiss" | "open") => {
    setOpen(false);
    setFailed(false);
    // Dismissed, focus goes back where it came from; a result that opens a page moves on with it.
    if (why === "dismiss") button.current?.focus();
  }, []);

  return (
    <>
      <button ref={button} type="button" className="btn ghost search-button" aria-label="Search" aria-keyshortcuts="/ Control+K Meta+K" aria-haspopup="dialog" onClick={show}>
        <Icon name="search" />
        <span>Search</span>
        <kbd aria-hidden="true">/</kbd>
      </button>
      {open && SearchDialog && <SearchDialog onClose={close} />}
      {open && !SearchDialog && failed && <LoadFailed onRetry={show} onClose={() => close("dismiss")} />}
    </>
  );
}

// The window's styles come with its code, so this message, shown when that code couldn't download, styles itself.
const BACKDROP: CSSProperties = { position: "fixed", inset: 0, zIndex: 50, display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "10vh 16px 16px", background: "color-mix(in srgb, var(--ink) 34%, transparent)" };
const PANEL: CSSProperties = { width: "min(520px, 100%)", display: "grid", gap: 14, padding: 18, border: "1px solid var(--border)", borderRadius: "var(--radius)", background: "var(--surface)", boxShadow: "var(--shadow)" };

/** Said in place of the window when its code couldn't download. */
function LoadFailed({ onRetry, onClose }: { onRetry: () => void; onClose: () => void }) {
  const retry = useRef<HTMLButtonElement>(null);
  const dismiss = useRef<HTMLButtonElement>(null);
  useEffect(() => retry.current?.focus(), []);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "Tab") {
      // Two buttons: Tab and Shift+Tab move between them and stay in the window.
      e.preventDefault();
      (document.activeElement === retry.current ? dismiss : retry).current?.focus();
    }
    e.stopPropagation();
  };
  return createPortal(
    <div style={BACKDROP} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Search" style={PANEL} onKeyDown={onKey}>
        <p role="alert" style={{ margin: 0 }}>
          {LOAD_FAILED}
        </p>
        <div style={{ display: "flex", gap: 8 }}>
          <button ref={retry} type="button" className="btn sm" onClick={onRetry}>
            Try again
          </button>
          <button ref={dismiss} type="button" className="btn sm ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
