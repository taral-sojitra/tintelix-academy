"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { readBackup, type Store, type StoreSnapshot } from "@tintelix/store";
import { getStore } from "../store";
import { downloadBackup, progressCounts } from "./backup";
import { announceStoreChanged } from "./changed";

/** The part of the browser's StorageManager this page uses. */
type Keeper = { persist?: () => Promise<boolean>; persisted?: () => Promise<boolean> };

interface Props {
  store?: Store;
  now?: () => Date;
  /** The browser's storage manager; null when it has none. Left out: the browser's own. */
  storage?: Keeper | null;
}

const PROBLEMS = {
  "not-backup": "That file isn't a Tintelix progress backup.",
  newer: "That backup is from a newer version of Tintelix. Reload this page, then try again.",
  damaged: "That backup is damaged, so nothing was changed.",
} as const;

const SAFARI =
  "In Safari, saved progress is cleared after 7 days of using Safari without opening Tintelix. A visit resets the clock. To keep it for good, download a backup or, on iPhone and iPad, add Tintelix to your Home Screen (Share, then Add to Home Screen).";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** A picked file's text. */
function readText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ""));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

/** Removes Design Lab's leftover copies of unsaved builds, so a cleared build can't come back from one. */
function clearLabStashes(): void {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith("lab-stash:")) localStorage.removeItem(key);
  } catch {
    // Storage blocked: there is nothing to clear.
  }
}

/**
 * "Your progress": what this browser keeps, and the four things a learner can do about it: download a backup, combine a
 * backup in, ask the browser to keep the data, and start over.
 */
export function ProgressView({ store: given, now = () => new Date(), storage }: Props) {
  const store = useRef(given ?? getStore()).current;
  const [snap, setSnap] = useState<StoreSnapshot | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [saved, setSaved] = useState("");
  const [restored, setRestored] = useState("");
  const [preview, setPreview] = useState<{ snapshot: StoreSnapshot; exportedAt: string } | null>(null);
  const [keeper, setKeeper] = useState<Keeper | null>(null);
  const [kept, setKept] = useState<"unknown" | "yes" | "no">("unknown");
  const [keepNote, setKeepNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [cleared, setCleared] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const firstConfirm = useRef<HTMLButtonElement>(null);
  const summary = useRef<HTMLParagraphElement>(null);
  const startOver = useRef<HTMLButtonElement>(null);

  const refresh = useCallback(async () => setSnap(await store.snapshot()), [store]);

  useEffect(() => {
    let live = true;
    void Promise.all([store.available(), store.snapshot()]).then(([a, s]) => {
      if (!live) return;
      setAvailable(a);
      setSnap(s);
    });
    const k = storage === undefined ? (typeof navigator !== "undefined" && navigator.storage ? navigator.storage : null) : storage;
    setKeeper(k);
    if (k?.persisted) void k.persisted().then((p) => live && setKept(p ? "yes" : "no"), () => live && setKept("no"));
    return () => {
      live = false;
    };
  }, [store, storage]);

  useEffect(() => {
    if (confirming) firstConfirm.current?.focus();
  }, [confirming]);

  // A picked backup's summary is read out by moving focus to it; the buttons to add it or cancel follow it.
  useEffect(() => {
    if (preview) summary.current?.focus();
  }, [preview]);

  const counts = snap ? progressCounts(snap) : null;
  const blocked = available === false;

  const download = async () => {
    const name = await downloadBackup(store, now());
    setSaved(`Downloaded ${name}. Keep it somewhere safe, like your files or email.`);
    await refresh();
  };

  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setPreview(null);
    setRestored("");
    if (!file) return;
    let text = "";
    try {
      text = await readText(file);
    } catch {
      text = "";
    }
    const read = readBackup(text);
    if (fileInput.current) fileInput.current.value = "";
    if (!read.ok) {
      setRestored(PROBLEMS[read.reason]);
      return;
    }
    setPreview({ snapshot: read.snapshot, exportedAt: read.exportedAt });
  };

  const add = async () => {
    if (!preview) return;
    const ok = await store.mergeIn(preview.snapshot);
    setPreview(null);
    if (!ok) {
      setRestored("This browser couldn't save it, so nothing was changed.");
      fileInput.current?.focus();
      return;
    }
    announceStoreChanged();
    const s = await store.snapshot();
    setSnap(s);
    setRestored(`Added. This browser now has ${plural(s.progress.length, "lesson", "lessons")} and ${plural(s.cards.length, "Practice card", "Practice cards")}.`);
    fileInput.current?.focus();
  };

  const cancelPreview = () => {
    setPreview(null);
    fileInput.current?.focus();
  };

  const keep = async () => {
    let ok = false;
    try {
      ok = (await keeper?.persist?.()) ?? false;
    } catch {
      ok = false;
    }
    if (ok) setKept("yes");
    setKeepNote(ok ? "Done. This browser will keep your progress even when space runs low." : "This browser didn't agree. It still saves your progress, but may clear it when space runs low. A backup keeps it safe either way.");
  };

  const clear = async () => {
    const ok = await store.clearAll();
    if (ok) {
      clearLabStashes();
      announceStoreChanged();
    }
    setConfirming(false);
    setCleared(ok ? "Cleared. This browser is starting fresh." : "This browser couldn't clear it, so nothing was changed.");
    await refresh();
    startOver.current?.focus();
  };

  const p = preview && progressCounts(preview.snapshot);

  return (
    <main className="page narrow prog-page">
      <header className="page-head">
        <h1>Your progress</h1>
        <p className="lead">Everything you do here is saved in this browser only. Back it up to keep it safe or move it to another device.</p>
      </header>
      {blocked && <p className="prog-blocked">This browser isn&apos;t saving progress: its storage is blocked or turned off.</p>}

      <section className="prog-card" aria-labelledby="prog-saved">
        <h2 id="prog-saved">What&apos;s saved here</h2>
        <dl className="prog-counts">
          <div>
            <dt>Lessons started</dt>
            <dd>{counts?.started ?? "…"}</dd>
          </div>
          <div>
            <dt>Lessons finished</dt>
            <dd>{counts?.finished ?? "…"}</dd>
          </div>
          <div>
            <dt>Practice cards</dt>
            <dd>{counts?.cards ?? "…"}</dd>
          </div>
          <div>
            <dt>Answers</dt>
            <dd>{counts?.answers ?? "…"}</dd>
          </div>
          <div>
            <dt>Design Lab builds</dt>
            <dd>{counts?.builds ?? "…"}</dd>
          </div>
          <div>
            <dt>Last backup</dt>
            <dd>{counts ? (counts.lastBackup ? day(counts.lastBackup) : "never") : "…"}</dd>
          </div>
        </dl>
      </section>

      <section className="prog-card" aria-labelledby="prog-backup">
        <h2 id="prog-backup">Back up</h2>
        <p>Download one file with everything above. Restore it here or in any other browser to pick up where you left off.</p>
        <div className="prog-acts">
          <button type="button" className="btn primary" onClick={() => void download()} disabled={blocked}>
            Download a backup
          </button>
        </div>
        <p className="prog-note" role="status" aria-live="polite">
          {saved}
        </p>
      </section>

      <section className="prog-card" aria-labelledby="prog-restore">
        <h2 id="prog-restore">Restore</h2>
        <p>Adding a backup keeps everything already here: each lesson keeps its further step, and every answer is kept once.</p>
        <label className="prog-file">
          <span>Choose a backup file</span>
          <input ref={fileInput} type="file" accept=".json,application/json" onChange={(e) => void choose(e)} disabled={blocked} />
        </label>
        {preview && p && (
          <div className="prog-preview">
            <p ref={summary} tabIndex={-1}>
              Backup from {day(preview.exportedAt)}: {plural(p.started, "lesson", "lessons")}, {plural(p.cards, "Practice card", "Practice cards")}, {plural(p.answers, "answer", "answers")}, {plural(p.builds, "Design Lab build", "Design Lab builds")}.
            </p>
            <div className="prog-acts">
              <button type="button" className="btn primary" onClick={() => void add()}>
                Add to this browser
              </button>
              <button type="button" className="btn ghost" onClick={cancelPreview}>
                Cancel
              </button>
            </div>
          </div>
        )}
        <p className="prog-note" role="status" aria-live="polite">
          {restored}
        </p>
      </section>

      <section className="prog-card" aria-labelledby="prog-keep">
        <h2 id="prog-keep">Keep it on this device</h2>
        {kept === "yes" && !keepNote && <p>This browser is keeping your progress even when space runs low.</p>}
        {keeper?.persist && kept !== "yes" && (
          <div className="prog-acts">
            <button type="button" className="btn" onClick={() => void keep()}>
              Keep my progress on this device
            </button>
          </div>
        )}
        <p className="prog-note" role="status" aria-live="polite">
          {keepNote}
        </p>
        <p className="prog-safari">{SAFARI}</p>
      </section>

      <section className="prog-card" aria-labelledby="prog-start">
        <h2 id="prog-start">Start over</h2>
        {!confirming ? (
          <div className="prog-acts">
            <button ref={startOver} type="button" className="btn" onClick={() => setConfirming(true)} disabled={blocked}>
              Start over
            </button>
          </div>
        ) : (
          <div className="prog-confirm">
            <p>This clears every lesson&apos;s progress, your Practice cards and answers, and your Design Lab builds in this browser. It can&apos;t be undone.</p>
            <div className="prog-acts">
              <button ref={firstConfirm} type="button" className="btn" onClick={() => void download()}>
                Download a backup first
              </button>
              <button type="button" className="btn danger" onClick={() => void clear()}>
                Clear everything
              </button>
              <button type="button" className="btn ghost" onClick={() => setConfirming(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        <p className="prog-note" role="status" aria-live="polite">
          {cleared}
        </p>
      </section>
    </main>
  );
}
