import { describe, expect, it } from '@jest/globals';

import type { FolderLibrary } from '@/features/folders/folderLibrary';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';

import {
  getChannelsOfTopics,
  getLatestUploadsChannelIds,
  isFilteringChannels,
  MAX_UNASSIGNED_LATEST_UPLOADS_CHANNELS,
  NO_CHANNEL_BROWSER_FILTER,
  resolveTopicKeys,
  UNASSIGNED_TOPIC_KEY,
} from './channelBrowserFilter';

function buildChannel(channelId: string): SubscribedChannel {
  return { channelId, title: channelId, description: '', thumbnailUrl: null, newItemCount: 0 };
}

function channelIdsOf(channels: readonly SubscribedChannel[]): string[] {
  return channels.map((channel) => channel.channelId);
}

const channels = ['tech1', 'both', 'news1', 'loose1', 'tech2', 'loose2'].map(buildChannel);

const library: FolderLibrary = {
  folders: [
    { id: 'tech', name: 'Tech', isPinned: false, pinnedChannelIds: ['tech2'] },
    { id: 'news', name: 'News', isPinned: false, pinnedChannelIds: [] },
  ],
  folderIdsByChannelId: {
    tech1: ['tech'],
    tech2: ['tech'],
    both: ['tech', 'news'],
    news1: ['news'],
  },
};

describe('isFilteringChannels', () => {
  it('is off for the whole list, and on for keywords or a topic', () => {
    expect(isFilteringChannels(NO_CHANNEL_BROWSER_FILTER)).toBe(false);
    expect(isFilteringChannels({ topicKeys: [], query: 'news' })).toBe(true);
    expect(isFilteringChannels({ topicKeys: ['tech'], query: '' })).toBe(true);
  });
});

describe('getChannelsOfTopics', () => {
  it('lists every channel when no topic is chosen', () => {
    expect(channelIdsOf(getChannelsOfTopics(library, channels, []))).toEqual(
      channelIdsOf(channels),
    );
  });

  it("keeps one topic's own order, pinned channels first", () => {
    expect(channelIdsOf(getChannelsOfTopics(library, channels, ['tech']))).toEqual([
      'tech2',
      'tech1',
      'both',
    ]);
  });

  it('lists the channels of any chosen topic once each, in the inbox order', () => {
    expect(
      channelIdsOf(getChannelsOfTopics(library, channels, ['news', UNASSIGNED_TOPIC_KEY])),
    ).toEqual(['both', 'news1', 'loose1', 'loose2']);
  });
});

describe('getLatestUploadsChannelIds', () => {
  it('reads the channels in any topic when no topic is chosen', () => {
    expect(getLatestUploadsChannelIds(library, channels, [])).toEqual([
      'tech1',
      'both',
      'news1',
      'tech2',
    ]);
  });

  it('caps the Unassigned channels it reads, but not the topics beside them', () => {
    const manyLoose = Array.from({ length: MAX_UNASSIGNED_LATEST_UPLOADS_CHANNELS + 5 }, (_, n) =>
      buildChannel(`loose${n}`),
    );
    const channelIds = getLatestUploadsChannelIds(
      library,
      [...manyLoose, buildChannel('news1')],
      ['news', UNASSIGNED_TOPIC_KEY],
    );

    expect(channelIds).toHaveLength(MAX_UNASSIGNED_LATEST_UPLOADS_CHANNELS + 1);
    expect(channelIds).toContain('news1');
    expect(channelIds).not.toContain(`loose${MAX_UNASSIGNED_LATEST_UPLOADS_CHANNELS}`);
  });
});

describe('resolveTopicKeys', () => {
  it('drops deleted topics, and Unassigned once nothing is left in it', () => {
    expect(resolveTopicKeys(library, ['news', 'gone', UNASSIGNED_TOPIC_KEY], false)).toEqual([
      'news',
    ]);
  });
});
