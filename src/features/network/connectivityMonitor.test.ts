import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  BACK_ONLINE_INTERVAL_MILLISECONDS,
  ConnectivityMonitor,
  FAILURE_BURST_MILLISECONDS,
  FAILURE_EVIDENCE_LIFETIME_MILLISECONDS,
  NO_NETWORK_CONFIRMATION_MILLISECONDS,
  RELATED_FAILURES_WINDOW_MILLISECONDS,
} from './connectivityMonitor';

const CONNECTED = { hasNetwork: true, isInternetUnreachable: false };
const UNREACHABLE = { hasNetwork: true, isInternetUnreachable: true };
const NO_NETWORK = { hasNetwork: false, isInternetUnreachable: true };

function buildMonitor() {
  const monitor = new ConnectivityMonitor();
  const onBackOnline = jest.fn();
  monitor.subscribeToBackOnline(onBackOnline);
  return { monitor, onBackOnline };
}

function failTwice(monitor: ConnectivityMonitor) {
  monitor.reportRequestOutcome('noConnection');
  jest.advanceTimersByTime(FAILURE_BURST_MILLISECONDS);
  monitor.reportRequestOutcome('timedOut');
}

function loseNetwork(monitor: ConnectivityMonitor) {
  monitor.reportSystemNetwork(NO_NETWORK);
  jest.advanceTimersByTime(NO_NETWORK_CONFIRMATION_MILLISECONDS);
}

describe('ConnectivityMonitor', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('failed requests', () => {
    it('mean offline after two in a row, until any request is answered', () => {
      const { monitor, onBackOnline } = buildMonitor();

      monitor.reportRequestOutcome('noConnection');
      expect(monitor.isOffline()).toBe(false);
      jest.advanceTimersByTime(FAILURE_BURST_MILLISECONDS);
      monitor.reportRequestOutcome('noConnection');
      expect(monitor.isOffline()).toBe(true);

      monitor.reportRequestOutcome('answered');
      expect(monitor.isOffline()).toBe(false);
      expect(onBackOnline).toHaveBeenCalledTimes(1);
    });

    it('start counting again after an answer between them', () => {
      const { monitor } = buildMonitor();

      monitor.reportRequestOutcome('noConnection');
      monitor.reportRequestOutcome('answered');
      jest.advanceTimersByTime(FAILURE_BURST_MILLISECONDS);
      monitor.reportRequestOutcome('noConnection');

      expect(monitor.isOffline()).toBe(false);
    });

    it('count as one when a single drop ends several requests at once', () => {
      const { monitor } = buildMonitor();

      monitor.reportRequestOutcome('noConnection');
      monitor.reportRequestOutcome('noConnection');
      jest.advanceTimersByTime(FAILURE_BURST_MILLISECONDS - 1);
      monitor.reportRequestOutcome('noConnection');

      expect(monitor.isOffline()).toBe(false);
    });

    it('are unrelated when far apart', () => {
      const { monitor } = buildMonitor();

      monitor.reportRequestOutcome('timedOut');
      jest.advanceTimersByTime(RELATED_FAILURES_WINDOW_MILLISECONDS + 1);
      monitor.reportRequestOutcome('timedOut');

      expect(monitor.isOffline()).toBe(false);
    });

    it('stop counting as offline a while after the last one', () => {
      const { monitor } = buildMonitor();

      failTwice(monitor);
      jest.advanceTimersByTime(FAILURE_EVIDENCE_LIFETIME_MILLISECONDS - 1);
      monitor.reportRequestOutcome('noConnection');
      jest.advanceTimersByTime(FAILURE_EVIDENCE_LIFETIME_MILLISECONDS - 1);
      expect(monitor.isOffline()).toBe(true);

      jest.advanceTimersByTime(1);
      expect(monitor.isOffline()).toBe(false);
    });

    it('keep counting while the system reports the internet as unreachable', () => {
      const { monitor } = buildMonitor();
      monitor.reportSystemNetwork(UNREACHABLE);

      failTwice(monitor);
      jest.advanceTimersByTime(FAILURE_EVIDENCE_LIFETIME_MILLISECONDS * 5);
      expect(monitor.isOffline()).toBe(true);

      monitor.reportSystemNetwork(CONNECTED);
      expect(monitor.isOffline()).toBe(false);
    });
  });

  describe('the system network state', () => {
    it('means offline only when "no network" holds for a moment', () => {
      const { monitor } = buildMonitor();

      monitor.reportSystemNetwork(NO_NETWORK);
      jest.advanceTimersByTime(NO_NETWORK_CONFIRMATION_MILLISECONDS - 1);
      monitor.reportSystemNetwork(CONNECTED);
      jest.advanceTimersByTime(NO_NETWORK_CONFIRMATION_MILLISECONDS);
      expect(monitor.isOffline()).toBe(false);

      loseNetwork(monitor);
      expect(monitor.isOffline()).toBe(true);
    });

    it('never means offline because the internet is reported as unreachable', () => {
      const { monitor } = buildMonitor();

      monitor.reportSystemNetwork(UNREACHABLE);
      jest.advanceTimersByTime(FAILURE_EVIDENCE_LIFETIME_MILLISECONDS);

      expect(monitor.isOffline()).toBe(false);
    });

    it('is overruled by an answered request, before and after it is confirmed', () => {
      const { monitor } = buildMonitor();

      monitor.reportSystemNetwork(NO_NETWORK);
      monitor.reportRequestOutcome('answered');
      jest.advanceTimersByTime(NO_NETWORK_CONFIRMATION_MILLISECONDS);
      expect(monitor.isOffline()).toBe(false);

      loseNetwork(monitor);
      monitor.reportRequestOutcome('answered');
      expect(monitor.isOffline()).toBe(false);
    });

    it('brings the app back online when the network returns, despite earlier failures', () => {
      const { monitor, onBackOnline } = buildMonitor();

      loseNetwork(monitor);
      failTwice(monitor);
      monitor.reportSystemNetwork(CONNECTED);

      expect(monitor.isOffline()).toBe(false);
      expect(onBackOnline).toHaveBeenCalledTimes(1);
    });

    it('announces the first network after a start without one', () => {
      const { monitor, onBackOnline } = buildMonitor();

      monitor.reportSystemNetwork(NO_NETWORK);
      monitor.reportSystemNetwork(CONNECTED);

      expect(onBackOnline).toHaveBeenCalledTimes(1);
    });
  });

  it('announces a flapping network at most once per interval, and not while offline', () => {
    const { monitor, onBackOnline } = buildMonitor();

    for (let flap = 0; flap < 3; flap += 1) {
      monitor.reportSystemNetwork(NO_NETWORK);
      monitor.reportSystemNetwork(CONNECTED);
    }

    expect(onBackOnline).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(BACK_ONLINE_INTERVAL_MILLISECONDS);
    expect(onBackOnline).toHaveBeenCalledTimes(2);

    monitor.reportSystemNetwork(NO_NETWORK);
    monitor.reportSystemNetwork(CONNECTED);
    loseNetwork(monitor);
    jest.advanceTimersByTime(BACK_ONLINE_INTERVAL_MILLISECONDS);
    expect(onBackOnline).toHaveBeenCalledTimes(2);
  });

  it('forgets what happened in the background when starting afresh', () => {
    const { monitor } = buildMonitor();

    failTwice(monitor);
    loseNetwork(monitor);
    monitor.startAfresh();
    expect(monitor.isOffline()).toBe(false);

    loseNetwork(monitor);
    expect(monitor.isOffline()).toBe(true);
  });
});
