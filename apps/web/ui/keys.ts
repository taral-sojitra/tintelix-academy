/**
 * True when a key landed in a focusable scroll region (a code listing, a walkthrough panel, an output box):
 * its arrow keys scroll it, so a lesson's own arrow-key shortcuts leave them alone.
 */
export function inScrollRegion(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('[tabindex="0"][role="region"], section[tabindex="0"], pre[tabindex="0"]');
}
