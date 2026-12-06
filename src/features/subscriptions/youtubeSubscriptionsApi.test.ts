import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';

import { fetchSubscribedChannelSet } from './youtubeSubscriptionsApi';

jest.mock('@/features/youtube/youtubeApiClient', () => ({ fetchYoutubeResource: jest.fn() }));

const mockFetchYoutubeResource = jest.mocked(fetchYoutubeResource);

function subscription(channelId: string) {
  return { snippet: { title: channelId, resourceId: { channelId } } };
}

/** Answers subscriptions.list with one page per order. */
function answerWith(pagesByOrder: Record<string, { ids: string[]; totalResults?: number }>) {
  mockFetchYoutubeResource.mockImplementation((async (
    _token: string,
    _resource: string,
    query: Record<string, string>,
  ) => {
    const page = pagesByOrder[query.order];
    return {
      items: page.ids.map(subscription),
      ...(page.totalResults === undefined ? {} : { pageInfo: { totalResults: page.totalResults } }),
    };
  }) as typeof fetchYoutubeResource);
}

const fetchedIds = async () =>
  (await fetchSubscribedChannelSet('token')).map((channel) => channel.channelId);

beforeEach(() => {
  mockFetchYoutubeResource.mockReset();
});

describe('fetchSubscribedChannelSet', () => {
  it('uses the relevance listing alone when it has every channel', async () => {
    answerWith({ relevance: { ids: ['a', 'b', 'c'], totalResults: 3 } });

    expect(await fetchedIds()).toEqual(['a', 'b', 'c']);
    expect(mockFetchYoutubeResource).toHaveBeenCalledTimes(1);
  });

  it('adds the channels an alphabetical pass finds when relevance comes back short', async () => {
    answerWith({
      relevance: { ids: ['a', 'c'], totalResults: 3 },
      alphabetical: { ids: ['a', 'b'], totalResults: 3 },
    });

    expect(await fetchedIds()).toEqual(['a', 'c', 'b']);
  });

  it('trusts the relevance listing when YouTube gives no total', async () => {
    answerWith({ relevance: { ids: ['a'] } });

    expect(await fetchedIds()).toEqual(['a']);
    expect(mockFetchYoutubeResource).toHaveBeenCalledTimes(1);
  });
});
