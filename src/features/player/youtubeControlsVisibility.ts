/**
 * A model of when the embedded YouTube player shows its controls, which the app can't read: they
 * appear on a tap, hide again about 3 seconds later while playing, and stay up while paused. A
 * tap while they show would hide them, so the TV app taps only when they're believed hidden.
 * Times are epoch milliseconds; `Infinity` means "shown until playback resumes".
 */

/** A little longer than YouTube's own delay, so a tap never lands while they still show. */
export const CONTROLS_AUTOHIDE_MILLISECONDS = 3_500;

export function areControlsShown(shownUntil: number, now: number): boolean {
  return now < shownUntil;
}

/** After a tap that revealed the controls. */
export function controlsShownUntilAfterTap(now: number, isPlaying: boolean): number {
  return isPlaying ? now + CONTROLS_AUTOHIDE_MILLISECONDS : Infinity;
}

/** After playback started or paused: pausing keeps shown controls up, playing restarts the timer. */
export function controlsShownUntilAfterPlaybackChange(
  shownUntil: number,
  now: number,
  isPlaying: boolean,
): number {
  if (!areControlsShown(shownUntil, now)) {
    return shownUntil;
  }

  return isPlaying ? Math.min(shownUntil, now + CONTROLS_AUTOHIDE_MILLISECONDS) : Infinity;
}
