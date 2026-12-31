import { toBackupFile, type Store, type StoreSnapshot } from "@tintelix/store";

/** When this browser last downloaded a backup, as an ISO string. */
export const BACKUP_PREF = "backup.last";

/** How long without a backup before Practice suggests one. */
const NUDGE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

/** What the progress page shows this browser keeps. */
export interface ProgressCounts {
  started: number;
  finished: number;
  cards: number;
  answers: number;
  /** Design Lab builds: one per challenge, and the free build. */
  builds: number;
  lastBackup: string | null;
}

export function progressCounts(s: StoreSnapshot): ProgressCounts {
  const last = s.prefs.find((p) => p.key === BACKUP_PREF)?.value;
  return {
    started: s.progress.length,
    finished: s.progress.filter((p) => p.done).length,
    cards: s.cards.length,
    answers: s.attempts.length,
    builds: s.prefs.filter((p) => p.key.startsWith("lab:") || p.key === "lab-free").length,
    lastBackup: typeof last === "string" ? last : null,
  };
}

/** The backup's file name, by the learner's own date: tintelix-progress-2026-12-31.json. */
export function backupFileName(now: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `tintelix-progress-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
}

/** Hands a text file to the browser to save. */
function saveFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  // Some browsers (Safari on iPhone above all) read the file well after the click returns, so its address is kept
  // for a minute before it goes.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Downloads everything this browser keeps as a backup file, notes when, and returns the file's name. */
export async function downloadBackup(store: Store, now: Date, save: (name: string, text: string) => void = saveFile): Promise<string> {
  const name = backupFileName(now);
  save(name, toBackupFile(await store.snapshot(), now));
  await store.setPref(BACKUP_PREF, now.toISOString());
  return name;
}

/** Whether to suggest a backup: there's progress to lose, and no backup in the last 7 days. */
export function needsBackup(s: StoreSnapshot, now: Date): boolean {
  if (s.progress.length === 0 && s.cards.length === 0) return false;
  const last = s.prefs.find((p) => p.key === BACKUP_PREF)?.value;
  const at = typeof last === "string" ? Date.parse(last) : Number.NaN;
  return Number.isNaN(at) || now.getTime() - at > NUDGE_AFTER_MS;
}
