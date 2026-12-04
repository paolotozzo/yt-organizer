/**
 * Seeking with a TV remote, as YouTube's TV app does: each press of left or right moves a target
 * position, holding the button moves it faster the longer it's held, and the video jumps there
 * once the button is released, so it buffers once instead of at every step.
 */

/** Steps grow while a button is held: 10 s, then 30 s, then 60 s per repeat. */
const STEP_SECONDS_BY_HELD_REPEATS: readonly { fromRepeat: number; stepSeconds: number }[] = [
  { fromRepeat: 12, stepSeconds: 60 },
  { fromRepeat: 4, stepSeconds: 30 },
  { fromRepeat: 0, stepSeconds: 10 },
];

/** How far one key repeat moves the target, given how many repeats came before it in this hold. */
export function scrubStepSeconds(heldRepeats: number): number {
  return (
    STEP_SECONDS_BY_HELD_REPEATS.find(({ fromRepeat }) => heldRepeats >= fromRepeat)?.stepSeconds ??
    10
  );
}

/** The target after one more step, kept within the video once its length is known. */
export function moveScrubTarget(
  targetSeconds: number,
  direction: 1 | -1,
  heldRepeats: number,
  durationSeconds: number,
): number {
  const movedSeconds = Math.max(0, targetSeconds + direction * scrubStepSeconds(heldRepeats));
  return durationSeconds > 0 ? Math.min(movedSeconds, durationSeconds) : movedSeconds;
}

/**
 * Where playback is now, from the player's last report: while playing, the position has moved on
 * by the time since that report (at the playback speed). Seeking from a stale report jumped
 * further than one step.
 */
export function estimateCurrentPosition(
  reportedSeconds: number,
  reportedAt: number,
  now: number,
  isPlaying: boolean,
  playbackRate: number,
): number {
  if (!isPlaying) {
    return reportedSeconds;
  }

  return reportedSeconds + (Math.max(0, now - reportedAt) / 1000) * playbackRate;
}
