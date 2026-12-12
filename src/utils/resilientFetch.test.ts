import { describe, expect, it, jest } from '@jest/globals';

import { type FetchFunction, RequestTimeoutError, resilientFetch } from './resilientFetch';

const URL_UNDER_TEST = 'https://www.googleapis.com/youtube/v3/videos';

function response(status: number): Response {
  return new Response('{}', { status });
}

function noWait(_milliseconds: number): Promise<void> {
  return Promise.resolve();
}

/** A fetch that never answers until its signal aborts, like a request on a dead network. */
function stalledFetch(_url: string, init: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => {
      const error = new Error('Aborted');
      error.name = 'AbortError';
      reject(error);
    });
  });
}

describe('resilientFetch', () => {
  it('returns a successful answer without retrying', async () => {
    const fetchImplementation = jest.fn<FetchFunction>().mockResolvedValue(response(200));

    const result = await resilientFetch(URL_UNDER_TEST, {}, { fetchImplementation, wait: noWait });

    expect(result.status).toBe(200);
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
  });

  it('retries a 5xx answer once, after waiting', async () => {
    const wait = jest.fn(noWait);
    const fetchImplementation = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response(503))
      .mockResolvedValueOnce(response(200));

    const result = await resilientFetch(URL_UNDER_TEST, {}, { fetchImplementation, wait });

    expect(result.status).toBe(200);
    expect(fetchImplementation).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledTimes(1);
    expect(wait.mock.calls[0][0]).toBeGreaterThanOrEqual(1000);
  });

  it('retries only once and returns the second 5xx answer', async () => {
    const fetchImplementation = jest.fn<FetchFunction>().mockResolvedValue(response(500));

    const result = await resilientFetch(URL_UNDER_TEST, {}, { fetchImplementation, wait: noWait });

    expect(result.status).toBe(500);
    expect(fetchImplementation).toHaveBeenCalledTimes(2);
  });

  it('retries once per given delay, waiting each delay first', async () => {
    const wait = jest.fn(noWait);
    const fetchImplementation = jest
      .fn<FetchFunction>()
      .mockResolvedValueOnce(response(503))
      .mockResolvedValueOnce(response(503))
      .mockResolvedValueOnce(response(200));

    const result = await resilientFetch(
      URL_UNDER_TEST,
      {},
      { fetchImplementation, wait, retryDelaysMs: [2_000, 6_000] },
    );

    expect(result.status).toBe(200);
    expect(fetchImplementation).toHaveBeenCalledTimes(3);
    expect(wait.mock.calls[0][0]).toBeGreaterThanOrEqual(2_000);
    expect(wait.mock.calls[1][0]).toBeGreaterThanOrEqual(6_000);
  });

  it('returns the last 5xx answer once every retry is used', async () => {
    const fetchImplementation = jest.fn<FetchFunction>().mockResolvedValue(response(503));

    const result = await resilientFetch(
      URL_UNDER_TEST,
      {},
      { fetchImplementation, wait: noWait, retryDelaysMs: [2_000, 6_000] },
    );

    expect(result.status).toBe(503);
    expect(fetchImplementation).toHaveBeenCalledTimes(3);
  });

  it('retries a network error once', async () => {
    const fetchImplementation = jest
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(response(200));

    const result = await resilientFetch(URL_UNDER_TEST, {}, { fetchImplementation, wait: noWait });

    expect(result.status).toBe(200);
    expect(fetchImplementation).toHaveBeenCalledTimes(2);
  });

  it.each([403, 401, 404, 400])('never retries a %i answer', async (status) => {
    const fetchImplementation = jest.fn<FetchFunction>().mockResolvedValue(response(status));

    const result = await resilientFetch(URL_UNDER_TEST, {}, { fetchImplementation, wait: noWait });

    expect(result.status).toBe(status);
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
  });

  it('does not retry when retries are turned off', async () => {
    const fetchImplementation = jest
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError('Network request failed'));

    await expect(
      resilientFetch(URL_UNDER_TEST, {}, { fetchImplementation, wait: noWait, retry: false }),
    ).rejects.toThrow('Network request failed');
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
  });

  it('aborts a stalled request after the timeout, retries once, then fails with a timeout', async () => {
    const fetchImplementation = jest.fn<FetchFunction>(stalledFetch);

    await expect(
      resilientFetch(URL_UNDER_TEST, {}, { fetchImplementation, wait: noWait, timeoutMs: 10 }),
    ).rejects.toBeInstanceOf(RequestTimeoutError);
    expect(fetchImplementation).toHaveBeenCalledTimes(2);
  });

  it('reports how every try ended', async () => {
    const onAttemptResult = jest.fn();
    const fetchImplementation = jest
      .fn<FetchFunction>()
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockImplementationOnce(stalledFetch)
      .mockResolvedValueOnce(response(404));

    await resilientFetch(
      URL_UNDER_TEST,
      {},
      {
        fetchImplementation,
        onAttemptResult,
        wait: noWait,
        timeoutMs: 10,
        retryDelaysMs: [2_000, 6_000],
      },
    );

    expect(onAttemptResult.mock.calls).toEqual([
      [{ outcome: 'noConnection' }],
      [{ outcome: 'timedOut' }],
      [{ outcome: 'answered', status: 404 }],
    ]);
  });

  it("does not retry or report when the caller's own signal aborted", async () => {
    const controller = new AbortController();
    const onAttemptResult = jest.fn();
    const fetchImplementation = jest.fn<FetchFunction>((url, init) => {
      const pending = stalledFetch(url, init);
      controller.abort();
      return pending;
    });

    await expect(
      resilientFetch(
        URL_UNDER_TEST,
        { signal: controller.signal },
        { fetchImplementation, onAttemptResult, wait: noWait },
      ),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
    expect(onAttemptResult).not.toHaveBeenCalled();
  });
});
