import { describe, expect, it } from '@jest/globals';

import {
  areControlsShown,
  CONTROLS_AUTOHIDE_MILLISECONDS,
  controlsShownUntilAfterPlaybackChange,
  controlsShownUntilAfterTap,
} from './youtubeControlsVisibility';

const NOW = 1_000_000;

describe('youtube controls visibility', () => {
  it('shows the controls for a few seconds after a tap while playing', () => {
    const shownUntil = controlsShownUntilAfterTap(NOW, true);

    expect(areControlsShown(shownUntil, NOW + CONTROLS_AUTOHIDE_MILLISECONDS - 1)).toBe(true);
    expect(areControlsShown(shownUntil, NOW + CONTROLS_AUTOHIDE_MILLISECONDS)).toBe(false);
  });

  it('keeps the controls up after a tap while paused', () => {
    expect(areControlsShown(controlsShownUntilAfterTap(NOW, false), NOW + 60_000)).toBe(true);
  });

  it('keeps shown controls up when playback pauses', () => {
    const shownUntil = controlsShownUntilAfterPlaybackChange(
      controlsShownUntilAfterTap(NOW, true),
      NOW + 1_000,
      false,
    );

    expect(areControlsShown(shownUntil, NOW + 60_000)).toBe(true);
  });

  it('restarts the hide timer when playback resumes', () => {
    const resumedAt = NOW + 10_000;
    const shownUntil = controlsShownUntilAfterPlaybackChange(Infinity, resumedAt, true);

    expect(shownUntil).toBe(resumedAt + CONTROLS_AUTOHIDE_MILLISECONDS);
  });

  it('leaves hidden controls hidden when playback changes', () => {
    const hiddenSince = NOW;

    expect(controlsShownUntilAfterPlaybackChange(hiddenSince, NOW + 5_000, false)).toBe(hiddenSince);
  });
});
