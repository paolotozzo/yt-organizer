import { reportError } from '@/features/diagnostics/errorReporting';
import { monitoredFetch } from '@/features/network/monitoredFetch';
import { RequestTimeoutError } from '@/utils/resilientFetch';

import { QUOTA_UNIT_COSTS } from './quotaBudget';
import { quotaUnitsUsedToday, trySpendQuotaUnits } from './quotaBudgetTracker';
import { i18n } from '@/i18n/i18n';

const YOUTUBE_DATA_API_BASE_URL = 'https://www.googleapis.com/youtube/v3';

/** Reason of the error thrown when this account's own daily budget is spent (see quotaBudget.ts). */
const APP_DAILY_BUDGET_EXCEEDED_REASON = 'appDailyBudgetExceeded';
const QUOTA_ERROR_REASONS: ReadonlySet<string> = new Set([
  'quotaExceeded',
  'dailyLimitExceeded',
  APP_DAILY_BUDGET_EXCEEDED_REASON,
]);

type YoutubeErrorResponse = {
  error?: { message?: string; errors?: { reason?: string }[] };
};

/** An error whose message is safe to show to the user as is. */
export class YoutubeApiError extends Error {
  /** YouTube's machine-readable reason, e.g. "quotaExceeded" or "playlistNotFound". */
  readonly reason: string | undefined;
  readonly httpStatus: number | undefined;

  constructor(
    message: string,
    options?: { cause?: unknown; reason?: string; httpStatus?: number },
  ) {
    super(message, { cause: options?.cause });
    this.name = 'YoutubeApiError';
    this.reason = options?.reason;
    this.httpStatus = options?.httpStatus;
  }
}

/** Whether YouTube's or the app's daily quota stopped the call; trying again today won't help. */
export function isQuotaError(error: unknown): error is YoutubeApiError {
  return error instanceof YoutubeApiError && QUOTA_ERROR_REASONS.has(error.reason ?? '');
}

const RATE_LIMIT_REASONS: ReadonlySet<string> = new Set([
  'rateLimitExceeded',
  'userRateLimitExceeded',
]);
const HTTP_TOO_MANY_REQUESTS = 429;

/**
 * Whether asking again soon can't help: the quota is used up, or YouTube refused the request
 * itself, e.g. because the sign-in or a permission is missing.
 */
export function isBlockingProblem(error: unknown): boolean {
  if (!(error instanceof YoutubeApiError)) {
    return false;
  }

  const { httpStatus = 0, reason = '' } = error;
  const isRefusal = httpStatus >= 400 && httpStatus < 500;
  const isRateLimit = httpStatus === HTTP_TOO_MANY_REQUESTS || RATE_LIMIT_REASONS.has(reason);
  return isQuotaError(error) || (isRefusal && !isRateLimit);
}

type UnauthorizedResponseListener = (rejectedAccessToken: string) => void;

let unauthorizedResponseListener: UnauthorizedResponseListener | null = null;

/**
 * Called whenever YouTube rejects an access token (HTTP 401), so the auth layer can check
 * whether the person revoked the app's access. Pass null to stop listening.
 */
export function setUnauthorizedResponseListener(
  listener: UnauthorizedResponseListener | null,
): void {
  unauthorizedResponseListener = listener;
}

/**
 * Reads a YouTube Data API v3 resource, e.g. `fetchYoutubeResource(token, 'subscriptions',
 * { part: 'snippet', mine: 'true' })`, and returns the parsed JSON body.
 */
export async function fetchYoutubeResource<ResponseBody>(
  accessToken: string,
  resourcePath: string,
  queryParameters: Record<string, string>,
): Promise<ResponseBody> {
  const response = await requestYoutubeResource(accessToken, resourcePath, queryParameters);
  return (await response.json()) as ResponseBody;
}

/**
 * Creates a YouTube Data API v3 resource, e.g. a playlist item, and returns the created
 * resource. Writes cost far more quota than reads (50 units for a playlist item).
 */
export async function insertYoutubeResource<ResponseBody>(
  accessToken: string,
  resourcePath: string,
  queryParameters: Record<string, string>,
  resource: unknown,
): Promise<ResponseBody> {
  const response = await requestYoutubeResource(accessToken, resourcePath, queryParameters, {
    method: 'POST',
    body: resource,
  });
  return (await response.json()) as ResponseBody;
}

/** Deletes a YouTube Data API v3 resource by its id, at the cost of a write. */
export async function deleteYoutubeResource(
  accessToken: string,
  resourcePath: string,
  resourceId: string,
): Promise<void> {
  // YouTube answers with an empty body.
  await requestYoutubeResource(accessToken, resourcePath, { id: resourceId }, { method: 'DELETE' });
}

type YoutubeWrite = { method: 'POST'; body: unknown } | { method: 'DELETE' };

async function requestYoutubeResource(
  accessToken: string,
  resourcePath: string,
  queryParameters: Record<string, string>,
  write?: YoutubeWrite,
): Promise<Response> {
  const body = write?.method === 'POST' ? JSON.stringify(write.body) : undefined;
  const url = `${YOUTUBE_DATA_API_BASE_URL}/${resourcePath}?${new URLSearchParams(queryParameters)}`;
  let response: Response;

  if (!trySpendQuotaUnits(write ? QUOTA_UNIT_COSTS.write : QUOTA_UNIT_COSTS.read)) {
    throw new YoutubeApiError(
      i18n.t('errors.youtube.appDailyLimit'),
      { reason: APP_DAILY_BUDGET_EXCEEDED_REASON, cause: 'Daily per-account quota budget spent' },
    );
  }

  try {
    response = await monitoredFetch(
      url,
      {
        method: write?.method ?? 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body,
      },
      // A write whose answer was lost may have gone through; retrying could save a video twice.
      { retry: !write },
    );
  } catch (error) {
    throw new YoutubeApiError(describeUnreachable(error), { cause: error });
  }

  if (response.status === 401) {
    unauthorizedResponseListener?.(accessToken);
  }

  if (!response.ok) {
    const error = await toYoutubeApiError(response);
    reportQuotaError(error, resourcePath);
    throw error;
  }

  return response;
}

/** Quota errors from YouTube mean the whole project ran out, which must not go unnoticed. */
function reportQuotaError(error: YoutubeApiError, resourcePath: string): void {
  if (isQuotaError(error)) {
    reportError(error, {
      area: 'youtubeQuota',
      reason: error.reason ?? 'unknown',
      resource: resourcePath,
      accountUnitsToday: quotaUnitsUsedToday() ?? -1,
    });
  }
}

function describeUnreachable(error: unknown): string {
  return error instanceof RequestTimeoutError
    ? i18n.t('errors.youtube.timedOut')
    : i18n.t('errors.youtube.unreachable');
}

async function toYoutubeApiError(response: Response): Promise<YoutubeApiError> {
  const errorBody = await readErrorBody(response);
  const reason = errorBody.error?.errors?.[0]?.reason;
  const errorDetails = {
    cause: errorBody.error?.message ?? `HTTP ${response.status}`,
    reason,
    httpStatus: response.status,
  };

  return new YoutubeApiError(
    describeFailure(response.status, reason, errorDetails.cause),
    errorDetails,
  );
}

function describeFailure(httpStatus: number, reason: string | undefined, cause: string): string {
  if (httpStatus === 401) {
    return i18n.t('errors.youtube.sessionExpired');
  }

  switch (reason) {
    case 'quotaExceeded':
    case 'dailyLimitExceeded':
      return i18n.t('errors.youtube.quotaExceeded');
    case 'accessNotConfigured':
      return i18n.t('errors.youtube.apiNotEnabled');
    case 'insufficientPermissions':
    case 'ACCESS_TOKEN_SCOPE_INSUFFICIENT':
      return i18n.t('errors.youtube.missingPermissions');
    case 'subscriptionForbidden':
      return i18n.t('errors.youtube.subscriptionsForbidden');
    case 'playlistContainsMaximumNumberOfVideos':
      return i18n.t('errors.youtube.playlistFull');
    case 'playlistOperationUnsupported':
      return i18n.t('errors.youtube.playlistUnsupported');
    case 'playlistItemsNotAccessible':
    case 'forbidden':
      return i18n.t('errors.youtube.notYourPlaylist');
    default:
      return i18n.t('errors.youtube.other', { cause });
  }
}

async function readErrorBody(response: Response): Promise<YoutubeErrorResponse> {
  try {
    return (await response.json()) as YoutubeErrorResponse;
  } catch {
    return {};
  }
}
