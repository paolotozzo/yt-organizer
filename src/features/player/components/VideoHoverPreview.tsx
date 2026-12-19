import type { ReactNode } from 'react';

import type {
  PreviewThumbnailRef,
  VideoHoverPreviewHandlers,
  VideoHoverPreviewTarget,
} from './videoHoverPreviewContract';

export type { VideoHoverPreviewTarget } from './videoHoverPreviewContract';

/** Hover previews need a mouse, so only the web app has them (see VideoHoverPreview.web.tsx). */
export function VideoHoverPreviewProvider({ children }: { children: ReactNode }) {
  return children;
}

const NO_PREVIEW: VideoHoverPreviewHandlers = {};

/** Phones and TVs have no mouse to rest on a thumbnail, so their cards preview nothing. */
export function useVideoHoverPreview(
  _target: VideoHoverPreviewTarget | null,
  _thumbnailRef: PreviewThumbnailRef,
): VideoHoverPreviewHandlers {
  return NO_PREVIEW;
}
