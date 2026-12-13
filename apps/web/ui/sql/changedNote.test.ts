import { describe, expect, it } from "vitest";
import { changedNote } from "./changedNote";

describe("changedNote", () => {
  it("says what a committed transaction kept, not COMMIT's own count", () => {
    expect(changedNote("COMMIT", 3)).toBe("The transaction was committed: it changed 3 rows. Every run starts from a fresh shop.");
    expect(changedNote("COMMIT", 1)).toBe("The transaction was committed: it changed 1 row. Every run starts from a fresh shop.");
  });
  it("says a rolled-back transaction's changes weren't kept", () => {
    expect(changedNote("ROLLBACK", 3)).toBe("The transaction was rolled back, so none of its 3 changed rows were kept.");
    expect(changedNote("ROLLBACK", 0)).toBe("The transaction was rolled back. It hadn't changed any rows.");
  });
  it("words a plain write as before", () => {
    expect(changedNote("UPDATE", 15)).toBe("UPDATE changed 15 rows. Every run starts from a fresh shop.");
    expect(changedNote("DELETE", 1)).toBe("DELETE changed 1 row. Every run starts from a fresh shop.");
  });
});
