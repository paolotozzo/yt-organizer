import { describe, expect, it, jest } from '@jest/globals';

import {
  reportSaveFailure,
  SAVE_FAILURE_ALERT_PAUSE_MILLISECONDS,
  shouldAlertSaveFailure,
  subscribeToSaveFailures,
} from './saveFailureNotice';

describe('shouldAlertSaveFailure', () => {
  it('alerts the first failure, then stays quiet for a while', () => {
    const firstAlertAt = 1_000_000;

    expect(shouldAlertSaveFailure(null, firstAlertAt)).toBe(true);
    expect(shouldAlertSaveFailure(firstAlertAt, firstAlertAt + 1_000)).toBe(false);
    expect(
      shouldAlertSaveFailure(firstAlertAt, firstAlertAt + SAVE_FAILURE_ALERT_PAUSE_MILLISECONDS),
    ).toBe(true);
  });
});

describe('reportSaveFailure', () => {
  it('tells every subscriber what could not be saved until it unsubscribes', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const listener = jest.fn();
    const unsubscribe = subscribeToSaveFailures(listener);

    reportSaveFailure('topics', new Error('disk full'));
    unsubscribe();
    reportSaveFailure('topics', new Error('disk full'));

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ dataDescription: 'topics' });
  });
});
