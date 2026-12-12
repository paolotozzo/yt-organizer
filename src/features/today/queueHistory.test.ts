import { describe, expect, it } from '@jest/globals';

import {
  createEmptyQueueHistory,
  isHeldBackFromQueue,
  parseQueueHistory,
  PASSED_OVER_HOLD_BACK_MILLISECONDS,
  pruneQueueHistory,
  QUEUE_HISTORY_MAX_AGE_MILLISECONDS,
  recordPassedOver,
  recordRemovedFromQueue,
} from './queueHistory';

const NOW = Date.parse('2026-12-12T18:00:00Z');
const HOUR = 60 * 60 * 1000;

describe('isHeldBackFromQueue', () => {
  it('holds back a video taken out with Not for me', () => {
    const history = recordRemovedFromQueue(createEmptyQueueHistory(), 'a', NOW);

    expect(isHeldBackFromQueue(history, 'a', NOW + 10 * 24 * HOUR)).toBe(true);
    expect(isHeldBackFromQueue(history, 'b', NOW)).toBe(false);
  });

  it('holds back a video passed over three times, for a few days', () => {
    let history = createEmptyQueueHistory();
    history = recordPassedOver(history, ['a'], NOW - 2 * HOUR);
    history = recordPassedOver(history, ['a'], NOW - HOUR);

    expect(isHeldBackFromQueue(history, 'a', NOW)).toBe(false);

    history = recordPassedOver(history, ['a'], NOW);

    expect(isHeldBackFromQueue(history, 'a', NOW + HOUR)).toBe(true);
    expect(isHeldBackFromQueue(history, 'a', NOW + PASSED_OVER_HOLD_BACK_MILLISECONDS)).toBe(false);
  });
});

describe('pruneQueueHistory', () => {
  it('drops entries that have not changed for longer than any queue looks back', () => {
    let history = recordRemovedFromQueue(createEmptyQueueHistory(), 'old', NOW);
    history = recordPassedOver(history, ['recent'], NOW + 5 * 24 * HOUR);

    const pruned = pruneQueueHistory(history, NOW + QUEUE_HISTORY_MAX_AGE_MILLISECONDS + HOUR);

    expect(Object.keys(pruned.entriesByVideoId)).toEqual(['recent']);
  });
});

describe('parseQueueHistory', () => {
  it('reads a stored history and skips malformed entries', () => {
    const stored = JSON.stringify({
      entriesByVideoId: {
        a: { timesPassedOver: 1, lastPassedOverAt: NOW, removedAt: null },
        broken: { timesPassedOver: 'many' },
      },
    });

    expect(Object.keys(parseQueueHistory(stored, NOW).entriesByVideoId)).toEqual(['a']);
  });

  it('starts empty when the stored value is not a history', () => {
    expect(parseQueueHistory('not json', NOW)).toEqual(createEmptyQueueHistory());
    expect(parseQueueHistory('[]', NOW)).toEqual(createEmptyQueueHistory());
  });
});
