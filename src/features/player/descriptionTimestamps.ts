/**
 * Splits a video description into plain text and timestamps such as "4:05" or "1:02:33", so
 * the player screen can make the timestamps tappable. Creators list chapters this way.
 */

export type DescriptionSegment =
  | { kind: 'text'; text: string }
  | { kind: 'timestamp'; text: string; seconds: number };

/** h:mm:ss or m:ss, not part of a longer number or ratio such as "10:30:45:12" or "3:4". */
const TIMESTAMP_PATTERN = /(?<![\d:])(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?![\d:])/g;

export function splitDescriptionTimestamps(description: string): DescriptionSegment[] {
  const segments: DescriptionSegment[] = [];
  let textStart = 0;

  for (const match of description.matchAll(TIMESTAMP_PATTERN)) {
    const seconds = toSeconds(match);

    if (seconds === null) {
      continue;
    }

    appendText(segments, description.slice(textStart, match.index));
    segments.push({ kind: 'timestamp', text: match[0], seconds });
    textStart = match.index + match[0].length;
  }

  appendText(segments, description.slice(textStart));
  return segments;
}

function toSeconds(match: RegExpMatchArray): number | null {
  const [, hours, minutes = '0', seconds = '0'] = match;
  const minuteCount = Number(minutes);
  const secondCount = Number(seconds);

  // With hours, minutes must be two-digit valid minutes; seconds are always below 60.
  if (secondCount >= 60 || (hours !== undefined && minuteCount >= 60)) {
    return null;
  }

  return Number(hours ?? 0) * 3_600 + minuteCount * 60 + secondCount;
}

function appendText(segments: DescriptionSegment[], text: string) {
  if (text.length > 0) {
    segments.push({ kind: 'text', text });
  }
}
