/** What a channel's page header shows: banner, avatar, handle, counts and description. */
export type ChannelProfile = {
  channelId: string;
  title: string;
  /** The channel's handle with its "@", e.g. "@marc_vidal"; null for channels without one. */
  handle: string | null;
  description: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  /** Null when the channel hides it. YouTube rounds it to three significant digits. */
  subscriberCount: number | null;
  videoCount: number | null;
};

/** Checks data read back from the cache before trusting it as a channel profile. */
export function isChannelProfile(value: unknown): value is ChannelProfile {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.channelId === 'string' &&
    typeof candidate.title === 'string' &&
    isNullable(candidate.handle, 'string') &&
    typeof candidate.description === 'string' &&
    isNullable(candidate.avatarUrl, 'string') &&
    isNullable(candidate.bannerUrl, 'string') &&
    isNullable(candidate.subscriberCount, 'number') &&
    isNullable(candidate.videoCount, 'number')
  );
}

function isNullable(value: unknown, expectedType: 'string' | 'number'): boolean {
  return value === null || typeof value === expectedType;
}
