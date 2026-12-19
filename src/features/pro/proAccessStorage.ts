import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';

import { readPaywallConfig } from './paywallConfig';
import type { ActiveTopicChoice, Entitlement, ServerAnswer } from './proAccess';

/**
 * What the device remembers about the account's access, so it starts offline with the right
 * features: the server's last answer and the Free account's active topics.
 */
export type StoredProAccess = {
  answer: ServerAnswer | null;
  /** When the device started waiting for its first answer (see computeUnconfirmedAccess). */
  waitingSince: number;
  activeTopicChoice: ActiveTopicChoice | null;
};

export async function loadProAccess(userId: string): Promise<StoredProAccess> {
  const fallback: StoredProAccess = { answer: null, waitingSince: Date.now(), activeTopicChoice: null };

  try {
    const storedValue = await readUserDocument('proAccess', userId);
    return storedValue ? parseStoredProAccess(JSON.parse(storedValue), fallback) : fallback;
  } catch (error) {
    console.warn('Could not read the stored Pro status', error);
    return fallback;
  }
}

export function saveProAccess(userId: string, stored: StoredProAccess): Promise<void> {
  return writeUserDocument('proAccess', userId, JSON.stringify(stored));
}

function parseStoredProAccess(value: unknown, fallback: StoredProAccess): StoredProAccess {
  if (!isRecord(value)) {
    return fallback;
  }

  const answer = isRecord(value.answer) ? value.answer : null;

  return {
    answer:
      answer && typeof answer.receivedAt === 'number'
        ? {
            config: readPaywallConfig(answer.config),
            entitlement: readEntitlement(answer.entitlement),
            receivedAt: answer.receivedAt,
          }
        : null,
    waitingSince:
      typeof value.waitingSince === 'number' ? value.waitingSince : fallback.waitingSince,
    activeTopicChoice: readActiveTopicChoice(value.activeTopicChoice),
  };
}

/** The entitlement from its stored or Firestore form; null when there is none. */
export function readEntitlement(value: unknown): Entitlement | null {
  if (!isRecord(value)) {
    return null;
  }

  return { trialStartedAt: readMillis(value.trialStartedAt), isPro: value.isPro === true };
}

/** The choice from its stored or Firestore form; null when there is none. */
export function readActiveTopicChoice(value: unknown): ActiveTopicChoice | null {
  if (!isRecord(value) || !Array.isArray(value.folderIds)) {
    return null;
  }

  return {
    folderIds: value.folderIds.filter((folderId): folderId is string => typeof folderId === 'string'),
    chosenByPerson: value.chosenByPerson === true,
    changedAt: readMillis(value.changedAt),
  };
}

/** Milliseconds from a stored number or a Firestore timestamp; null for a pending one. */
function readMillis(value: unknown): number | null {
  if (typeof value === 'number') {
    return value;
  }

  if (isRecord(value) && typeof value.toMillis === 'function') {
    return (value.toMillis as () => number)();
  }

  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
