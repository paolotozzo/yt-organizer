import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearEndedAccess,
  ENDED_ACCESS_GRACE_PERIOD_MS,
  eraseDataOfAccountsDueForErasure,
  findAccountsDueForErasure,
  recordEndedAccess,
} from './endedAccessErasure';
import { deleteUserData } from './userDataStorage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('./userDataStorage', () => ({
  deleteUserData: jest.fn(async () => undefined),
}));

const DAY_MS = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 11, 13);

describe('findAccountsDueForErasure', () => {
  it('picks only accounts signed out for the whole grace period', () => {
    const endedAccessTimes = { stillWaiting: START - DAY_MS, overdue: START - 6 * DAY_MS };

    expect(findAccountsDueForErasure(endedAccessTimes, null, START)).toEqual(['overdue']);
  });

  it('never picks the account signed in now', () => {
    const endedAccessTimes = { current: START - 30 * DAY_MS };

    expect(findAccountsDueForErasure(endedAccessTimes, 'current', START)).toEqual([]);
  });
});

describe('eraseDataOfAccountsDueForErasure', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.mocked(deleteUserData).mockClear();
  });

  it('keeps the data of an account that signs in again within the grace period', async () => {
    await recordEndedAccess('person', START);
    await clearEndedAccess('person');

    await eraseDataOfAccountsDueForErasure({
      signedInUserId: null,
      now: START + ENDED_ACCESS_GRACE_PERIOD_MS,
    });

    expect(deleteUserData).not.toHaveBeenCalled();
  });

  it('erases an account that stayed signed out, counting from when access first ended', async () => {
    await recordEndedAccess('person', START);
    await recordEndedAccess('person', START + 2 * DAY_MS);

    await eraseDataOfAccountsDueForErasure({
      signedInUserId: null,
      now: START + ENDED_ACCESS_GRACE_PERIOD_MS,
    });
    await eraseDataOfAccountsDueForErasure({
      signedInUserId: null,
      now: START + 2 * ENDED_ACCESS_GRACE_PERIOD_MS,
    });

    expect(deleteUserData).toHaveBeenCalledTimes(1);
    expect(deleteUserData).toHaveBeenCalledWith('person', 'accessEnded');
  });
});
