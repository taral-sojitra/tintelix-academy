// @vitest-environment jsdom
import { Component, createElement, Suspense, type ReactNode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { components, dsaCode, getApiLesson, getDsaLesson, getLesson, getLinuxLesson, getSqlLesson } from "@tintelix/content";
import type { LoadedLesson } from "@tintelix/content/lessons";
import { forgetLessonFile, LessonLoadError, lessonFile, type LessonFile } from "./lessonFile";
import { LessonFailed, LessonHost } from "./LessonHost";

vi.mock("./lessonFile", async (real) => ({ ...(await real<typeof import("./lessonFile")>()), lessonFile: vi.fn(), forgetLessonFile: vi.fn() }));
const { view } = vi.hoisted(() => ({
  view: (name: string) => (props: { lesson: { id: string }; code?: unknown; components?: unknown[] }) =>
    createElement("div", { "data-view": name, "data-lesson": props.lesson.id, "data-code": props.code ? "yes" : "no", "data-components": props.components?.length ?? "none" }),
}));
vi.mock("./LessonPlayer", () => ({ LessonPlayer: view("diagram") }));
vi.mock("../sql/SqlLessonView", () => ({ SqlLessonView: view("sql") }));
vi.mock("../api/ApiLessonView", () => ({ ApiLessonView: view("api") }));
vi.mock("../shell/ShellLessonView", () => ({ ShellLessonView: view("linux") }));
vi.mock("../dsa/DsaLessonView", () => ({ DsaLessonView: view("dsa") }));
vi.mock("./LessonWarmer", () => ({ LessonWarmer: (props: { next?: { home: string; slug: string } }) => createElement("i", { "data-warm": props.next ? `${props.next.home}/${props.next.slug}` : "none" }) }));

const file = vi.mocked(lessonFile);
function ready(value: LoadedLesson): LessonFile {
  return Object.assign(Promise.resolve(value), { status: "fulfilled" as const, value });
}
function failed(): LessonFile {
  const reason = new LessonLoadError("dsa/heaps");
  const p = Object.assign(Promise.reject(reason), { status: "rejected" as const, reason });
  p.catch(() => {});
  return p;
}

afterEach(() => file.mockReset());

describe("LessonHost", () => {
  it("renders each kind's view for a loaded lesson", () => {
    const caching = getLesson("system-design", "caching")!;
    const cases: [LoadedLesson, string][] = [
      [{ kind: "diagram", lesson: caching }, "diagram"],
      [{ kind: "sql", lesson: getSqlLesson("select")! }, "sql"],
      [{ kind: "api", lesson: getApiLesson("http-methods")! }, "api"],
      [{ kind: "linux", lesson: getLinuxLesson("chmod")! }, "linux"],
      [{ kind: "dsa", lesson: getDsaLesson("binary-search")!, code: dsaCode["binary-search"]! }, "dsa"],
    ];
    for (const [loaded, name] of cases) {
      file.mockReturnValue(ready(loaded));
      const cards = name === "diagram" ? components.filter((c) => caching.components.includes(c.id)) : [];
      const { container, unmount } = render(<LessonHost home={loaded.lesson.home} slug={loaded.lesson.slug} components={cards} />);
      const el = container.querySelector(`[data-view="${name}"]`)!;
      expect(el, name).not.toBeNull();
      expect(el.getAttribute("data-lesson")).toBe(loaded.lesson.id);
      if (name === "dsa") expect(el.getAttribute("data-code")).toBe("yes");
      if (name === "diagram") expect(el.getAttribute("data-components")).toBe(String(cards.length));
      expect(file).toHaveBeenLastCalledWith(loaded.lesson.home, loaded.lesson.slug);
      unmount();
    }
  });

  it("has no placeholder of its own: while the file loads, the page around it waits", () => {
    file.mockReturnValue(Object.assign(new Promise<LoadedLesson>(() => {}), { status: "pending" as const }));
    const { container } = render(
      <Suspense fallback={<p>outer wait</p>}>
        <LessonHost home="sql" slug="select" components={[]} next={{ home: "sql", slug: "where" }} />
      </Suspense>,
    );
    expect(screen.getByText("outer wait")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.querySelector("[data-warm]"), "nothing is fetched early until this lesson is here").toBeNull();
  });

  it("fetches the next lesson once this one is here", () => {
    file.mockReturnValue(ready({ kind: "sql", lesson: getSqlLesson("select")! }));
    const { container } = render(<LessonHost home="sql" slug="select" components={[]} next={{ home: "sql", slug: "where" }} />);
    expect(container.querySelector("[data-warm]")!.getAttribute("data-warm")).toBe("sql/where");
  });

  it("shows the error state for a load failure, and Try again loads again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    file.mockReturnValueOnce(failed()).mockReturnValueOnce(failed()).mockReturnValue(ready({ kind: "dsa", lesson: getDsaLesson("heaps")!, code: dsaCode.heaps! }));
    const { container } = render(<LessonHost home="dsa" slug="heaps" components={[]} />);
    const alert = screen.getByRole("alert");
    expect(alert.querySelector("h2")!.textContent).toBe("This lesson didn't load");
    expect(alert.textContent).toContain("Check your connection, then try again.");
    const calls = file.mock.calls.length;
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    expect(file.mock.calls.length).toBeGreaterThan(calls);
    expect(vi.mocked(forgetLessonFile)).toHaveBeenCalledWith("dsa", "heaps");
    expect(container.querySelector('[data-view="dsa"]')).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows Trying again… while a retry is on its way", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    file.mockReturnValueOnce(failed()).mockReturnValueOnce(failed()).mockReturnValue(Object.assign(new Promise<LoadedLesson>(() => {}), { status: "pending" as const }));
    render(<LessonHost home="dsa" slug="heaps" components={[]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    const busy = screen.getByRole("button", { name: "Trying again…" });
    expect(busy.hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("alert").getAttribute("aria-busy")).toBe("true");
  });

  it("keeps keyboard focus on Try again when the retry fails too", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    file.mockReturnValue(failed());
    render(<LessonHost home="dsa" slug="heaps" components={[]} />);
    const button = screen.getByRole("button", { name: "Try again" });
    button.focus();
    await act(async () => fireEvent.click(button));
    expect(screen.getByRole("alert").querySelector("h2")!.textContent).toBe("This lesson didn't load");
    expect(document.activeElement?.textContent).toBe("Try again");
  });

  it("forgets a failed file when the page leaves, so coming back downloads again", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    file.mockReturnValue(failed());
    const { unmount } = render(<LessonHost home="dsa" slug="heaps" components={[]} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    vi.mocked(forgetLessonFile).mockClear();
    unmount();
    expect(vi.mocked(forgetLessonFile)).toHaveBeenCalledWith("dsa", "heaps");
  });

  it("passes other errors up", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    class Outer extends Component<{ children: ReactNode }, { caught: string | null }> {
      override state = { caught: null as string | null };
      static getDerivedStateFromError(e: Error) {
        return { caught: e.message };
      }
      override render() {
        return this.state.caught ? <p>outer caught {this.state.caught}</p> : this.props.children;
      }
    }
    const broken = { then: () => {}, status: "fulfilled", value: null } as unknown as LessonFile;
    file.mockReturnValue(broken);
    render(
      <Outer>
        <LessonHost home="sql" slug="select" components={[]} />
      </Outer>,
    );
    expect(screen.getByText(/^outer caught/)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("LessonFailed", () => {
  it("offers Try again and Reload the page", () => {
    const retry = vi.fn();
    const reload = vi.fn();
    render(<LessonFailed onRetry={retry} onReload={reload} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.click(screen.getByRole("button", { name: "Reload the page" }));
    expect([retry.mock.calls.length, reload.mock.calls.length]).toEqual([1, 1]);
  });
});
