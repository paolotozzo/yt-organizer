import { describe, expect, it } from '@jest/globals';

import { savedVideoLibraryCloudAdapter } from './savedVideoLibraryCloud';
import type { SavedVideoLibrary } from './savedVideoLists';
import { buildSavedVideo } from './savedVideoTestData';

const adapter = savedVideoLibraryCloudAdapter;

describe('savedVideoLibraryCloudAdapter', () => {
  it('uses local details and leaves videos without them awaiting details', () => {
    const localLibrary: SavedVideoLibrary = {
      lists: [
        { id: 'list-1', name: 'Later', videos: [buildSavedVideo('v1')], videosAwaitingDetails: [] },
      ],
    };
    const document = adapter.readDocument({
      lists: { 'list-1': { name: 'Later', order: 0, videos: { v1: 5, v2: 7 } } },
    });

    expect(adapter.fromDocument(document, localLibrary)).toEqual({
      lists: [
        {
          id: 'list-1',
          name: 'Later',
          videos: [{ ...buildSavedVideo('v1'), savedAt: 5 }],
          videosAwaitingDetails: [{ videoId: 'v2', savedAt: 7 }],
        },
      ],
    });
  });

  it('gives back the same library from its document', () => {
    const library: SavedVideoLibrary = {
      lists: [
        {
          id: 'list-1',
          name: 'Later',
          videos: [buildSavedVideo('v1')],
          videosAwaitingDetails: [{ videoId: 'v2', savedAt: 3 }],
        },
      ],
    };

    expect(adapter.fromDocument(adapter.toDocument(library), library)).toEqual(library);
  });

  it('merges lists with the same name on a first sync, keeping the earlier save time', () => {
    const local = adapter.readDocument({
      lists: {
        'local-1': { name: 'later', order: 0, videos: { v1: 10, v3: 30 } },
        'local-2': { name: 'Recipes', order: 1, videos: { v4: 40 } },
      },
    });
    const cloud = adapter.readDocument({
      lists: { 'cloud-1': { name: 'Later', order: 0, videos: { v1: 5, v2: 20 } } },
    });

    expect(adapter.mergeForFirstSync(local, cloud)).toEqual({
      lists: {
        'cloud-1': { name: 'Later', order: 0, videos: { v1: 5, v2: 20, v3: 30 } },
        'local-2': { name: 'Recipes', order: 1, videos: { v4: 40 } },
      },
    });
  });
});
