// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { openStore, toBackupFile, type Store } from "@tintelix/store";
import { THEME_KEY } from "../theme";
import { BACKUP_PREF } from "./backup";
import { STORE_CHANGED_KEY } from "./changed";
import { ProgressView } from "./ProgressView";

const NOW = new Date("2026-12-31T17:30:00.000Z");
const card = (questionId: string) => ({ questionId, lessonId: "x", subject: "SQL", topic: "t", level: 1, due: "2027-01-01T00:00:00.000Z", stability: 1, difficulty: 5, elapsedDays: 0, scheduledDays: 1, reps: 1, lapses: 0, state: 2, lastReview: null });
const answer = (questionId: string, at = "2026-12-30T10:00:00.000Z") => ({ questionId, source: "practice" as const, answer: 1, correct: true, ms: 1, at, synced: false });
const noStorage = null;

async function seeded(): Promise<Store> {
  const store = openStore(new IDBFactory());
  await store.saveStep("sql-select", 1, 4);
  await store.saveStep("caching", 7, 8);
  for (const q of ["c1", "c2", "c3"]) await store.putCard(card(q));
  for (const q of ["c1", "c2", "c3", "c4"]) await store.addAttempt(answer(q));
  await store.setPref("lab:recipe-rush", { design: { parts: [], links: [] }, passed: true, touched: true });
  return store;
}

/** The value shown beside a count's label. */
const count = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling!.textContent;
const fileOf = (text: string, name = "backup.json") => new File([text], name, { type: "application/json" });
const pick = (file: File) => fireEvent.change(screen.getByLabelText("Choose a backup file"), { target: { files: [file] } });

afterEach(() => localStorage.clear());

describe("Your progress", () => {
  it("shows what this browser keeps", async () => {
    render(<ProgressView store={await seeded()} now={() => NOW} storage={noStorage} />);
    await waitFor(() => expect(count("Lessons started")).toBe("2"));
    expect(screen.getByText("Everything you do here is saved in this browser only. Back it up to keep it safe or move it to another device.")).toBeTruthy();
    expect([count("Lessons finished"), count("Practice cards"), count("Answers"), count("Design Lab builds"), count("Last backup")]).toEqual(["1", "3", "4", "1", "never"]);
  });

  it("downloads a backup and says so", async () => {
    const create = vi.fn(() => "blob:x");
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLElement.prototype, "click").mockImplementation(() => {});
    render(<ProgressView store={await seeded()} now={() => NOW} storage={noStorage} />);
    await waitFor(() => expect(count("Lessons started")).toBe("2"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Download a backup" })));
    expect(await screen.findByText(/^Downloaded tintelix-progress-\d{4}-\d{2}-\d{2}\.json\. Keep it somewhere safe, like your files or email\.$/)).toBeTruthy();
    expect(click).toHaveBeenCalled();
    expect(create).toHaveBeenCalled();
    await waitFor(() => expect(count("Last backup")).toBe("31 Dec 2026"));
    click.mockRestore();
  });

  it("previews a backup, then adds it", async () => {
    const other = await seeded();
    await other.saveStep("sql-where", 0, 3);
    const text = toBackupFile(await other.snapshot(), NOW);
    const here = openStore(new IDBFactory());
    await here.addAttempt(answer("mine", "2026-12-01T00:00:00.000Z"));
    render(<ProgressView store={here} now={() => NOW} storage={noStorage} />);
    await waitFor(() => expect(count("Answers")).toBe("1"));
    await act(async () => pick(fileOf(text)));
    expect(await screen.findByText("Backup from 31 Dec 2026: 3 lessons, 3 Practice cards, 4 answers, 1 Design Lab build.")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Add to this browser" })));
    expect(await screen.findByText("Added. This browser now has 3 lessons and 3 Practice cards.")).toBeTruthy();
    expect([count("Lessons started"), count("Answers")]).toEqual(["3", "5"]);
    expect(localStorage.getItem(STORE_CHANGED_KEY), "other tabs are told").toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add to this browser" })).toBeNull();
  });

  it("explains a file it can't use, and changes nothing", async () => {
    const store = await seeded();
    const before = await store.snapshot();
    render(<ProgressView store={store} now={() => NOW} storage={noStorage} />);
    await waitFor(() => expect(count("Lessons started")).toBe("2"));
    const good = JSON.parse(toBackupFile(before, NOW));
    const cases: [File, string][] = [
      [fileOf("not json"), "That file isn't a Tintelix progress backup."],
      [new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "photo.png", { type: "image/png" }), "That file isn't a Tintelix progress backup."],
      [fileOf(JSON.stringify({ ...good, version: 2 })), "That backup is from a newer version of Tintelix. Reload this page, then try again."],
      [fileOf(JSON.stringify({ ...good, progress: [{ lessonId: "" }] })), "That backup is damaged, so nothing was changed."],
    ];
    for (const [file, message] of cases) {
      await act(async () => pick(file));
      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Add to this browser" })).toBeNull();
    }
    expect(await store.snapshot()).toEqual(before);
  });

  it("keeps empty result lines where screen readers can find them", () => {
    // A live region that isn't in the accessibility tree when its text arrives is often not read out.
    const css = readFileSync(join(import.meta.dirname, "progress.css"), "utf8");
    for (const rule of css.match(/[^{}]*\.prog-note[^{}]*\{[^}]*\}/g) ?? []) expect(rule, rule).not.toMatch(/display:\s*none|visibility:\s*hidden/);
  });

  it("moves focus to a picked backup's summary, then back to the file picker after adding", async () => {
    render(<ProgressView store={openStore(new IDBFactory())} now={() => NOW} storage={noStorage} />);
    await waitFor(() => expect(count("Lessons started")).toBe("0"));
    await act(async () => pick(fileOf(toBackupFile(await (await seeded()).snapshot(), NOW))));
    const summary = await screen.findByText(/^Backup from 31 Dec 2026:/);
    await waitFor(() => expect(document.activeElement).toBe(summary));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Add to this browser" })));
    expect(await screen.findByText(/^Added\./)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Choose a backup file"));
  });

  it("returns focus to the file picker when a preview is cancelled", async () => {
    render(<ProgressView store={openStore(new IDBFactory())} now={() => NOW} storage={noStorage} />);
    await waitFor(() => expect(count("Lessons started")).toBe("0"));
    const text = toBackupFile(await (await seeded()).snapshot(), NOW);
    await act(async () => pick(fileOf(text)));
    await screen.findByText(/^Backup from/);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancel" })));
    expect(document.activeElement).toBe(screen.getByLabelText("Choose a backup file"));
  });

  it("cancelling a preview changes nothing", async () => {
    const store = openStore(new IDBFactory());
    render(<ProgressView store={store} now={() => NOW} storage={noStorage} />);
    await waitFor(() => expect(count("Lessons started")).toBe("0"));
    const text = toBackupFile(await (await seeded()).snapshot(), NOW);
    await act(async () => pick(fileOf(text)));
    await screen.findByText(/^Backup from/);
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Cancel" })));
    expect(screen.queryByText(/^Backup from/)).toBeNull();
    expect((await store.snapshot()).progress).toEqual([]);
  });

  it("asks the browser to keep data only when pressed", async () => {
    const safari = "In Safari, saved progress is cleared after 7 days of using Safari without opening Tintelix. A visit resets the clock. To keep it for good, download a backup or, on iPhone and iPad, add Tintelix to your Home Screen (Share, then Add to Home Screen).";
    const ask = (persisted: boolean, grant: boolean) => ({ persisted: vi.fn(async () => persisted), persist: vi.fn(async () => grant) });

    const yes = ask(false, true);
    const first = render(<ProgressView store={openStore(new IDBFactory())} now={() => NOW} storage={yes} />);
    const keep = await screen.findByRole("button", { name: "Keep my progress on this device" });
    expect(yes.persist).not.toHaveBeenCalled();
    expect(screen.getByText(safari)).toBeTruthy();
    await act(async () => fireEvent.click(keep));
    expect(await screen.findByText("Done. This browser will keep your progress even when space runs low.")).toBeTruthy();
    first.unmount();

    const no = ask(false, false);
    const second = render(<ProgressView store={openStore(new IDBFactory())} now={() => NOW} storage={no} />);
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Keep my progress on this device" })));
    expect(await screen.findByText("This browser didn't agree. It still saves your progress, but may clear it when space runs low. A backup keeps it safe either way.")).toBeTruthy();
    second.unmount();

    const kept = ask(true, true);
    const third = render(<ProgressView store={openStore(new IDBFactory())} now={() => NOW} storage={kept} />);
    expect(await screen.findByText("This browser is keeping your progress even when space runs low.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Keep my progress on this device" })).toBeNull();
    third.unmount();

    render(<ProgressView store={openStore(new IDBFactory())} now={() => NOW} storage={null} />);
    await waitFor(() => expect(count("Lessons started")).toBe("0"));
    expect(screen.queryByRole("button", { name: "Keep my progress on this device" })).toBeNull();
    expect(screen.getByText(safari)).toBeTruthy();
  });

  it("start over asks twice, then clears everything, keeping the theme", async () => {
    const store = await seeded();
    localStorage.setItem("lab-stash:recipe-rush", "{}");
    localStorage.setItem("lab-stash:free", "{}");
    localStorage.setItem(THEME_KEY, "blueprint");
    render(<ProgressView store={store} now={() => NOW} storage={noStorage} />);
    await waitFor(() => expect(count("Lessons started")).toBe("2"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start over" })));
    const panel = screen.getByText("This clears every lesson's progress, your Practice cards and answers, and your Design Lab builds in this browser. It can't be undone.").closest("div")!;
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Download a backup first"));
    await act(async () => fireEvent.click(within(panel).getByRole("button", { name: "Cancel" })));
    expect(screen.queryByRole("button", { name: "Clear everything" })).toBeNull();
    expect((await store.snapshot()).progress).toHaveLength(2);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start over" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Clear everything" })));
    expect(await screen.findByText("Cleared. This browser is starting fresh.")).toBeTruthy();
    expect(await store.snapshot()).toEqual({ progress: [], prefs: [], attempts: [], cards: [] });
    expect([localStorage.getItem("lab-stash:recipe-rush"), localStorage.getItem("lab-stash:free"), localStorage.getItem(THEME_KEY)]).toEqual([null, null, "blueprint"]);
    expect(count("Lessons started")).toBe("0");
    expect(localStorage.getItem(STORE_CHANGED_KEY), "other tabs are told").toBeTruthy();
  });

  it("explains blocked storage and disables the actions", async () => {
    render(<ProgressView store={openStore(null)} now={() => NOW} storage={noStorage} />);
    expect(await screen.findByText("This browser isn't saving progress: its storage is blocked or turned off.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Download a backup" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Choose a backup file") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Start over" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows the last backup's date", async () => {
    const store = openStore(new IDBFactory());
    await store.setPref(BACKUP_PREF, "2026-12-20T09:00:00.000Z");
    render(<ProgressView store={store} now={() => NOW} storage={noStorage} />);
    await waitFor(() => expect(count("Last backup")).toBe("20 Dec 2026"));
  });
});
