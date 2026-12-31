// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { apiFlood, deliveryTracking, orderEmails, partnerBreaker, paymentsFailover, recipeRush, walletFresh } from "@tintelix/content/lab";
import type { LabChallenge, LabDesign } from "@tintelix/schema";
import { openStore, type Store } from "@tintelix/store";
import { addPart, setLimit, setMachines } from "./design";
import { ChallengeView } from "./ChallengeView";
import { labKey } from "./saved";
import { decodeShare } from "./share";

const LESSONS = [{ href: "/system-design/caching", title: "Survive the flash sale" }];
let store: Store;

beforeEach(() => {
  store = openStore(new IDBFactory());
});

const view = (s: Store = store, opts: { reducedMotion?: boolean } = { reducedMotion: true }, challenge: LabChallenge = recipeRush) => render(<ChallengeView challenge={challenge} lessons={LESSONS} store={s} {...opts} />);
const viewOf = (challenge: LabChallenge) => view(store, { reducedMotion: true }, challenge);
const mine = () => screen.getByRole("group", { name: "Your design" });
const box = (id: string) => mine().querySelector<HTMLElement>(`.lab-box[data-part="${id}"]`)!;
const boxes = () => [...mine().querySelectorAll(".lab-box")].map((b) => b.getAttribute("data-part"));
const loaded = () => waitFor(() => expect(document.querySelector(".lab-ready")).toBeTruthy());
const status = () => screen.getByRole("status").textContent ?? "";
const pick = (id: string) => fireEvent.click(box(id));
const sendTo = (name: string) => fireEvent.click(within(screen.getByRole("group", { name: "Sends requests to" })).getByRole("button", { name }));
const add = (name: string) => fireEvent.click(within(screen.getByRole("group", { name: "Add a part" })).getByRole("button", { name }));
const run = () => fireEvent.click(screen.getByRole("button", { name: "Run load" }));

/** The reference design, built through the palette and the panel. */
function buildReference() {
  add("Load balancer");
  pick("users");
  sendTo("Load balancer");
  pick("lb");
  sendTo("App server");
  add("Cache");
  pick("app");
  sendTo("Cache");
  for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "More app servers" }));
}

describe("a Design Lab challenge", () => {
  it("shows the brief, the goals and the starting design", async () => {
    view();
    await loaded();
    expect(screen.getByRole("heading", { level: 1, name: "Recipe site: dinner rush" })).toBeTruthy();
    expect(screen.getByText(/Every evening at 7, 6,000 people a second open recipes/)).toBeTruthy();
    expect(screen.getByRole("list", { name: "Goals" }).textContent).toBe("Serve every request (6,300 a second)p99 under 50 msAt most 8 machines");
    expect(boxes()).toEqual(["users", "app", "db"]);
    expect(box("users").querySelector(".lab-sub")!.textContent).toBe("6,300 a second");
    pick("users");
    expect(screen.getByRole("region", { name: "Users" }).textContent).toContain("This challenge: 6,000 reads and 300 writes a second.");
    expect(screen.getByRole("link", { name: "Design Lab" }).getAttribute("href")).toBe("/lab");
  });

  it("running the starting design reports the overload, word for word", async () => {
    view();
    await loaded();
    run();
    expect(status()).toContain("✗ Serves 1,600 of 6,300 a second");
    expect(status()).toContain("✗ p99: climbs without end");
    expect(status()).toContain("✓ 2 machines");
    expect(status()).toContain("Overloaded: App server, 394% busy. Its line grows without end, so requests time out.");
    expect(box("app").querySelector(".lab-busy")!.textContent).toBe("Overloaded: 394% busy");
    expect(screen.queryByText("Passed ✓")).toBeNull();
  });

  it("says why a design can't run instead of showing results", async () => {
    view();
    await loaded();
    pick("users");
    sendTo("App server");
    run();
    expect(status()).toBe("Users need a way in: connect them to a load balancer or an app server.");
  });

  it("building the reference through the panel and running it passes, and shows the lesson's design with its lessons", async () => {
    view();
    await loaded();
    buildReference();
    run();
    expect(status()).toContain("✓ Serves 6,300 of 6,300 a second");
    expect(status()).toMatch(/✓ p99: \d+ ms/);
    expect(status()).toContain("✓ 8 machines");
    expect(status()).toContain("Busiest: App server, 79% busy.");
    const passed = screen.getByRole("region", { name: "Passed ✓" });
    expect(within(passed).getByRole("group", { name: "The lesson's design" }).querySelectorAll(".lab-box")).toHaveLength(5);
    expect(within(passed).getByRole("link", { name: "Survive the flash sale" }).getAttribute("href")).toBe("/system-design/caching");
    expect(within(passed).getByRole("link", { name: "Back to Design Lab" }).getAttribute("href")).toBe("/lab");
  });

  it("explains a near-full part and app servers with no load balancer", async () => {
    view();
    await loaded();
    add("Load balancer");
    pick("users");
    sendTo("Load balancer");
    pick("lb");
    sendTo("App server");
    add("Cache");
    pick("app");
    sendTo("Cache");
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: "More app servers" }));
    run();
    expect(status()).toContain("Busiest: App server, 98% busy.");
    expect(status()).toContain("Near full, requests wait in line, so p99 climbs (Queueing lesson)");
    pick("users");
    sendTo("App server");
    run();
    expect(status()).toContain("Without a load balancer, every request lands on one app server; the other 3 sit idle.");
  });

  it("clears the results when the design changes after a run", async () => {
    view();
    await loaded();
    run();
    expect(status()).toContain("Overloaded");
    pick("app");
    fireEvent.click(screen.getByRole("button", { name: "More app servers" }));
    expect(status()).toBe("Changed since the last run");
    expect(box("app").querySelector(".lab-busy")).toBeNull();
  });

  it("clears the results and stops the dots when a part is removed during the run", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    try {
      view(store, { reducedMotion: false });
      // Runs wait for the save to load, so let it load first.
      for (let i = 0; i < 100 && !document.querySelector(".lab-ready"); i++) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(10);
        });
      }
      expect(document.querySelector(".lab-ready")).toBeTruthy();
      run();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(900);
      });
      expect(document.querySelectorAll(".lab-dot").length).toBeGreaterThan(0);
      expect(screen.getByText("Dots show where requests go; the numbers come from the model.")).toBeTruthy();
      pick("db");
      fireEvent.click(screen.getByRole("button", { name: "Remove" }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(document.querySelectorAll(".lab-dot")).toHaveLength(0);
      expect(status()).toBe("Changed since the last run");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the design and the pass across a reload of the page", async () => {
    const first = view();
    await loaded();
    buildReference();
    run();
    await waitFor(async () => expect(((await store.getPref<{ passed: boolean } | null>(labKey("recipe-rush"), null)) ?? { passed: false }).passed).toBe(true));
    first.unmount();
    view();
    await waitFor(() => expect(mine().querySelector('.lab-box[data-part="cache"]')).toBeTruthy());
    expect(box("app").textContent).toContain("×5");
    expect(screen.getByRole("region", { name: "Passed ✓" })).toBeTruthy();
  });

  it("falls back to the starting design when the saved one no longer fits, keeping the pass", async () => {
    await store.setPref(labKey("recipe-rush"), { design: { parts: [{ id: "q", kind: "queue" }], links: [] }, passed: true, touched: true });
    view();
    await loaded();
    expect(boxes()).toEqual(["users", "app", "db"]);
    expect(screen.getByRole("region", { name: "Passed ✓" })).toBeTruthy();
  });

  it("starts over only after the inline confirm, and keeps the pass", async () => {
    await store.setPref(labKey("recipe-rush"), { design: addPart(recipeRush.start, "cache"), passed: true, touched: true });
    view();
    await waitFor(() => expect(mine().querySelector('.lab-box[data-part="cache"]')).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    expect(screen.getByText("Start over? Your design goes back to the starting one.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep my design" }));
    expect(box("cache")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    fireEvent.click(within(document.querySelector<HTMLElement>(".lab-confirm")!).getByRole("button", { name: "Start over" }));
    expect(mine().querySelector('.lab-box[data-part="cache"]')).toBeNull();
    expect(screen.getByRole("region", { name: "Passed ✓" })).toBeTruthy();
  });

  it("says the design won't be kept when storage is blocked", async () => {
    view(openStore(null));
    await loaded();
    expect(screen.getByText("Your design won't be kept in this browser.")).toBeTruthy();
  });

  it("shows no dots with reduced motion", async () => {
    view(store, { reducedMotion: true });
    await loaded();
    run();
    await new Promise((r) => setTimeout(r, 80));
    expect(document.querySelectorAll(".lab-dot")).toHaveLength(0);
    expect(screen.queryByText("Dots show where requests go; the numbers come from the model.")).toBeNull();
  });

  it("explains how the numbers work, with every part's capacity and source", async () => {
    view();
    await loaded();
    const how = screen.getByText("How the numbers work").closest("details")!;
    expect(how.textContent).toContain("App server: about 1,600 requests a second per machine, working on 8 at once, 5 ms each on average. Scaling lesson: 200 requests a second per core, on 8-core machines.");
    expect(how.textContent).toContain("20,000 requests");
  });

  it("names an overloaded app server plainly when the database has replicas, and gives other boxes their own load", async () => {
    await store.setPref(labKey("recipe-rush"), { design: setMachines(recipeRush.start, "db", 2), passed: false, touched: true });
    view();
    await waitFor(() => expect(box("db").textContent).toContain("×2"));
    run();
    expect(status()).toContain("Overloaded: App server, 394% busy.");
    expect(box("app").querySelector(".lab-busy")!.textContent).toBe("Overloaded: 394% busy");
  });

  it("ignores edits and runs until the save has loaded, then takes them", async () => {
    const saved = addPart(recipeRush.start, "lb");
    await store.setPref(labKey("recipe-rush"), { design: saved, passed: true, touched: true });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    // The read starts at once, as the page's does, but its answer arrives late.
    const slow: Store = {
      ...store,
      getPref: <T,>(key: string, fallback: T) => {
        const read = store.getPref(key, fallback);
        return gate.then(() => read);
      },
    };
    view(slow);
    expect(document.querySelector(".lab-work")!.hasAttribute("inert")).toBe(true);
    add("Cache");
    run();
    expect(box("cache")).toBeNull();
    release();
    await loaded();
    expect(document.querySelector(".lab-work")!.hasAttribute("inert")).toBe(false);
    expect(boxes().sort()).toEqual(["app", "db", "lb", "users"]);
    expect(status()).toBe("");
    expect(screen.getByRole("region", { name: "Passed ✓" })).toBeTruthy();
    expect((await store.getPref<{ design: unknown } | null>(labKey("recipe-rush"), null))!.design).toEqual(saved);
    add("Cache");
    expect(box("cache")).toBeTruthy();
  });

  it("takes edits once loaded even when nothing can be kept", async () => {
    const closed: Store = { ...store, available: async () => false };
    view(closed);
    await loaded();
    expect(screen.getByText("Your design won't be kept in this browser.")).toBeTruthy();
    add("Cache");
    expect(box("cache")).toBeTruthy();
  });

  it("drops a leftover copy when the page comes back from the back-forward cache with nothing waiting", async () => {
    localStorage.clear();
    view();
    await loaded();
    localStorage.setItem("lab-stash:recipe-rush", JSON.stringify({ design: recipeRush.start, passed: false, touched: true }));
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    expect(localStorage.getItem("lab-stash:recipe-rush")).toBeNull();
  });

  it("drops the leftover copy when the page comes back from the back-forward cache, but keeps a save still waiting", async () => {
    localStorage.clear();
    let finish!: () => void;
    const held: Store = { ...store, setPref: (k, v) => new Promise<void>((r) => (finish = () => void store.setPref(k, v).then(r))) };
    view(held);
    await loaded();
    pick("app");
    fireEvent.keyDown(box("app"), { key: "ArrowDown" });
    window.dispatchEvent(new Event("pagehide"));
    expect(localStorage.getItem("lab-stash:recipe-rush")).not.toBeNull();
    const back = Object.assign(new Event("pageshow"), { persisted: true });
    window.dispatchEvent(back);
    // The write is still on its way: the copy stays until it lands.
    expect(localStorage.getItem("lab-stash:recipe-rush")).not.toBeNull();
    await act(async () => finish());
    await waitFor(() => expect(localStorage.getItem("lab-stash:recipe-rush")).toBeNull());
  });

  it("keeps the results region in place before the first run, so the first results are announced", async () => {
    view();
    await loaded();
    expect(screen.getByRole("status").textContent).toBe("");
    const css = readFileSync(join(__dirname, "lab.css"), "utf8");
    expect(css).not.toMatch(/\.lab-status:empty\s*\{[^}]*display:\s*none/);
  });

  it("puts keyboard focus on a part just added, and back on its palette button once removed", async () => {
    view();
    await loaded();
    const lbButton = within(screen.getByRole("group", { name: "Add a part" })).getByRole("button", { name: "Load balancer" });
    lbButton.focus();
    fireEvent.click(lbButton);
    await waitFor(() => expect(document.activeElement).toBe(box("lb")));
    pick("lb");
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(document.activeElement).toBe(within(screen.getByRole("group", { name: "Add a part" })).getByRole("button", { name: "Load balancer" })));
  });

  it("labels how many requests each machine works on at once, and which of those are the Lab's assumptions", async () => {
    view();
    await loaded();
    const how = screen.getByText("How the numbers work").closest("details")!;
    expect(how.textContent).toContain("Load balancer: about 50,000 requests a second per machine, working on 16 at once, 0.32 ms each on average. Components: under 1 ms added. The 50,000 a second and 16 at once are assumed for the Lab.");
    expect(how.textContent).toContain("App server: about 1,600 requests a second per machine, working on 8 at once, 5 ms each on average.");
    expect(how.textContent).toContain("The 10 at once is assumed for the Lab.");
  });

  it("shows each challenge's goals in the spec's order", async () => {
    const goals = () => [...screen.getByRole("list", { name: "Goals" }).querySelectorAll("li")].map((li) => li.textContent);
    const a = viewOf(paymentsFailover);
    await loaded();
    expect(goals()).toEqual(["Serve every request (3,600 a second)", "p99 under 35 ms", "Works with any one machine down", "At most 8 machines"]);
    a.unmount();
    viewOf(walletFresh);
    await loaded();
    expect(goals()).toEqual(["Serve every request (8,000 a second)", "p99 under 35 ms", "Every read is fresh", "At most 9 machines"]);
  });

  it("reports the first part that breaks with one machine down, word for word", async () => {
    viewOf(paymentsFailover);
    await loaded();
    add("Load balancer");
    pick("users");
    sendTo("Load balancer");
    pick("lb");
    sendTo("App server");
    pick("app");
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByRole("button", { name: "More app servers" }));
    run();
    expect(status()).toContain("✓ Serves 3,600 of 3,600 a second");
    expect(status()).toContain("✗ With the only load balancer down: users can't get in.");
    expect(status()).toContain("✓ 5 machines");
  });

  it("reports stale reads from a cache, word for word", async () => {
    viewOf(walletFresh);
    await loaded();
    add("Cache");
    pick("app");
    sendTo("Cache");
    run();
    expect(status()).toContain("✗ Some reads come from a cache, which can be a moment behind");
  });

  it("passes the tracking challenge after adding shards through the panel", async () => {
    viewOf(deliveryTracking);
    await loaded();
    add("Load balancer");
    pick("users");
    sendTo("Load balancer");
    pick("lb");
    sendTo("App server");
    pick("app");
    for (let i = 0; i < 8; i++) fireEvent.click(screen.getByRole("button", { name: "More app servers" }));
    pick("db");
    fireEvent.click(screen.getByRole("button", { name: "More shards" }));
    fireEvent.click(screen.getByRole("button", { name: "More shards" }));
    run();
    expect(status()).toContain("✓ 13 machines");
    expect(screen.getByRole("region", { name: "Passed ✓" })).toBeTruthy();
  });

  it("explains shards, one machine down and fresh reads under How the numbers work", async () => {
    const how = () => screen.getByText("How the numbers work").closest("details")!.textContent!;
    const a = viewOf(paymentsFailover);
    await loaded();
    expect(how()).toContain("A database can be split into shards");
    expect(how()).toContain("Works with any one machine down: the Lab runs your design again");
    expect(how()).not.toContain("Every read is fresh:");
    a.unmount();
    viewOf(walletFresh);
    await loaded();
    expect(how()).toContain("Every read is fresh: a cache and a read replica can both be a moment behind the primary");
    expect(how()).not.toContain("Works with any one machine down:");
  });

  it("says a challenge with no writes has reads only", async () => {
    viewOf({ ...walletFresh, traffic: { reads: 6000, writes: 0, hitRate: 0 } });
    await loaded();
    pick("users");
    expect(screen.getByRole("region", { name: "Users" }).textContent).toContain("This challenge: 6,000 reads a second.");
  });

  it("enables Start over after only moving a box, and clears a refused link's message", async () => {
    view();
    await loaded();
    const startOver = () => screen.getByRole("button", { name: "Start over" }) as HTMLButtonElement;
    expect(startOver().disabled).toBe(true);
    pick("app");
    fireEvent.keyDown(box("app"), { key: "ArrowRight" });
    expect(startOver().disabled).toBe(false);
    add("Cache");
    add("Load balancer");
    document.elementFromPoint ??= () => null;
    const spy = vi.spyOn(document, "elementFromPoint").mockReturnValue(box("lb"));
    const handle = mine().querySelector<HTMLElement>('.lab-handle[data-handle="cache"]')!;
    act(() => {
      fireEvent.pointerDown(handle, { pointerId: 1, clientX: 1, clientY: 1, button: 0 });
      fireEvent.pointerUp(handle, { pointerId: 1, clientX: 1, clientY: 1 });
    });
    spy.mockRestore();
    expect(screen.getByText("A cache can't send to a load balancer.")).toBeTruthy();
    fireEvent.click(startOver());
    fireEvent.click(within(document.querySelector<HTMLElement>(".lab-confirm")!).getByRole("button", { name: "Start over" }));
    expect(screen.queryByText("A cache can't send to a load balancer.")).toBeNull();
  });

  /** A store that counts the Lab's saves. */
  const counting = () => {
    const writes: unknown[] = [];
    const s: Store = {
      ...store,
      setPref: (key: string, value: unknown) => {
        if (key === labKey("recipe-rush")) writes.push(value);
        return store.setPref(key, value);
      },
    };
    return { s, writes };
  };

  it("saves a keyboard move at once", async () => {
    const { s, writes } = counting();
    view(s);
    await loaded();
    pick("app");
    fireEvent.keyDown(box("app"), { key: "ArrowDown" });
    expect(writes).toHaveLength(1);
    expect((writes[0] as { design: { parts: { id: string; y: number }[] } }).design.parts.find((p) => p.id === "app")!.y).toBe(recipeRush.start.parts.find((p) => p.id === "app")!.y + 10);
  });

  it("saves a drag once, when it ends, and a drag in progress when the page is left", async () => {
    const { s, writes } = counting();
    const page = view(s);
    await loaded();
    const app = box("app");
    act(() => {
      fireEvent.pointerDown(app, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
      for (let i = 1; i <= 5; i++) fireEvent.pointerMove(app, { pointerId: 1, clientX: 100, clientY: 100 + i * 10 });
    });
    expect(writes).toHaveLength(0);
    act(() => {
      fireEvent.pointerUp(app, { pointerId: 1, clientX: 100, clientY: 150 });
    });
    expect(writes).toHaveLength(1);
    act(() => {
      fireEvent.pointerDown(box("app"), { pointerId: 2, clientX: 100, clientY: 150, button: 0 });
      fireEvent.pointerMove(box("app"), { pointerId: 2, clientX: 100, clientY: 170 });
    });
    expect(writes).toHaveLength(1);
    page.unmount();
    expect(writes).toHaveLength(2);
  });

  it("offers no shards on Recipe rush, and keeps none from an old save", async () => {
    await store.setPref(labKey("recipe-rush"), { design: { ...recipeRush.start, parts: recipeRush.start.parts.map((p) => (p.kind === "db" ? { ...p, shards: 2 } : p)) }, passed: false, touched: true });
    view();
    await loaded();
    pick("db");
    expect(screen.queryByRole("button", { name: "More shards" })).toBeNull();
    expect(box("db").querySelector(".lab-sub")).toBeNull();
  });

  it("names the read replicas, not every database machine, in the lesson's design summary", async () => {
    await store.setPref(labKey("payments-failover"), { design: paymentsFailover.start, passed: true, touched: true });
    viewOf(paymentsFailover);
    await loaded();
    expect(screen.getByRole("region", { name: "Passed ✓" }).textContent).toMatch(/with (app servers \d+%|read replicas \d+%) busy/);
    expect(screen.getByRole("region", { name: "Passed ✓" }).textContent).not.toContain("database machines");
  });

  it("keeps a change whose save hasn't finished when the page is left, through a reload", async () => {
    // A save that never finishes, as when a reload throws the page away mid-write.
    const stuck: Store = { ...store, setPref: () => new Promise<void>(() => {}) };
    localStorage.clear();
    const page = view(stuck);
    await loaded();
    pick("app");
    fireEvent.keyDown(box("app"), { key: "ArrowDown" });
    window.dispatchEvent(new Event("pagehide"));
    page.unmount();
    view(store);
    await waitFor(() => expect(box("app").style.top).toBe(`${recipeRush.start.parts.find((p) => p.id === "app")!.y + 10}px`));
    // The kept copy is used once and then lives in the store like any save.
    await waitFor(async () => expect(((await store.getPref<{ design: { parts: { id: string; y: number }[] } } | null>(labKey("recipe-rush"), null))?.design.parts.find((p) => p.id === "app")?.y)).toBe(recipeRush.start.parts.find((p) => p.id === "app")!.y + 10));
    expect(localStorage.length).toBe(0);
  });

  const goals = () => [...screen.getByRole("list", { name: "Goals" }).querySelectorAll("li")].map((li) => li.textContent);
  const more = (name: string, n: number) => {
    for (let i = 0; i < n; i++) fireEvent.click(screen.getByRole("button", { name: `More ${name}` }));
  };
  /** Users → load balancer → app servers, built through the palette and the panel. */
  const balance = () => {
    add("Load balancer");
    pick("users");
    sendTo("Load balancer");
    pick("lb");
    sendTo("App server");
  };

  it("shows the new goal pills in the spec's order", async () => {
    const a = viewOf(orderEmails);
    await loaded();
    expect(goals()).toEqual(["Serve every request (3,000 a second)", "p99 under 35 ms", "Send every email (500 a second)", "At most 9 machines"]);
    a.unmount();
    const b = viewOf(apiFlood);
    await loaded();
    expect(goals()).toEqual(["Serve every normal request (2,400 a second)", "p99 under 35 ms", "At most 5 machines"]);
    b.unmount();
    viewOf(partnerBreaker);
    await loaded();
    expect(goals()).toEqual(["Answer every request (3,000 a second)", "p99 under 35 ms", "At most 5 machines"]);
  });

  it("reports workers falling behind, word for word", async () => {
    const two: LabDesign = { ...orderEmails.reference, parts: orderEmails.reference.parts.map((p) => (p.kind === "workers" ? { ...p, machines: 2 } : p)) };
    await store.setPref(labKey("order-emails"), { design: two, passed: false, touched: true });
    viewOf(orderEmails);
    await waitFor(() => expect(box("workers")).toBeTruthy());
    run();
    expect(status()).toContain("✓ Serves 3,000 of 3,000 a second");
    expect(status()).toContain("✗ Workers fall behind: 125% busy, so the queue grows without end");
    expect(status()).toContain("Overloaded: Workers, 125% busy. Emails pile up in the queue faster than workers can send them.");
    expect(status()).not.toContain("requests time out");
    expect(screen.queryByRole("region", { name: "Passed ✓" })).toBeNull();
  });

  it("reports the flood: normal requests served and what the flooding client got", async () => {
    await store.setPref(labKey("api-flood"), { design: apiFlood.reference, passed: false, touched: true });
    const a = viewOf(apiFlood);
    await waitFor(() => expect(box("gateway")).toBeTruthy());
    run();
    expect(status()).toContain("✓ Serves 2,400 of 2,400 normal requests a second");
    expect(status()).toContain("The flooding client got 100 a second; 19,900 a second were refused.");
    expect(screen.getByRole("region", { name: "Passed ✓" })).toBeTruthy();
    a.unmount();
    await store.setPref(labKey("api-flood"), { design: setLimit(apiFlood.reference, "gateway", false), passed: false, touched: true });
    viewOf(apiFlood);
    await waitFor(() => expect(box("gateway")).toBeTruthy());
    run();
    expect(status()).toContain("The flooding client's 20,000 a second all reached the app servers.");
    expect(status()).toMatch(/✗ Serves [\d,]+ of 2,400 normal requests a second/);
  });

  it("answers checkouts with the fallback once the breaker is on, and passes", async () => {
    viewOf(partnerBreaker);
    await loaded();
    balance();
    pick("app");
    more("app servers", 2);
    run();
    expect(status()).toMatch(/✗ Answers [\d,]+ of 3,000 a second(?! \()/);
    expect(status()).not.toContain("with the fallback");
    fireEvent.click(screen.getByRole("button", { name: "Circuit breaker on calls to the payment partner" }));
    run();
    expect(status()).toContain("✓ Answers 3,000 of 3,000 a second (500 with the fallback)");
    expect(screen.getByRole("region", { name: "Passed ✓" })).toBeTruthy();
  });

  it("passes Order confirmations with a queue and workers built through the panel", async () => {
    viewOf(orderEmails);
    await loaded();
    balance();
    pick("app");
    more("app servers", 2);
    add("Message queue");
    pick("app");
    sendTo("Message queue");
    add("Workers");
    pick("queue");
    sendTo("Workers");
    pick("workers");
    more("worker machines", 2);
    run();
    expect(status()).toContain("✓ Every email is sent (500 a second)");
    expect(status()).toContain("✓ 9 machines");
    const passed = screen.getByRole("region", { name: "Passed ✓" });
    expect(passed.textContent).toMatch(/The lesson's design: \d+ ms p99 on 9 machines, with worker machines 83% busy\./);
  });

  it("explains only the parts the challenge offers, with the mixed-work, limit, breaker and job paragraphs where they apply", async () => {
    const how = () => screen.getByText("How the numbers work").closest("details")!;
    const items = () => [...how().querySelectorAll("li")].map((li) => li.textContent!.split(":")[0]);
    const a = viewOf(orderEmails);
    await loaded();
    expect(items()).toEqual(["Load balancer", "App server", "Database", "Message queue", "Workers"]);
    expect(how().textContent).toContain("Workers: about 200 emails a second per machine, working on 8 at once, 40 ms each on average.");
    expect(how().textContent).toContain("Jobs:");
    expect(how().textContent).toContain("an approximation");
    expect(how().textContent).not.toContain("Rate limit:");
    a.unmount();
    const b = viewOf(apiFlood);
    await loaded();
    expect(items()).toEqual(["Load balancer", "API gateway", "App server", "Database"]);
    expect(how().textContent).toContain("API gateway: about 20,000 requests a second per machine, working on 16 at once, 0.8 ms each on average.");
    expect(how().textContent).toContain("Rate limit:");
    expect(how().textContent).not.toContain("an approximation");
    b.unmount();
    const c = viewOf(partnerBreaker);
    await loaded();
    expect(items()).toEqual(["Load balancer", "App server", "Database", "Payment partner"]);
    expect(how().textContent).toContain("Circuit breaker:");
    expect(how().textContent).toContain("an approximation");
    c.unmount();
    viewOf(recipeRush);
    await loaded();
    expect(items()).toEqual(["Load balancer", "App server", "Cache", "Database"]);
    expect(how().textContent).not.toContain("Jobs:");
    expect(how().textContent).not.toContain("Circuit breaker:");
  });

  it("says not every email is sent while orders fail, even with the workers keeping up", async () => {
    const noBalancer: LabDesign = { ...orderEmails.reference, parts: orderEmails.reference.parts.filter((p) => p.kind !== "lb").map((p) => (p.kind === "app" ? { ...p, machines: 1 } : p)), links: [{ from: "users", to: "app" }, ...orderEmails.reference.links.filter((l) => l.from !== "users" && l.from !== "lb")] };
    await store.setPref(labKey("order-emails"), { design: noBalancer, passed: false, touched: true });
    viewOf(orderEmails);
    await waitFor(() => expect(box("workers")).toBeTruthy());
    run();
    expect(status()).toContain("✗ Not every email is sent: some orders fail");
    expect(status()).not.toContain("✓ Every email");
  });

  it("reports what one overloaded gateway lets through of the flood", async () => {
    const one: LabDesign = { ...apiFlood.reference, parts: apiFlood.reference.parts.map((p) => (p.kind === "gateway" ? { ...p, machines: 1 } : p)) };
    await store.setPref(labKey("api-flood"), { design: setLimit(one, "gateway", false), passed: false, touched: true });
    viewOf(apiFlood);
    await waitFor(() => expect(box("gateway")).toBeTruthy());
    run();
    expect(status()).toContain("The flooding client got 17,857 a second; 2,143 a second were refused.");
    expect(status()).not.toContain("all reached the app servers");
  });

  it("offers \"Try it in free build\" after a pass, carrying the design and the challenge's traffic", async () => {
    const a = viewOf(apiFlood);
    await loaded();
    expect(screen.queryByRole("link", { name: "Try it in free build" })).toBeNull();
    a.unmount();
    await store.setPref(labKey("api-flood"), { design: apiFlood.reference, passed: true, touched: true });
    viewOf(apiFlood);
    await waitFor(() => expect(screen.getByRole("link", { name: "Try it in free build" })).toBeTruthy());
    const href = screen.getByRole("link", { name: "Try it in free build" }).getAttribute("href")!;
    expect(href.startsWith("/lab/build#v1~")).toBe(true);
    expect(decodeShare(href.slice(href.indexOf("#")))).toEqual({ design: apiFlood.reference, traffic: apiFlood.traffic });
  });
});
