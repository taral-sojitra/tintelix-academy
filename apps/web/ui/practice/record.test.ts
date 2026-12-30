import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { openStore } from "@tintelix/store";
import { backfillDsaPredictions, recordPrediction } from "./record";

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

  describe("DSA predictions answered before they were cards", () => {
    it("turns each into its card once, from the answer the lesson kept", async () => {
      const store = openStore(new IDBFactory());
      // dsa-hashing/buckets: option 1 is right; one-pass: option 0 picked.
      await store.setPref("dsa.predict.dsa-hashing", { buckets: 1, "one-pass": 0 });
      await backfillDsaPredictions(store, now);
      await backfillDsaPredictions(store, now);
      expect((await store.allCards()).map((c) => c.questionId).sort()).toEqual(["learn:dsa-hashing/buckets", "learn:dsa-hashing/one-pass"]);
      expect((await store.allAttempts()).map((a) => [a.questionId, a.source, a.answer]).sort()).toEqual([
        ["learn:dsa-hashing/buckets", "predict", 1],
        ["learn:dsa-hashing/one-pass", "predict", 0],
      ]);
    });

    it("makes nothing for a DSA prediction that isn't a card, however often it runs", async () => {
      const store = openStore(new IDBFactory());
      await store.setPref("dsa.predict.dsa-spotting-patterns", { hash: 0 });
      await backfillDsaPredictions(store, now);
      await backfillDsaPredictions(store, now);
      expect([await store.allCards(), await store.allAttempts()]).toEqual([[], []]);
    });

    it("leaves a card made in the lesson alone, and adds no second attempt for it", async () => {
      const store = openStore(new IDBFactory());
      await recordPrediction(store, "dsa-hashing", "buckets", 0, false, now);
      const card = await store.getCard("learn:dsa-hashing/buckets");
      await store.setPref("dsa.predict.dsa-hashing", { buckets: 0 });
      await backfillDsaPredictions(store, new Date(2026, 11, 29, 10));
      expect(await store.getCard("learn:dsa-hashing/buckets")).toEqual(card);
      expect((await store.allAttempts()).length).toBe(1);
    });
  });
});
