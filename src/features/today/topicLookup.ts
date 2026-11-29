import type { FolderLibrary } from '@/features/folders/folderLibrary';
import { getFolderNamesOfChannel } from '@/features/folders/folderLibrary';

/** The topics a set of channels is in, once each, in the topics' display order. */
export function getTopicNamesOfChannels(
  library: FolderLibrary,
  channelIds: readonly string[],
): string[] {
  const topicNames = new Set(
    channelIds.flatMap((channelId) => getFolderNamesOfChannel(library, channelId)),
  );
  return library.folders.map((folder) => folder.name).filter((name) => topicNames.has(name));
}
