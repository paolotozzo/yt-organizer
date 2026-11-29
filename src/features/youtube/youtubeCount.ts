/** YouTube sends counts as strings, and leaves them out when the channel hides them. */
export function parseYoutubeCount(count: string | undefined): number | null {
  if (count === undefined) {
    return null;
  }

  const parsedCount = Number(count);
  return Number.isFinite(parsedCount) ? parsedCount : null;
}
