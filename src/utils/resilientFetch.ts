/**
 * `fetch` with the two safeguards React Native's own lacks: a timeout, so a stalled request on a
 * bad network fails instead of hanging a screen forever, and retries after a short pause for
 * failures that are usually temporary (network errors, timeouts and 5xx answers). By default it
 * retries once; callers can ask for more attempts with `retryDelaysMs`.
 *
 * 4xx answers are never retried: a 403 quotaExceeded would only spend more quota, and a 401 or
 * 404 won't change on a second try.
 */

export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
const DEFAULT_RETRY_DELAYS_MS: readonly number[] = [1_000];
/** Up to this share of the base delay is added at random, so many clients don't retry at once. */
const RETRY_JITTER_RATIO = 0.5;

/** Thrown when a request gets no answer in time. Its message can be shown as is. */
export class RequestTimeoutError extends Error {
  constructor(url: string) {
    super('The server took too long to answer. Check your connection and try again.', {
      cause: `No answer from ${new URL(url).host} in time`,
    });
    this.name = 'RequestTimeoutError';
  }
}

export type FetchFunction = (url: string, init: RequestInit) => Promise<Response>;

/** How one try ended: any HTTP answer, even an error, counts as answered. */
export type AttemptResult =
  | { outcome: 'answered'; status: number }
  | { outcome: 'noConnection' }
  | { outcome: 'timedOut' };

export type ResilientFetchOptions = {
  timeoutMs?: number;
  /**
   * False for requests that must not run twice, such as adding a video to a playlist: a retry
   * after a lost answer could add it again.
   */
  retry?: boolean;
  /**
   * The pause before each retry, so its length is the number of retries. Each pause gets some
   * random jitter on top. Defaults to one retry after about a second.
   */
  retryDelaysMs?: readonly number[];
  /** Called after every try, retries included, except one the caller aborted. */
  onAttemptResult?: (result: AttemptResult) => void;
  /** Replaceable in tests. */
  wait?: (milliseconds: number) => Promise<void>;
  fetchImplementation?: FetchFunction;
};

export async function resilientFetch(
  url: string,
  init: RequestInit = {},
  options: ResilientFetchOptions = {},
): Promise<Response> {
  const { retry = true, retryDelaysMs = DEFAULT_RETRY_DELAYS_MS, wait = waitFor } = options;
  const delaysBeforeRetries = retry ? retryDelaysMs : [];

  for (const baseDelay of delaysBeforeRetries) {
    try {
      const response = await fetchWithTimeout(url, init, options);

      if (!isTemporaryServerFailure(response.status)) {
        return response;
      }
    } catch (error) {
      if (init.signal?.aborted) {
        throw error;
      }
    }

    await wait(withJitter(baseDelay));
  }

  return fetchWithTimeout(url, init, options);
}

export function isTemporaryServerFailure(httpStatus: number): boolean {
  return httpStatus >= 500 && httpStatus <= 599;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  {
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    fetchImplementation = fetch,
    onAttemptResult,
  }: ResilientFetchOptions,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const stopForwardingAbort = forwardAbort(init.signal, controller);

  try {
    const response = await fetchImplementation(url, { ...init, signal: controller.signal });
    onAttemptResult?.({ outcome: 'answered', status: response.status });
    return response;
  } catch (error) {
    if (!init.signal?.aborted) {
      onAttemptResult?.({ outcome: timedOut ? 'timedOut' : 'noConnection' });
    }

    throw timedOut ? new RequestTimeoutError(url) : error;
  } finally {
    clearTimeout(timer);
    stopForwardingAbort();
  }
}

/** Aborts `controller` when the caller's own signal aborts. Returns a function that stops it. */
function forwardAbort(
  callerSignal: AbortSignal | null | undefined,
  controller: AbortController,
): () => void {
  if (!callerSignal) {
    return () => {};
  }

  if (callerSignal.aborted) {
    controller.abort();
    return () => {};
  }

  const abort = () => controller.abort();
  callerSignal.addEventListener('abort', abort, { once: true });
  return () => callerSignal.removeEventListener('abort', abort);
}

function withJitter(baseDelayMs: number): number {
  return baseDelayMs * (1 + Math.random() * RETRY_JITTER_RATIO);
}

function waitFor(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
