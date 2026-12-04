import { describe, expect, it } from '@jest/globals';

import { findCurrentChapterIndex, parseVideoChapters } from './videoChapters';

describe('parseVideoChapters', () => {
  it('reads a plain chapter list', () => {
    expect(parseVideoChapters('0:00 Intro\n4:05 Housing\n1:02:33 Q&A')).toEqual([
      { startSeconds: 0, title: 'Intro' },
      { startSeconds: 245, title: 'Housing' },
      { startSeconds: 3_753, title: 'Q&A' },
    ]);
  });

  it('finds the list among other lines of the description', () => {
    const description = [
      'Today we look at housing.',
      '',
      'Chapters:',
      '00:00 Intro',
      '02:10 The numbers',
      '',
      '05:00 What to do',
      '',
      'Thanks to our sponsor.',
    ].join('\n');

    expect(parseVideoChapters(description).map((chapter) => chapter.title)).toEqual([
      'Intro',
      'The numbers',
      'What to do',
    ]);
  });

  it.each([
    ['separators', '0:00 - Intro\n1:00 – Middle\n2:00 | End'],
    ['brackets', '(0:00) Intro\n[1:00] Middle\n(2:00) End'],
    ['numbering and bullets', '1. 0:00 Intro\n2) 1:00 Middle\n• 2:00 End'],
    ['titles first', 'Intro 0:00\nMiddle - 1:00\nEnd (2:00)'],
    ['numbered titles first', '1. Intro (0:00)\n2. Middle (1:00)\n3. End (2:00)'],
    ['Windows line endings', '0:00 Intro\r\n1:00 Middle\r\n2:00 End'],
  ])('reads chapter lines with %s', (_, description) => {
    expect(parseVideoChapters(description)).toEqual([
      { startSeconds: 0, title: 'Intro' },
      { startSeconds: 60, title: 'Middle' },
      { startSeconds: 120, title: 'End' },
    ]);
  });

  it('keeps brackets and timestamps that are part of a title', () => {
    expect(parseVideoChapters('0:00 Intro (part 1)\n1:00 Why 9:30 matters\n2:00 End')).toEqual([
      { startSeconds: 0, title: 'Intro (part 1)' },
      { startSeconds: 60, title: 'Why 9:30 matters' },
      { startSeconds: 120, title: 'End' },
    ]);
  });

  it('ignores timestamps inside sentences', () => {
    expect(
      parseVideoChapters('0:00 Intro\nThe key moment is at 1:30 in the clip.\n2:00 Middle\n3:00 End'),
    ).toHaveLength(3);
  });

  it('stops at the first time that does not rise', () => {
    const description = '0:00 Intro\n1:00 Middle\n2:00 End\n\nBest moment:\n1:30 The reveal';

    expect(parseVideoChapters(description).map((chapter) => chapter.startSeconds)).toEqual([
      0, 60, 120,
    ]);
  });

  it('starts at the 0:00 line, skipping timestamps before it', () => {
    const description = 'Highlight 5:00\n\n0:00 Intro\n1:00 Middle\n2:00 End';

    expect(parseVideoChapters(description)[0]).toEqual({ startSeconds: 0, title: 'Intro' });
  });

  it.each([
    ['no 0:00 start', '0:05 Intro\n1:00 Middle\n2:00 End'],
    ['fewer than three chapters', '0:00 Intro\n1:00 End'],
    ['a chapter under ten seconds', '0:00 Intro\n0:09 Middle\n2:00 End'],
    ['lines without titles', '0:00\n1:00\n2:00'],
    ['no timestamps', 'Just a description.'],
    ['an empty description', ''],
  ])('finds none with %s', (_, description) => {
    expect(parseVideoChapters(description)).toEqual([]);
  });

  it('leaves out chapters past the end of the video, or too close to it, when its length is known', () => {
    const description = '0:00 Intro\n1:00 Middle\n2:00 End\n3:00 Bonus';

    expect(parseVideoChapters(description, 185)).toHaveLength(3);
    expect(parseVideoChapters(description, 190)).toHaveLength(4);
    expect(parseVideoChapters(description, null)).toHaveLength(4);
  });

  it('finds none when too few chapters fit in the video', () => {
    expect(parseVideoChapters('0:00 Intro\n1:00 Middle\n2:00 End', 125)).toEqual([]);
  });

  it('reads ranges by their start time', () => {
    expect(parseVideoChapters('0:00 - 1:29 Sit-ups\n1:29 - 2:04 Crunches\n2:04 – 3:00 Planks')).toEqual([
      { startSeconds: 0, title: 'Sit-ups' },
      { startSeconds: 89, title: 'Crunches' },
      { startSeconds: 124, title: 'Planks' },
    ]);
  });
});

describe('findCurrentChapterIndex', () => {
  const chapters = [
    { startSeconds: 0, title: 'Intro' },
    { startSeconds: 60, title: 'Middle' },
    { startSeconds: 120, title: 'End' },
  ];

  it.each([
    [0, 0],
    [59.9, 0],
    [60, 1],
    [119, 1],
    [500, 2],
  ])('at %p seconds is chapter %p', (positionSeconds, expectedIndex) => {
    expect(findCurrentChapterIndex(chapters, positionSeconds)).toBe(expectedIndex);
  });

  it('is -1 without chapters', () => {
    expect(findCurrentChapterIndex([], 30)).toBe(-1);
  });
});
