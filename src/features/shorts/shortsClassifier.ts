/** Shorts run up to three minutes; a vertical video this long or shorter counts as one. */
export const SHORTS_MAX_SECONDS = 180;

/** "#shorts" or "#short" as a whole hashtag, in any case, but not "#shortfilm". */
const SHORTS_HASHTAG_PATTERN = /(?:^|[^\w])#shorts?(?!\w)/i;

export type ShortsCandidate = {
  title: string;
  description?: string;
  /** Null for live streams and premieres; undefined while the length is still unknown. */
  durationSeconds: number | null | undefined;
  /** Null or undefined when YouTube didn't give the embed size. */
  isVerticalOrSquare: boolean | null | undefined;
};

/**
 * What can be told about a video from the official API. A vertical or square video of three
 * minutes or less is taken for a Short, so short horizontal videos such as trailers stay; when
 * YouTube didn't give the shape, the length alone decides. Until the length arrives, a #shorts
 * hashtag in the title or description already gives a Short away.
 * - `short`: three minutes or less and not horizontal, or not looked up yet with the hashtag.
 * - `regular`: not a Short, including live streams and premieres, which have no length.
 * - `unknown`: the length hasn't arrived yet and nothing else gives it away.
 */
export type ShortsVerdict = 'short' | 'regular' | 'unknown';

export function classifyShort({
  title,
  description,
  durationSeconds,
  isVerticalOrSquare,
}: ShortsCandidate): ShortsVerdict {
  if (durationSeconds === undefined) {
    return hasShortsHashtag(title) || hasShortsHashtag(description ?? '') ? 'short' : 'unknown';
  }

  if (durationSeconds === null || durationSeconds <= 0 || durationSeconds > SHORTS_MAX_SECONDS) {
    return 'regular';
  }

  return isVerticalOrSquare === false ? 'regular' : 'short';
}

function hasShortsHashtag(text: string): boolean {
  return SHORTS_HASHTAG_PATTERN.test(text);
}
