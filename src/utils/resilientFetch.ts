/**
 * `fetch` with the two safeguards React Native's own lacks: a timeout, so a stalled request on a
 * bad network fails instead of hanging a screen forever, and one retry after a short pause for
 * failures that are usually temporary (network errors, timeouts and 5xx answers).
 *
 * 4xx answers are never retried: a 403 quotaExceeded would only spend more quota, and a 401 or
 * 404 won't change on a second try.
 */

export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
const RETRY_BASE_DELAY_MS = 1_000;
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

export type ResilientFetchOptions = {
  timeoutMs?: number;
  /**
   * False for requests that must not run twice, such as adding a video to a playlist: a retry
   * after a lost answer could add it again.
   */
  retry?: boolean;
  /** Replaceable in tests. */
  wait?: (milliseconds: number) => Promise<void>;
  fetchImplementation?: FetchFunction;
};

export async function resilientFetch(
  url: string,
  init: RequestInit = {},
  options: ResilientFetchOptions = {},
): Promise<Response> {
  const { retry = true, wait = waitFor } = options;

  try {
    const response = await fetchWithTimeout(url, init, options);

    if (!retry || !isTemporaryServerFailure(response.status)) {
      return response;
    }
  } catch (error) {
    if (!retry || init.signal?.aborted) {
      throw error;
    }
  }

  await wait(retryDelayMilliseconds());
  return fetchWithTimeout(url, init, options);
}

export function isTemporaryServerFailure(httpStatus: number): boolean {
  return httpStatus >= 500 && httpStatus <= 599;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, fetchImplementation = fetch }: ResilientFetchOptions,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const stopForwardingAbort = forwardAbort(init.signal, controller);

  try {
    return await fetchImplementation(url, { ...init, signal: controller.signal });
  } catch (error) {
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

function retryDelayMilliseconds(): number {
  return RETRY_BASE_DELAY_MS * (1 + Math.random() * RETRY_JITTER_RATIO);
}

function waitFor(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
