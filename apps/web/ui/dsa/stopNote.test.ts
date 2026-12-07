import type { DsaRun } from "@tintelix/schema";
import { stopNote } from "./stopNote";

const run = (endless?: DsaRun["endless"]) => ({ algo: "a", label: "A", listing: "a", time: "O(n)", space: "O(1)", ...(endless ? { endless } : {}) }) as DsaRun;

describe("stopNote", () => {
  it("says a run would never finish only when the lesson marks it endless on that input", () => {
    expect(stopNote(run(true), "example", 400)).toBe("Stopped after 400 moves: this would never finish.");
    expect(stopNote(run(["nocog"]), "nocog", 400)).toBe("Stopped after 400 moves: this would never finish.");
  });

  it("makes no promise either way for a slow run, or for input the lesson can't vouch for", () => {
    expect(stopNote(run(), "example", 400)).toBe("Stopped after 400 moves: too many to play here.");
    expect(stopNote(run(["nocog"]), null, 400)).toBe("Stopped after 400 moves: too many to play here.");
  });
});
