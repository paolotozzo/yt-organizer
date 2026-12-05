import { readUserDocument, writeUserDocument } from '@/features/userData/userDataDocuments';

import type { FolderLibrary } from './folderLibrary';
import { parseStoredFolderLibrary, serializeFolderLibrary } from './folderLibrarySerialization';

/**
 * Folders are stored on the device, one library per Google account, so two people sharing a
 * phone never see each other's folders. YouTube offers no API to store them remotely.
 */
export async function loadFolderLibrary(userId: string): Promise<FolderLibrary> {
  return parseStoredFolderLibrary(await readUserDocument('folderLibrary', userId));
}

export async function saveFolderLibrary(userId: string, library: FolderLibrary): Promise<void> {
  await writeUserDocument('folderLibrary', userId, serializeFolderLibrary(library));
}
