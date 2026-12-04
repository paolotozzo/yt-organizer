import { describe, expect, it } from '@jest/globals';

import { classifyShort, type ShortsCandidate } from './shortsClassifier';

/** A video looked up from YouTube, vertical unless the test says otherwise. */
function video(overrides: Partial<ShortsCandidate>): ShortsCandidate {
  return { title: 'Video', durationSeconds: 45, isVerticalOrSquare: true, ...overrides };
}

describe('classifyShort', () => {
  it('takes a vertical or square video of up to three minutes for a Short', () => {
    expect(classifyShort(video({ durationSeconds: 1 }))).toBe('short');
    expect(classifyShort(video({ durationSeconds: 180 }))).toBe('short');
  });

  it('keeps short horizontal videos, such as trailers', () => {
    expect(classifyShort(video({ durationSeconds: 45, isVerticalOrSquare: false }))).toBe(
      'regular',
    );
    const horizontalTeaser = video({ title: 'Teaser #shorts', isVerticalOrSquare: false });
    expect(classifyShort(horizontalTeaser)).toBe('regular');
  });

  it('never takes a video over three minutes for a Short, even vertical with the hashtag', () => {
    expect(classifyShort(video({ title: 'Vlog #shorts', durationSeconds: 181 }))).toBe('regular');
  });

  it('decides by length alone when YouTube gave no shape', () => {
    expect(classifyShort(video({ durationSeconds: 120, isVerticalOrSquare: null }))).toBe('short');
    expect(classifyShort(video({ durationSeconds: 120, isVerticalOrSquare: undefined }))).toBe(
      'short',
    );
    expect(classifyShort(video({ durationSeconds: 600, isVerticalOrSquare: null }))).toBe(
      'regular',
    );
  });

  it('takes a video with the hashtag for a Short before its length arrives', () => {
    const notLookedUp = { durationSeconds: undefined, isVerticalOrSquare: undefined };

    expect(classifyShort(video({ ...notLookedUp, title: 'New #Shorts' }))).toBe('short');
    expect(classifyShort(video({ ...notLookedUp, description: 'Like! #short' }))).toBe('short');
  });

  it('only counts a whole #shorts or #short hashtag', () => {
    const beforeLength = (title: string) =>
      classifyShort({ title, durationSeconds: undefined, isVerticalOrSquare: undefined });

    expect(beforeLength('Cat (#SHORTS)')).toBe('short');
    expect(beforeLength('My #shortfilm')).toBe('unknown');
    expect(beforeLength('#shorts_compilation')).toBe('unknown');
    expect(beforeLength('shorts without a hashtag')).toBe('unknown');
    expect(beforeLength('abc#shorts')).toBe('unknown');
  });

  it("can't tell a video without the hashtag until its length arrives", () => {
    expect(
      classifyShort({ title: 'New upload', durationSeconds: undefined, isVerticalOrSquare: true }),
    ).toBe('unknown');
  });

  it('never takes a live stream or premiere for a Short', () => {
    expect(classifyShort(video({ title: 'Live #shorts', durationSeconds: null }))).toBe('regular');
    expect(classifyShort(video({ title: 'Premiere #shorts', durationSeconds: 0 }))).toBe(
      'regular',
    );
  });
});
