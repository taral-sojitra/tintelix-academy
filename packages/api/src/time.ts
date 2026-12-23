/** The shop's clock starts here: 10:00 UTC on its fixed day, 2026-11-01. Only `### wait` moves a shop's clock on. */
export const NOW = 1793527200;
const DAY = 86400;

/** The next midnight UTC after a moment, in seconds. */
export const nextMidnight = (t: number) => Math.floor(t / DAY) * DAY + DAY;
/** The UTC day a moment falls on, as a number. */
export const dayOf = (t: number) => Math.floor(t / DAY);
/** A moment as ISO 8601 UTC with no milliseconds: 2026-11-01T10:00:00Z. */
export const isoTime = (t: number) => new Date(t * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
