import type { ProAccess } from './proAccess';

const DAY_MS = 24 * 60 * 60 * 1000;

/** What Home says about the trial: that it is about to end, that it ends today, that it ended. */
export type TrialNotice = 'endsSoon' | 'endsToday' | 'ended';

/** How long before the trial ends Home starts to mention it. */
const NOTICE_PERIOD_MS = 2 * DAY_MS;

/**
 * The notice Home shows now, or null. Closing one hides only that one, so someone who closed
 * "ends soon" is told once more on the last day and once when the trial is over.
 */
export function findTrialNotice(
  access: ProAccess,
  closedNotices: readonly string[],
  now: number,
): TrialNotice | null {
  const notice = findCurrentNotice(access, now);
  return notice && !closedNotices.includes(notice) ? notice : null;
}

function findCurrentNotice(access: ProAccess, now: number): TrialNotice | null {
  // Before the server has answered, the app only guesses the plan.
  if (!access.isConfirmed) {
    return null;
  }

  if (access.tier === 'free') {
    return 'ended';
  }

  if (access.tier !== 'trial' || access.trialEndsAt === null) {
    return null;
  }

  const timeLeft = access.trialEndsAt - now;

  if (timeLeft <= DAY_MS) {
    return 'endsToday';
  }

  return timeLeft <= NOTICE_PERIOD_MS ? 'endsSoon' : null;
}
