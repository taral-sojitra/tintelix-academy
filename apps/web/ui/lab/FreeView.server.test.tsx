// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Store } from "@tintelix/store";
import { FreeView } from "./FreeView";

describe("free build on the server", () => {
  it("renders with no window, as the build prerenders it", () => {
    const store = { available: async () => true, getPref: async <T,>(_k: string, d: T) => d, setPref: async () => {} } as unknown as Store;
    const html = renderToString(<FreeView store={store} />);
    expect(html).toContain("Free build");
    expect(html).toContain("Copy link");
  });
});
