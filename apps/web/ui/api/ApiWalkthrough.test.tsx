// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { direct } from "@tintelix/api";
import { getApiLesson } from "@tintelix/content";
import { ApiReference } from "./ApiReference";
import { ApiWalkthrough } from "./ApiWalkthrough";

const lesson = getApiLesson("what-is-an-api")!;
const title = () => screen.getByRole("heading", { level: 3 }).textContent;
const panel = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-panel='${name}']`)!;

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("ApiWalkthrough", () => {
  it("reports the step it's on once opened, and each step moved to", async () => {
    const seen: number[] = [];
    render(<ApiWalkthrough lesson={lesson} send={direct} onStep={(i) => seen.push(i)} />);
    await waitFor(() => expect(seen).toContain(0));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(seen).toContain(2));
    expect(seen.filter((i, n) => seen.indexOf(i) === n)).toEqual([0, 1, 2]);
  });

  it("opens on the endpoint list for a concept step", () => {
    const { container } = render(<ApiWalkthrough lesson={lesson} send={direct} />);
    expect(screen.getByText("Step 1 of 8")).toBeTruthy();
    expect(container.querySelector(".walk-tag")!.textContent).toBe("Concept");
    expect(panel(container, "api").textContent).toContain("/v1/customers/{id}/orders");
    expect(container.querySelector("[data-panel='response']")).toBeNull();
  });

  it("sends a step's request and shows the reply and the page it becomes", async () => {
    const { container } = render(<ApiWalkthrough lesson={lesson} send={direct} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(title()).toBe("Ask for the products");
    expect(container.querySelector(".walk-tag")!.textContent).toBe("Request");
    expect(container.querySelector(".walk-req")!.textContent).toBe("GET /v1/products");
    await waitFor(() => expect(panel(container, "response").querySelector(".api-status")!.textContent).toBe("200 OK"));
    expect(panel(container, "request").textContent).toContain("GET /sandbox/api/v1/products HTTP/1.1");
    expect(panel(container, "request").textContent).toContain("Network tab");
    expect(container.querySelectorAll(".app-card")).toHaveLength(12);
    expect(container.querySelector(".app-more")!.textContent).toBe("and 3 more");
  });

  it("doesn't point at the Network tab for a request answered in the page", async () => {
    const cors = { ...lesson, walk: lesson.walk.map((s, i) => (i === 1 ? { ...s, request: "GET /v1/products\nOrigin: https://quiz.example" } : s)) };
    const { container } = render(<ApiWalkthrough lesson={cors} send={direct} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(panel(container, "response").querySelector(".api-status")!.textContent).toBe("200 OK"));
    expect(panel(container, "request").textContent).toContain("answered inside the page");
    expect(panel(container, "request").textContent).not.toContain("Open your browser's Network tab");
  });

  it("shows a recorded exchange, marked as recorded, with no App panel", async () => {
    const recorded = {
      ...lesson,
      walk: lesson.walk.map((s, i) =>
        i === 1
          ? { id: "sign-in", tag: "request" as const, title: "The sign-in page", body: "b", summary: "s", recorded: { request: "GET https://auth.tintelix.app/authorize?client_id=shop-android", response: "HTTP/1.1 302 Found\nLocation: https://shop.tintelix.app/callback?code=QzX4mT8vK2pL\n", note: "this part happens between the browser and the sign-in server, outside the sandbox." } }
          : s,
      ),
    };
    const { container } = render(<ApiWalkthrough lesson={recorded} send={direct} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(panel(container, "response").querySelector(".api-status")!.textContent).toBe("302 Found"));
    expect(container.querySelector(".walk-req")!.textContent).toBe("GET https://auth.tintelix.app/authorize?client_id=shop-android");
    expect(panel(container, "response").textContent).toContain("https://shop.tintelix.app/callback?code=QzX4mT8vK2pL");
    expect(panel(container, "request").textContent).toContain("Recorded: this part happens between the browser and the sign-in server, outside the sandbox.");
    expect(panel(container, "app")).toBeNull();
  });

  it("says why a recording is shown, in the step's own words, or plainly when it gives none", async () => {
    const step = (note?: string) => ({ id: "wire", tag: "pattern" as const, title: "On the wire", body: "b", summary: "s", recorded: { request: "POST /x.Y/Z HTTP/2", response: "HTTP/2 200\n\n00", ...(note ? { note } : {}) } });
    for (const [note, shown] of [
      ["the sandbox speaks Connect, not raw gRPC.", "Recorded: the sandbox speaks Connect, not raw gRPC."],
      [undefined, "Recorded: the sandbox can't make this exchange, so this one was saved."],
    ] as const) {
      const one = { ...lesson, walk: lesson.walk.map((s, i) => (i === 1 ? step(note) : s)) };
      const { container, unmount } = render(<ApiWalkthrough lesson={one} send={direct} />);
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      await waitFor(() => expect(panel(container, "response").querySelector(".api-status")!.textContent).toBe("200 OK"));
      expect(panel(container, "request").querySelector(".api-note")!.textContent).toBe(shown);
      unmount();
    }
  });

  it("shows the .proto under the endpoint list when the shop has Connect procedures", () => {
    const { container, unmount } = render(<ApiReference options={{ rpc: true }} />);
    expect(container.querySelector(".api-proto summary")!.textContent).toBe("The shop's .proto");
    expect(container.querySelector(".api-proto code")!.textContent).toContain("int32 price = 4;");
    unmount();
    expect(render(<ApiReference options={{}} />).container.querySelector(".api-proto")).toBeNull();
  });

  it("covers the reply until the prediction is answered", async () => {
    const { container } = render(<ApiWalkthrough lesson={lesson} send={direct} />);
    fireEvent.click(screen.getByRole("button", { name: "Step 4: Kabir's orders" }));
    expect(panel(container, "response").querySelector(".walk-cover")).toBeTruthy();
    expect(panel(container, "app").querySelector(".walk-cover")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "7" }));
    expect(container.querySelector(".walk-verdict")!.textContent).toContain("Right.");
    await waitFor(() => expect(panel(container, "response").textContent).toContain('"customer_id": 3'));
    expect(container.querySelectorAll(".app-list li")).toHaveLength(7);
  });

  it("shows a 404's reason and keeps the page empty", async () => {
    const { container } = render(<ApiWalkthrough lesson={lesson} send={direct} />);
    fireEvent.click(screen.getByRole("button", { name: "Step 5: Ask for what isn't there" }));
    await waitFor(() => expect(panel(container, "response").textContent).toContain("No product has id 99."));
    expect(panel(container, "response").querySelector(".api-status")!.className).toContain("st-4");
    expect(panel(container, "app").textContent).toContain("The request failed, so the page has nothing to show.");
  });

  it("moves with the arrow keys, and opens the step a ?step= link names", () => {
    window.history.replaceState(null, "", "/apis/what-is-an-api?step=books");
    render(<ApiWalkthrough lesson={lesson} send={direct} />);
    expect(title()).toBe("Ask for what the page shows");
    expect(window.location.search).toBe("");
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(title()).toBe("The list is a promise");
  });

  it("waits for the practice API before sending", () => {
    const { container } = render(<ApiWalkthrough lesson={lesson} send={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(panel(container, "response").textContent).toContain("Starting the practice API");
  });
});
