/**
 * Carries a hover preview's position over to the player screen, so a video opened from its
 * preview continues where the preview got to instead of starting again.
 */

/** A position handed over this long ago is stale: the screen it was meant for never opened. */
const HANDOFF_LIFETIME_MILLISECONDS = 5_000;

type PreviewHandoff = {
  videoId: string;
  positionSeconds: number;
  handedOffAt: number;
};

let pendingHandoff: PreviewHandoff | null = null;

/** Called just before the player screen opens on `videoId` from its preview. */
export function handOffPreviewPosition(videoId: string, positionSeconds: number): void {
  pendingHandoff = { videoId, positionSeconds, handedOffAt: Date.now() };
}

/**
 * The position a preview handed over for `videoId`, if any. Positions handed over for another
 * video, or too long ago, don't count. Reading leaves it in place, as React may build a screen
 * twice in development.
 */
export function readPreviewPosition(videoId: string, now = Date.now()): number | null {
  const handoff = pendingHandoff;
  const isFresh =
    handoff !== null &&
    handoff.videoId === videoId &&
    now - handoff.handedOffAt <= HANDOFF_LIFETIME_MILLISECONDS;

  return isFresh ? handoff.positionSeconds : null;
}
