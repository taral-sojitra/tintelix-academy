import type { CardState } from "@tintelix/store";

/*
 * What's due and what's new, and nothing else: no scheduler and no schema, so Home can count due cards without
 * loading either. The package's main entry re-exports all of it.
 */

/** New bank questions a day, per device. */
export const NEW_PER_DAY = 10;

/** The start of tomorrow on this device. */
export const nextMidnight = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

/** Cards due before the next local midnight, earliest first. */
export function dueToday(cards: CardState[], now: Date): CardState[] {
  const cutoff = nextMidnight(now).getTime();
  return cards.filter((c) => new Date(c.due).getTime() < cutoff).sort((a, b) => a.due.localeCompare(b.due));
}

/** When the next card after today is due, or null when none is. */
export function nextDue(cards: CardState[], now: Date): Date | null {
  const cutoff = nextMidnight(now).getTime();
  const later = cards.map((c) => new Date(c.due).getTime()).filter((t) => t >= cutoff);
  return later.length === 0 ? null : new Date(Math.min(...later));
}

/**
 * Today's new cards: unseen, unlocked, in the order given, up to what's left of the daily limit. `cardOf` names the
 * card an item becomes, which is what `seen` holds: a bank question's by default.
 */
export function pickNew<Q extends { id: string }>(
  questions: Q[],
  seen: ReadonlySet<string>,
  reached: (q: Q) => boolean,
  introducedToday: number,
  limit = NEW_PER_DAY,
  cardOf: (q: Q) => string = (q) => `q:${q.id}`,
): Q[] {
  const left = Math.max(0, limit - introducedToday);
  return questions.filter((q) => !seen.has(cardOf(q)) && reached(q)).slice(0, left);
}
