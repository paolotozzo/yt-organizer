import { useEffect, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';

import { withoutRegion } from './videoSubtitles';

type AudioLanguageResponse = {
  items?: { snippet?: { defaultAudioLanguage?: string } }[];
};

/** Looked up this session, by video id; null for a video YouTube gives no language for. */
const spokenLanguagesByVideoId = new Map<string, string | null>();

export type SpokenLanguage = {
  /** E.g. "es"; null until it is known, or when YouTube doesn't say. */
  languageCode: string | null;
  isLookingUp: boolean;
};

/** The language spoken in a video, looked up while `isNeeded` (one quota unit, once per video). */
export function useSpokenLanguage(videoId: string, isNeeded: boolean): SpokenLanguage {
  const { getAccessToken } = useAuth();
  const [lookedUpVideoId, setLookedUpVideoId] = useState<string | null>(null);

  useEffect(() => {
    if (!isNeeded || spokenLanguagesByVideoId.has(videoId)) {
      return;
    }

    let isCurrent = true;

    fetchSpokenLanguage(videoId, getAccessToken)
      .then((languageCode) => {
        spokenLanguagesByVideoId.set(videoId, languageCode);
      })
      .catch((error: unknown) =>
        console.warn(`Could not look up the language of video ${videoId}`, error),
      )
      .finally(() => {
        if (isCurrent) {
          setLookedUpVideoId(videoId);
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [getAccessToken, isNeeded, videoId]);

  return {
    languageCode: spokenLanguagesByVideoId.get(videoId) ?? null,
    isLookingUp:
      isNeeded && !spokenLanguagesByVideoId.has(videoId) && lookedUpVideoId !== videoId,
  };
}

async function fetchSpokenLanguage(
  videoId: string,
  getAccessToken: () => Promise<string>,
): Promise<string | null> {
  const response = await fetchYoutubeResource<AudioLanguageResponse>(
    await getAccessToken(),
    'videos',
    { part: 'snippet', id: videoId, maxResults: '1' },
  );
  const languageCode = response.items?.[0]?.snippet?.defaultAudioLanguage;

  return languageCode ? withoutRegion(languageCode) : null;
}
