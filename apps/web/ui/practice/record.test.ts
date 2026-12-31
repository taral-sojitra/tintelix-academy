import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { apiLessons, dsaLessons, getDsaLesson, getSqlLesson, learnCards, lessons, lessonSteps, linuxLessons, sqlLessons } from "@tintelix/content";
import { openStore } from "@tintelix/store";
import { backfillDsaPredictions } from "./backfill";
import { recordPrediction } from "./record";

const sqlNull = getSqlLesson("null")!;
const sqlWhere = getSqlLesson("where")!;
const dsaHashing = getDsaLesson("hashing")!;

describe("recordPrediction", () => {
  const now = new Date(2026, 11, 27, 10);

  it("creates the card on the first answer and only adds attempts after", async () => {
    const store = openStore(new IDBFactory());
    await recordPrediction(store, sqlNull, "not-mumbai", 2, true, now);
    const card = await store.getCard("learn:sql-null/not-mumbai");
    expect(card).toMatchObject({ lessonId: "sql-null", subject: "SQL", reps: 1 });
    await recordPrediction(store, sqlNull, "not-mumbai", 0, false, new Date(2026, 11, 29, 10));
    expect(await store.getCard("learn:sql-null/not-mumbai")).toEqual(card);
    expect((await store.allAttempts()).map((a) => [a.source, a.correct])).toEqual([
      ["predict", true],
      ["predict", false],
    ]);
  });

  it("keeps the attempt but makes no card for a prediction that isn't a card", async () => {
    const store = openStore(new IDBFactory());
    await recordPrediction(store, sqlWhere, "between", 1, true, now);
    expect(await store.allCards()).toEqual([]);
    expect(await store.allAttempts()).toHaveLength(1);
  });

  it("files every prediction card with the subject and topic it had before", async () => {
    const store = openStore(new IDBFactory());
    const all = [...lessons, ...sqlLessons, ...apiLessons, ...linuxLessons, ...dsaLessons];
    const before = lessonSteps();
    for (const id of learnCards) {
      const [lessonId, stepId] = id.split("/") as [string, string];
      const lesson = all.find((l) => l.id === lessonId)!;
      await recordPrediction(store, lesson, stepId, 0, true, now);
      expect(await store.getCard(`learn:${id}`), id).toMatchObject({ lessonId, subject: before.get(lessonId)!.subject, topic: before.get(lessonId)!.topic, level: 1 });
    }
    expect((await store.allCards()).length).toBe(learnCards.length);
  });

  it("files a card under its home subject's title, or the id when the subject is unknown", async () => {
    const store = openStore(new IDBFactory());
    await recordPrediction(store, { ...sqlNull, home: "networks" }, "not-mumbai", 2, true, now);
    expect(await store.getCard("learn:sql-null/not-mumbai")).toMatchObject({ subject: "Computer Networks", topic: sqlNull.topic });
    const other = openStore(new IDBFactory());
    await recordPrediction(other, { ...sqlNull, home: "zz" }, "not-mumbai", 2, true, now);
    expect(await other.getCard("learn:sql-null/not-mumbai")).toMatchObject({ subject: "zz" });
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

    it("adds one attempt when two loads backfill at once", async () => {
      const store = openStore(new IDBFactory());
      await store.setPref("dsa.predict.dsa-hashing", { buckets: 1 });
      await Promise.all([backfillDsaPredictions(store, now), backfillDsaPredictions(store, now)]);
      expect((await store.allAttempts()).map((a) => a.questionId)).toEqual(["learn:dsa-hashing/buckets"]);
    });

    it("ignores a kept answer that isn't one of the prediction's options", async () => {
      const store = openStore(new IDBFactory());
      // buckets has three options: 0, 1 and 2.
      for (const junk of [7, -1, 1.5, Number.NaN]) {
        await store.setPref("dsa.predict.dsa-hashing", { buckets: junk });
        await backfillDsaPredictions(store, now);
      }
      expect([await store.allCards(), await store.allAttempts()]).toEqual([[], []]);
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
      await recordPrediction(store, dsaHashing, "buckets", 0, false, now);
      const card = await store.getCard("learn:dsa-hashing/buckets");
      await store.setPref("dsa.predict.dsa-hashing", { buckets: 0 });
      await backfillDsaPredictions(store, new Date(2026, 11, 29, 10));
      expect(await store.getCard("learn:dsa-hashing/buckets")).toEqual(card);
      expect((await store.allAttempts()).length).toBe(1);
    });
  });
});
