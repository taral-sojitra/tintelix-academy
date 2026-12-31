// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { evaluate, partnerBreaker } from "@tintelix/content/lab";
import { addPart, setMachines, toggleLink } from "./design";
import { FREE_START, FREE_TRAFFIC, READS, type FreeState } from "./free";
import { Results, summaryLine } from "./Results";
import { TrafficPanel } from "./TrafficPanel";

let latest: FreeState;
function Harness({ initial = { design: FREE_START, traffic: FREE_TRAFFIC } }: { initial?: FreeState }) {
  const [state, setState] = useState(initial);
  latest = state;
  return <TrafficPanel state={state} onChange={setState} />;
}
const slider = (name: string) => screen.getByRole("slider", { name }) as HTMLInputElement;
const move = (name: string, index: number) => fireEvent.change(slider(name), { target: { value: String(index) } });
const toggle = (name: string) => screen.getByRole("button", { name });

afterEach(cleanup);

describe("the traffic panel", () => {
  it("shows each setting's value and changes it by the spec's steps", () => {
    render(<Harness />);
    expect(slider("Reads a second").getAttribute("aria-valuetext")).toBe("2,000 a second");
    expect(slider("Reads a second").max).toBe(String(READS.length - 1));
    move("Reads a second", READS.indexOf(2000) + 1);
    expect(latest.traffic.reads).toBe(2500);
    expect(slider("Reads a second").getAttribute("aria-valuetext")).toBe("2,500 a second");
    expect(screen.getByText("2,500 a second")).toBeTruthy();
    move("Writes a second", 0);
    expect(latest.traffic.writes).toBe(0);
    expect(slider("Cache hit rate").getAttribute("aria-valuetext")).toBe("80%");
    move("Cache hit rate", 18);
    expect(latest.traffic.hitRate).toBe(0.9);
    expect(READS).toEqual([100, 200, 300, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 8000, 10000, 15000, 20000, 30000, 50000]);
  });

  it("keeps a value that isn't in a list", () => {
    render(<Harness initial={{ design: FREE_START, traffic: { reads: 600, writes: 600, hitRate: 0.33 } }} />);
    expect(slider("Reads a second").getAttribute("aria-valuetext")).toBe("600 a second");
    expect(slider("Reads a second").max).toBe(String(READS.length));
    expect(slider("Cache hit rate").getAttribute("aria-valuetext")).toBe("33%");
    move("Reads a second", Number(slider("Reads a second").value) + 1);
    expect(latest.traffic.reads).toBe(750);
  });

  it("turns each extra on with its starting value and off again", () => {
    render(<Harness />);
    expect(screen.queryByRole("slider", { name: "Each email takes" })).toBeNull();
    fireEvent.click(toggle("Every write sends an email"));
    expect(toggle("Every write sends an email").getAttribute("aria-pressed")).toBe("true");
    expect(latest.traffic.job).toEqual({ ms: 40, noun: "email" });
    expect(slider("Each email takes").getAttribute("aria-valuetext")).toBe("40 ms");
    move("Each email takes", 0);
    expect(latest.traffic.job).toEqual({ ms: 5, noun: "email" });
    fireEvent.click(toggle("One client floods it"));
    expect(latest.traffic.flood).toBe(20000);
    expect(slider("The flooding client sends").getAttribute("aria-valuetext")).toBe("20,000 a second");
    fireEvent.click(toggle("Every write sends an email"));
    fireEvent.click(toggle("One client floods it"));
    expect(latest.traffic).toEqual(FREE_TRAFFIC);
    expect(screen.queryByRole("slider", { name: "Each email takes" })).toBeNull();
  });

  it("puts the partner on the canvas and takes it away", () => {
    render(<Harness />);
    fireEvent.click(toggle("Writes call a payment partner"));
    expect(latest.traffic.partner).toEqual({ slowMs: 2000 });
    expect(slider("The partner takes").getAttribute("aria-valuetext")).toBe("2,000 ms");
    expect(latest.design.parts.some((p) => p.kind === "partner")).toBe(true);
    expect(latest.design.links).toContainEqual({ from: "app", to: "partner" });
    fireEvent.click(toggle("Writes call a payment partner"));
    expect(latest.traffic.partner).toBeUndefined();
    expect(latest.design).toEqual(FREE_START);
  });
});

describe("free results", () => {
  const working = setMachines(toggleLink(toggleLink(addPart(FREE_START, "lb"), "users", "lb"), "lb", "app"), "app", 2);

  it("shows the measurements without marks when there are no goals", () => {
    const r = evaluate(working, FREE_TRAFFIC);
    render(<Results traffic={FREE_TRAFFIC} design={working} result={r} />);
    const items = [...document.querySelectorAll(".lab-goal-results li")].map((li) => li.textContent);
    expect(items).toEqual(["Serves 2,200 of 2,200 a second", `p99: ${r.ok && r.p99} ms`, "4 machines"]);
    expect(document.querySelector(".lab-goal-results")!.textContent).not.toMatch(/[✓✗]/);
    cleanup();
    const emails = { ...FREE_TRAFFIC, job: { ms: 40, noun: "email" } };
    render(<Results traffic={emails} design={setMachines(working, "app", 4)} result={evaluate(setMachines(working, "app", 4), emails)} />);
    expect(document.querySelector(".lab-goal-results")!.textContent).toContain("Every email is sent (200 a second)");
  });

  it("sums up served, p99 and machines in one line", () => {
    const r = evaluate(working, FREE_TRAFFIC);
    expect(summaryLine(r, FREE_TRAFFIC)).toBe(`Serves 2,200 of 2,200 a second, p99 ${r.ok && r.p99} ms, 4 machines`);
    expect(summaryLine(evaluate(FREE_START, FREE_TRAFFIC), FREE_TRAFFIC)).toMatch(/^Serves [\d,]+ of 2,200 a second, p99 climbs without end, 2 machines$/);
    const broken = evaluate({ ...FREE_START, links: [] }, FREE_TRAFFIC);
    expect(summaryLine(broken, FREE_TRAFFIC)).toBe("Users need a way in: connect them to a load balancer or an app server.");
  });

  it("counts the fallback when the flood and the partner are both on", () => {
    const t = { ...partnerBreaker.traffic, flood: 1000 };
    const r = evaluate(partnerBreaker.reference, t);
    render(<Results traffic={t} design={partnerBreaker.reference} result={r} />);
    expect(document.querySelector(".lab-goal-results li")!.textContent).toBe("Answers 3,000 of 3,000 normal requests a second (500 with the fallback)");
    expect(summaryLine(r, t).startsWith("Answers 3,000 of 3,000 normal requests a second (500 with the fallback), p99")).toBe(true);
  });
});
