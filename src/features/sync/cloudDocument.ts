/**
 * The plain JSON shape of one synced store in Firestore, and how one version of it is turned
 * into the smallest write that makes the cloud copy match another.
 *
 * Maps (plain objects) are merged key by key, so two devices that change different entries of
 * the same store, such as two videos' progress, never overwrite each other. Arrays and other
 * values are written whole.
 */

export type CloudValue =
  | string
  | number
  | boolean
  | null
  | CloudValue[]
  | { [key: string]: CloudValue };

export type CloudDocument = { [key: string]: CloudValue };

/**
 * Set by VidBento's daily cleanup on a store's document when it removed YouTube data the cloud
 * may not keep past 30 days without a check, such as the channels of topics of an account not
 * seen for that long (see firebase/functions/src/topicChannelCleanup.ts). The devices still hold
 * that data: the first one to check it with YouTube again brings it back and removes the mark.
 */
export const EXPIRED_DATA_REMOVED_FIELD = 'expiredDataRemovedAt';

export function wasExpiredDataRemoved(data: unknown): boolean {
  return isCloudMap(data) && data[EXPIRED_DATA_REMOVED_FIELD] != null;
}

/** Marks a key the write removes from the cloud copy. */
export const DELETED_FIELD = Symbol('deletedField');

export type CloudPatchValue = CloudValue | typeof DELETED_FIELD | CloudPatch;

/** A write merged into the cloud copy: only the keys it names change. */
export type CloudPatch = { [key: string]: CloudPatchValue };

type CloudDiffOptions = {
  /**
   * Whether a removed entry at this path is kept as a tombstone instead of deleted, so a device
   * that still edits it offline can't bring it back, e.g. ['topics', topicId].
   */
  isTombstonedPath?: (path: readonly string[]) => boolean;
  /** When the removal happened, in epoch milliseconds, written as the tombstone's `deletedAt`. */
  now?: number;
};

/**
 * The patch that turns `previous` into `next` when merged into it, or null when they are equal.
 * Removed keys become DELETED_FIELD, or `{ deletedAt }` at tombstoned paths.
 */
export function diffCloudDocuments(
  previous: CloudDocument,
  next: CloudDocument,
  options: CloudDiffOptions = {},
): CloudPatch | null {
  return diffMaps(previous, next, [], options);
}

function diffMaps(
  previous: { [key: string]: CloudValue },
  next: { [key: string]: CloudValue },
  path: readonly string[],
  options: CloudDiffOptions,
): CloudPatch | null {
  const patch: CloudPatch = {};

  for (const [key, nextValue] of Object.entries(next)) {
    const previousValue = previous[key];

    if (previousValue === undefined) {
      patch[key] = nextValue;
    } else if (isCloudMap(previousValue) && isCloudMap(nextValue)) {
      const nestedPatch = diffMaps(previousValue, nextValue, [...path, key], options);

      if (nestedPatch) {
        patch[key] = nestedPatch;
      }
    } else if (!areCloudValuesEqual(previousValue, nextValue)) {
      patch[key] = nextValue;
    }
  }

  for (const key of Object.keys(previous)) {
    if (!(key in next)) {
      patch[key] = options.isTombstonedPath?.([...path, key])
        ? { deletedAt: options.now ?? Date.now() }
        : DELETED_FIELD;
    }
  }

  return Object.keys(patch).length > 0 ? patch : null;
}

export function isCloudMap(value: unknown): value is { [key: string]: CloudValue } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function areCloudValuesEqual(first: CloudValue, second: CloudValue): boolean {
  if (first === second) {
    return true;
  }

  if (Array.isArray(first) && Array.isArray(second)) {
    return (
      first.length === second.length &&
      first.every((item, index) => areCloudValuesEqual(item, second[index]))
    );
  }

  if (isCloudMap(first) && isCloudMap(second)) {
    const firstKeys = Object.keys(first);
    return (
      firstKeys.length === Object.keys(second).length &&
      firstKeys.every((key) => key in second && areCloudValuesEqual(first[key], second[key]))
    );
  }

  return false;
}

/** The entries of a map field that are maps themselves and not tombstones, by key. */
export function readLiveEntries(value: unknown): [string, { [key: string]: CloudValue }][] {
  if (!isCloudMap(value)) {
    return [];
  }

  return Object.entries(value).filter(
    (entry): entry is [string, { [key: string]: CloudValue }] =>
      isCloudMap(entry[1]) && entry[1].deletedAt === undefined,
  );
}

export function readString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

export function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function readNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function readStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/** The keys of a map whose values are numbers, e.g. video ids with when they were saved. */
export function readNumberMap(value: unknown): Record<string, number> {
  if (!isCloudMap(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === 'number' && Number.isFinite(entry[1]),
    ),
  );
}
