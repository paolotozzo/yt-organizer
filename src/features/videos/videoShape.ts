/**
 * The widest embed videos.list is asked for. With a maximum width, the `player` part also
 * returns the embed's width and height, scaled to the video's own aspect ratio, which tells a
 * vertical video from a horizontal one. Asking for it costs no extra quota.
 */
export const EMBED_SIZE_MAX_WIDTH = 200;

/** The `player` part of a videos.list item; YouTube sends the sizes as strings or numbers. */
export type YoutubePlayerPart = {
  embedWidth?: string | number;
  embedHeight?: string | number;
};

/**
 * Whether the video is vertical or square, from its embed size; null when YouTube leaves the
 * size out, so callers can decide without it.
 */
export function parseIsVerticalOrSquare(player: YoutubePlayerPart | undefined): boolean | null {
  const width = Number(player?.embedWidth);
  const height = Number(player?.embedHeight);

  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }

  return height >= width;
}
