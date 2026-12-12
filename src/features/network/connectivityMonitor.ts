import { systemTiming, type Timing } from '@/utils/timing';

/** The system's "no network" must hold this long, so a change of network shows no banner. */
export const NO_NETWORK_CONFIRMATION_MILLISECONDS = 2_000;
/** Failed requests further apart than this say nothing about each other. */
export const RELATED_FAILURES_WINDOW_MILLISECONDS = 30_000;
/** Failures closer together than this count as one: a single drop ends every open request. */
export const FAILURE_BURST_MILLISECONDS = 1_000;
/** How long failed requests keep counting as offline without a new failure. */
export const FAILURE_EVIDENCE_LIFETIME_MILLISECONDS = 60_000;
/** "Back online" is announced at most this often, however much the network comes and goes. */
export const BACK_ONLINE_INTERVAL_MILLISECONDS = 10_000;

const FAILURES_MEANING_OFFLINE = 2;

export type RequestOutcome = 'answered' | 'noConnection' | 'timedOut';

/** What the operating system says about the network. Both can be wrong or out of date. */
export type SystemNetworkReport = {
  hasNetwork: boolean;
  isInternetUnreachable: boolean;
};

type Listener = () => void;

/**
 * Decides whether the app is offline from what its own requests experience. Any HTTP answer, even
 * an error, proves it is online. It is offline only when the system reports no network for a
 * moment, or when requests keep failing to connect, with no answer since.
 *
 * The system's "internet unreachable" never means offline by itself, because it can be wrong
 * while every request works. It only keeps the evidence of failed requests from expiring.
 */
export class ConnectivityMonitor {
  private isCurrentlyOffline = false;

  private systemHasNetwork = true;
  private isInternetUnreachable = false;
  private isNoNetworkConfirmed = false;
  private cancelNoNetworkConfirmation: (() => void) | null = null;

  private relatedFailureCount = 0;
  private lastFailureAt = 0;
  private doRequestsKeepFailing = false;
  private isFailureEvidenceOld = false;
  private cancelFailureExpiry: (() => void) | null = null;

  private lastBackOnlineAt = Number.NEGATIVE_INFINITY;
  private isBackOnlineDelayed = false;

  private readonly statusListeners = new Set<Listener>();
  private readonly backOnlineListeners = new Set<Listener>();

  constructor(private readonly timing: Timing = systemTiming) {}

  readonly isOffline = (): boolean => this.isCurrentlyOffline;

  /** Calls `listener` whenever `isOffline` changes. Returns a function that stops it. */
  readonly subscribe = (listener: Listener): (() => void) => {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  };

  /** Calls `listener` when requests that failed are worth trying again now. */
  readonly subscribeToBackOnline = (listener: Listener): (() => void) => {
    this.backOnlineListeners.add(listener);
    return () => this.backOnlineListeners.delete(listener);
  };

  reportRequestOutcome(outcome: RequestOutcome): void {
    if (outcome === 'answered') {
      this.recordAnswer();
    } else {
      this.recordFailure();
    }
  }

  reportSystemNetwork({ hasNetwork, isInternetUnreachable }: SystemNetworkReport): void {
    const isNetworkBack = hasNetwork && !this.systemHasNetwork;
    this.systemHasNetwork = hasNetwork;
    this.isInternetUnreachable = isInternetUnreachable;

    if (!hasNetwork) {
      this.startNoNetworkConfirmation();
      return;
    }

    this.forgetNoNetwork();

    // Failures on the network that went away say nothing about the new one.
    if (isNetworkBack || (this.isFailureEvidenceOld && !isInternetUnreachable)) {
      this.forgetFailures();
    }

    this.updateStatus();

    if (isNetworkBack) {
      this.announceBackOnline();
    }
  }

  /**
   * Drops all evidence of being offline. For the app's return to the foreground: the system may
   * block the network of apps in the background, so what happened there says nothing about now.
   */
  startAfresh(): void {
    this.forgetNoNetwork();
    this.forgetFailures();
    this.updateStatus();
  }

  private recordAnswer(): void {
    const wasOffline = this.isCurrentlyOffline;
    this.forgetNoNetwork();
    this.forgetFailures();
    this.updateStatus();

    if (wasOffline) {
      this.announceBackOnline();
    }
  }

  private recordFailure(): void {
    const now = this.timing.now();
    const timeSinceLastFailure = now - this.lastFailureAt;
    const isRelated =
      this.relatedFailureCount > 0 && timeSinceLastFailure <= RELATED_FAILURES_WINDOW_MILLISECONDS;

    if (isRelated && timeSinceLastFailure < FAILURE_BURST_MILLISECONDS) {
      return;
    }

    this.relatedFailureCount = isRelated ? this.relatedFailureCount + 1 : 1;
    this.lastFailureAt = now;

    if (this.relatedFailureCount >= FAILURES_MEANING_OFFLINE) {
      this.doRequestsKeepFailing = true;
    }

    if (this.doRequestsKeepFailing) {
      this.restartFailureExpiry();
      this.updateStatus();
    }
  }

  private startNoNetworkConfirmation(): void {
    if (this.isNoNetworkConfirmed || this.cancelNoNetworkConfirmation) {
      return;
    }

    this.cancelNoNetworkConfirmation = this.timing.schedule(() => {
      this.cancelNoNetworkConfirmation = null;
      this.isNoNetworkConfirmed = true;
      this.updateStatus();
    }, NO_NETWORK_CONFIRMATION_MILLISECONDS);
  }

  private forgetNoNetwork(): void {
    this.cancelNoNetworkConfirmation?.();
    this.cancelNoNetworkConfirmation = null;
    this.isNoNetworkConfirmed = false;
  }

  private restartFailureExpiry(): void {
    this.cancelFailureExpiry?.();
    this.isFailureEvidenceOld = false;
    this.cancelFailureExpiry = this.timing.schedule(() => {
      this.isFailureEvidenceOld = true;

      if (!this.isInternetUnreachable) {
        this.forgetFailures();
        this.updateStatus();
      }
    }, FAILURE_EVIDENCE_LIFETIME_MILLISECONDS);
  }

  private forgetFailures(): void {
    this.cancelFailureExpiry?.();
    this.cancelFailureExpiry = null;
    this.isFailureEvidenceOld = false;
    this.relatedFailureCount = 0;
    this.doRequestsKeepFailing = false;
  }

  private updateStatus(): void {
    const isOffline = this.isNoNetworkConfirmed || this.doRequestsKeepFailing;

    if (isOffline !== this.isCurrentlyOffline) {
      this.isCurrentlyOffline = isOffline;
      this.statusListeners.forEach((listener) => listener());
    }
  }

  /** Announces now, or once the interval since the last time has passed if still online then. */
  private announceBackOnline(): void {
    if (this.isBackOnlineDelayed) {
      return;
    }

    const remainingInterval =
      this.lastBackOnlineAt + BACK_ONLINE_INTERVAL_MILLISECONDS - this.timing.now();

    if (remainingInterval <= 0) {
      this.notifyBackOnline();
      return;
    }

    this.isBackOnlineDelayed = true;
    this.timing.schedule(() => {
      this.isBackOnlineDelayed = false;

      if (!this.isCurrentlyOffline) {
        this.notifyBackOnline();
      }
    }, remainingInterval);
  }

  private notifyBackOnline(): void {
    this.lastBackOnlineAt = this.timing.now();
    this.backOnlineListeners.forEach((listener) => listener());
  }
}

/** The one monitor of the app: every request reports to it and every screen reads it. */
export const connectivityMonitor = new ConnectivityMonitor();
