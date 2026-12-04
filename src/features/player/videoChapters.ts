/**
 * Chapters from the timestamps a creator lists in a video's description, following YouTube's own
 * rules for when such a list counts as chapters: it starts at 0:00, has at least three entries
 * in ascending order, and every chapter lasts at least ten seconds. The description is already
 * loaded with the video, so chapters cost no API quota.
 */

import {
  splitDescriptionTimestamps,
  type DescriptionSegment,
} from '@/features/player/descriptionTimestamps';

export type VideoChapter = {
  startSeconds: number;
  title: string;
};

const MINIMUM_CHAPTER_COUNT = 3;
const MINIMUM_CHAPTER_SECONDS = 10;

/** What may come before a timestamp that opens a chapter line, e.g. "1. ", "• " or "(". */
const LEADING_DECORATION_PATTERN = /^\s*(?:\d{1,3}[.)]\s*)?[-–—•·*>([]?\s*$/;
/** A list's numbering or bullet at the start of a line, e.g. "1. " or "• ". */
const LIST_MARKER = /^\s*(?:\d{1,3}[.)]\s+|[-–—•·*>]\s*)/;
/** What may follow a timestamp that closes a chapter line, e.g. ")" or "]". */
const TRAILING_DECORATION_PATTERN = /^[\s)\].]*$/;
/** Between the start and end times of a range, e.g. the " - " of "0:00 - 1:29". */
const RANGE_SEPARATOR_PATTERN = /^\s*(?:[-–—~]|to)\s*$/;
/** Between a timestamp and the title after it, e.g. the " - " of "0:00 - Intro" or a ")". */
const SEPARATORS_AFTER_TIMESTAMP = /^[\s\-–—|:•·.)\]]+/;
/** Between a title and the timestamp after it, e.g. the " | " of "Intro | 0:00" or a "(". */
const SEPARATORS_BEFORE_TIMESTAMP = /[\s\-–—|:•·([]+$/;

/**
 * The description's chapters, or none when its timestamps don't form a valid chapter list.
 * Pass the video's length when known: chapters listed past its end, or too close to it to last
 * ten seconds, are left out (creators sometimes keep a list from a longer cut of the video).
 */
export function parseVideoChapters(
  description: string,
  durationSeconds: number | null = null,
): VideoChapter[] {
  const candidates = description
    .split('\n')
    .map(parseChapterLine)
    .filter((chapter): chapter is VideoChapter => chapter !== null);
  const chapters = dropChaptersPastEnd(takeAscendingRunFromStart(candidates), durationSeconds);

  return isValidChapterList(chapters, durationSeconds) ? chapters : [];
}

/** The index of the chapter playing at the given position; -1 when there are no chapters. */
export function findCurrentChapterIndex(
  chapters: readonly VideoChapter[],
  positionSeconds: number,
): number {
  let currentIndex = chapters.length > 0 ? 0 : -1;

  for (let index = 1; index < chapters.length; index += 1) {
    if (chapters[index].startSeconds > positionSeconds) {
      break;
    }
    currentIndex = index;
  }

  return currentIndex;
}

/**
 * A line such as "0:00 Intro", "1. 4:05 - Housing" or "Q&A (1:02:33)": a timestamp at its start
 * or end and a title beside it. Timestamps inside a sentence don't make a chapter.
 */
function parseChapterLine(line: string): VideoChapter | null {
  const segments = splitDescriptionTimestamps(line);
  const placement = findChapterTimestamp(segments);

  if (placement === null) {
    return null;
  }

  const timestamp = segments[placement.index];
  // Only decoration sits on the timestamp's other side, so the title is all on one side.
  const title =
    placement.side === 'start'
      ? joinText(skipRangeEnd(segments.slice(placement.index + 1))).replace(
          SEPARATORS_AFTER_TIMESTAMP,
          '',
        )
      : joinText(segments.slice(0, placement.index))
          .replace(LIST_MARKER, '')
          .replace(SEPARATORS_BEFORE_TIMESTAMP, '');
  const trimmedTitle = title.trim();

  if (timestamp.kind !== 'timestamp' || trimmedTitle.length === 0) {
    return null;
  }

  return { startSeconds: timestamp.seconds, title: trimmedTitle };
}

/** Leaves out the end time of a range such as "0:00 - 1:29 Sit-ups", keeping "Sit-ups". */
function skipRangeEnd(segments: readonly DescriptionSegment[]): readonly DescriptionSegment[] {
  const [separator, rangeEnd] = segments;
  const isRange =
    separator?.kind === 'text' &&
    RANGE_SEPARATOR_PATTERN.test(separator.text) &&
    rangeEnd?.kind === 'timestamp';

  return isRange ? segments.slice(2) : segments;
}

function joinText(segments: readonly DescriptionSegment[]): string {
  return segments.map((segment) => segment.text).join('');
}

type TimestampPlacement = { index: number; side: 'start' | 'end' };

/**
 * Where the line's chapter timestamp is: its first one, when only decoration comes before it, or
 * else its last one, when only decoration follows it. Null when neither.
 */
function findChapterTimestamp(segments: readonly DescriptionSegment[]): TimestampPlacement | null {
  const firstIndex = segments.findIndex((segment) => segment.kind === 'timestamp');
  const lastIndex = segments.findLastIndex((segment) => segment.kind === 'timestamp');

  if (firstIndex === -1) {
    return null;
  }

  const textBefore = firstIndex === 1 ? segments[0].text : '';
  if (firstIndex <= 1 && LEADING_DECORATION_PATTERN.test(textBefore)) {
    return { index: firstIndex, side: 'start' };
  }

  const textAfter = segments[lastIndex + 1]?.text ?? '';
  if (lastIndex >= segments.length - 2 && TRAILING_DECORATION_PATTERN.test(textAfter)) {
    return { index: lastIndex, side: 'end' };
  }

  return null;
}

/**
 * From the first line at 0:00, the lines whose times keep rising. The list ends at the first time
 * that doesn't, such as a timestamp mentioned further down the description.
 */
function takeAscendingRunFromStart(candidates: readonly VideoChapter[]): VideoChapter[] {
  const startIndex = candidates.findIndex((chapter) => chapter.startSeconds === 0);

  if (startIndex === -1) {
    return [];
  }

  const run = [candidates[startIndex]];

  for (const chapter of candidates.slice(startIndex + 1)) {
    if (chapter.startSeconds <= run[run.length - 1].startSeconds) {
      break;
    }
    run.push(chapter);
  }

  return run;
}

function dropChaptersPastEnd(
  chapters: VideoChapter[],
  durationSeconds: number | null,
): VideoChapter[] {
  if (!durationSeconds || durationSeconds <= 0) {
    return chapters;
  }

  const latestStartSeconds = durationSeconds - MINIMUM_CHAPTER_SECONDS;
  return chapters.filter((chapter) => chapter.startSeconds <= latestStartSeconds);
}

function isValidChapterList(
  chapters: readonly VideoChapter[],
  durationSeconds: number | null,
): boolean {
  if (chapters.length < MINIMUM_CHAPTER_COUNT) {
    return false;
  }

  const endsSeconds = chapters
    .slice(1)
    .map((chapter) => chapter.startSeconds)
    .concat(durationSeconds && durationSeconds > 0 ? [durationSeconds] : []);

  return endsSeconds.every(
    (endSeconds, index) =>
      endSeconds - chapters[index].startSeconds >= MINIMUM_CHAPTER_SECONDS,
  );
}
