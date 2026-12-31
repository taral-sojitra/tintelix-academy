import { dsaLessons, learnCards } from "@tintelix/content";
import type { Store } from "@tintelix/store";
import { recordPrediction } from "./record";

const cards = new Set(learnCards);

/**
 * DSA predictions became Practice cards after learners had answered some: the lesson kept each first answer in its
 * pref (`dsa.predict.<lesson>`), with no attempt or card. Each such prediction without a card gets one now, from that
 * answer, with its attempt; a card already there, made in the lesson, is left alone. Safe to run on every load.
 */
export function backfillDsaPredictions(store: Store, now = new Date()): Promise<void> {
  // Two loads at once (two tabs, or React running an effect twice) share one run, so an answer can't be kept twice.
  let run = backfills.get(store);
  if (!run) {
    run = backfill(store, now).finally(() => backfills.delete(store));
    backfills.set(store, run);
  }
  return run;
}
const backfills = new WeakMap<Store, Promise<void>>();

async function backfill(store: Store, now: Date): Promise<void> {
  const answered = await store.getPrefs<Record<string, number>>(
    dsaLessons.map((l) => `dsa.predict.${l.id}`),
    {},
  );
  for (const [i, lesson] of dsaLessons.entries()) {
    for (const [stepId, chosen] of Object.entries(answered[i] ?? {})) {
      const step = lesson.steps.find((s) => s.id === stepId);
      // Only predictions that are cards: recordPrediction would keep an attempt for any other on every load.
      // A kept answer must be one of the prediction's options; anything else is ignored.
      const option = Number.isInteger(chosen) && chosen >= 0 && chosen < (step?.predict?.options.length ?? 0);
      if (!step?.predict || !cards.has(`${lesson.id}/${stepId}`) || !option || (await store.getCard(`learn:${lesson.id}/${stepId}`))) continue;
      await recordPrediction(store, lesson, stepId, chosen, chosen === step.predict.answer, now);
    }
  }
}
