// @vitest-environment jsdom
import { fireEvent, render } from "@testing-library/react";
import { warmLesson } from "./lessonFile";
import { LessonWarmer } from "./LessonWarmer";

vi.mock("./lessonFile", () => ({ warmLesson: vi.fn() }));
const warm = vi.mocked(warmLesson);
type Idle = (cb: () => void, opts?: { timeout: number }) => number;
const win = window as unknown as { requestIdleCallback?: Idle; cancelIdleCallback?: (id: number) => void };

afterEach(() => {
  warm.mockReset();
  delete win.requestIdleCallback;
  delete win.cancelIdleCallback;
  vi.useRealTimers();
});

function links() {
  return render(
    <>
      <LessonWarmer />
      <a href="/sql/where">Where</a>
      <a href="/sql/where#task-x">Where, task x</a>
      <a href="https://x.y/a/b">Elsewhere</a>
      <a href="/practice">Practice</a>
      <a href="/sql/where/cheatsheet">Cheatsheet</a>
    </>,
  );
}

describe("LessonWarmer", () => {
  it("warms the next lesson when the browser is idle", () => {
    const idle = vi.fn<Idle>((cb) => {
      cb();
      return 1;
    });
    win.requestIdleCallback = idle;
    win.cancelIdleCallback = vi.fn();
    render(<LessonWarmer next={{ home: "sql", slug: "where" }} />);
    expect(idle.mock.calls[0]![1]).toEqual({ timeout: 1500 });
    expect(warm).toHaveBeenCalledWith("sql", "where");
  });

  it("warms through a timeout where there is no requestIdleCallback", () => {
    vi.useFakeTimers();
    render(<LessonWarmer next={{ home: "sql", slug: "where" }} />);
    vi.advanceTimersByTime(1499);
    expect(warm).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(warm).toHaveBeenCalledWith("sql", "where");
  });

  it("warms a lesson link on pointer or focus, once per path", () => {
    const { getByText } = links();
    fireEvent.pointerOver(getByText("Where"));
    fireEvent.focusIn(getByText("Where, task x"));
    expect(warm.mock.calls).toEqual([["sql", "where"]]);
    for (const name of ["Elsewhere", "Practice", "Cheatsheet"]) {
      fireEvent.pointerOver(getByText(name));
      fireEvent.focusIn(getByText(name));
    }
    expect(warm).toHaveBeenCalledTimes(1);
  });

  it("stops listening when unmounted", () => {
    vi.useFakeTimers();
    const { unmount } = render(<LessonWarmer next={{ home: "sql", slug: "where" }} />);
    unmount();
    vi.advanceTimersByTime(2000);
    const a = document.createElement("a");
    a.href = "/sql/select";
    a.textContent = "Select";
    document.body.append(a);
    fireEvent.pointerOver(a);
    expect(warm).not.toHaveBeenCalled();
    a.remove();
  });
});
