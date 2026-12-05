import { fetchCurrentVideoDetails, type CurrentVideoDetails } from './currentVideoDetailsApi';

type StoredVideoDetailsRefreshOptions = {
  /** The stored videos whose details are due for a refresh. */
  videoIdsToRefresh: string[];
  getAccessToken: () => Promise<string>;
  /** Receives YouTube's current details of the videos asked for; missing ones are gone. */
  applyRefresh: (
    currentDetailsByVideoId: ReadonlyMap<string, CurrentVideoDetails>,
    requestedVideoIds: string[],
  ) => void;
  /** Drops what is past 30 days; runs whether or not the refresh worked. */
  dropExpiredDetails: () => void;
  /** What is refreshed, for warnings, e.g. "saved videos". */
  description: string;
};

/**
 * One pass of the daily job that keeps stored copies of YouTube data within 30 days: fetch
 * the due ones again, then drop whatever is still too old, for example after a failed fetch.
 */
export async function refreshStoredVideoDetails({
  videoIdsToRefresh,
  getAccessToken,
  applyRefresh,
  dropExpiredDetails,
  description,
}: StoredVideoDetailsRefreshOptions): Promise<void> {
  if (videoIdsToRefresh.length > 0) {
    try {
      applyRefresh(
        await fetchCurrentVideoDetails(getAccessToken, videoIdsToRefresh),
        videoIdsToRefresh,
      );
    } catch (error) {
      console.warn(`Could not refresh the details of ${description}`, error);
    }
  }

  dropExpiredDetails();
}
