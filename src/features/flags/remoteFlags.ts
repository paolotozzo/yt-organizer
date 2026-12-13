/**
 * Switches the app reads from vidbento.com, so a behaviour can be changed for everyone without
 * a new release. The file is public and holds no secrets; an unknown or malformed value keeps
 * the built-in default.
 */
export const REMOTE_FLAGS_URL = 'https://vidbento.com/config/flags.json';

export type RemoteFlags = {
  /**
   * Channel pages load their Videos and Shorts tabs from YouTube's separate long-video (UULF)
   * and Shorts (UUSH) playlists instead of splitting all uploads on the device. Those playlists
   * aren't documented, so this can turn them off if YouTube changes them.
   */
  useUploadSplitPlaylists: boolean;
};

export const DEFAULT_REMOTE_FLAGS: RemoteFlags = {
  useUploadSplitPlaylists: true,
};

/** The flags in a downloaded or stored file, each falling back to its default. */
export function parseRemoteFlags(serializedFlags: string | null): RemoteFlags {
  if (!serializedFlags) {
    return DEFAULT_REMOTE_FLAGS;
  }

  try {
    const value: unknown = JSON.parse(serializedFlags);

    if (typeof value !== 'object' || value === null) {
      return DEFAULT_REMOTE_FLAGS;
    }

    const candidate = value as Record<string, unknown>;
    return {
      useUploadSplitPlaylists: readBoolean(
        candidate.useUploadSplitPlaylists,
        DEFAULT_REMOTE_FLAGS.useUploadSplitPlaylists,
      ),
    };
  } catch {
    return DEFAULT_REMOTE_FLAGS;
  }
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}
