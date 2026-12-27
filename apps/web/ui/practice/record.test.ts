import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { openStore } from "@tintelix/store";
import { recordPrediction } from "./record";

describe("recordPrediction", () => {
  const now = new Date(2026, 11, 27, 10);

  it("creates the card on the first answer and only adds attempts after", async () => {
    const store = openStore(new IDBFactory());
    await recordPrediction(store, "sql-null", "not-mumbai", 2, true, now);
    const card = await store.getCard("learn:sql-null/not-mumbai");
    expect(card).toMatchObject({ lessonId: "sql-null", subject: "SQL", reps: 1 });
    await recordPrediction(store, "sql-null", "not-mumbai", 0, false, new Date(2026, 11, 29, 10));
    expect(await store.getCard("learn:sql-null/not-mumbai")).toEqual(card);
    expect((await store.allAttempts()).map((a) => [a.source, a.correct])).toEqual([
      ["predict", true],
      ["predict", false],
    ]);
  });

  it("keeps the attempt but makes no card for a prediction that isn't a card", async () => {
    const store = openStore(new IDBFactory());
    await recordPrediction(store, "sql-where", "between", 1, true, now);
    expect(await store.allCards()).toEqual([]);
    expect(await store.allAttempts()).toHaveLength(1);
  });
});
