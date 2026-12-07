// @vitest-environment jsdom
import { render } from "@testing-library/react";
import type { InputSpec } from "@tintelix/schema";
import { InputPanel } from "./InputPanel";

describe("InputPanel keyboards", () => {
  it("asks for a number pad only when the number can't be negative, since a phone's number pad has no minus key", () => {
    const spec = { target: { kind: "int", label: "Target", min: -99, max: 99 }, k: { kind: "int", label: "k", min: 1, max: 9 } } as InputSpec;
    const { container } = render(<InputPanel presets={[]} spec={spec} initial={{ target: -1, k: 2 }} active={null} onPreset={() => {}} onCustom={() => {}} />);
    expect(container.querySelector("input[name='target']")!.getAttribute("inputmode")).toBe("text");
    expect(container.querySelector("input[name='k']")!.getAttribute("inputmode")).toBe("numeric");
  });
});
