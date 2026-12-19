import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';

/** The thumbnail a preview grows out of. */
export type PreviewThumbnailRef = RefObject<ComponentRef<typeof View> | null>;

/** A video a card offers to preview while the mouse rests on its thumbnail. */
export type VideoHoverPreviewTarget = {
  videoId: string;
  title: string;
  /** One quiet line under the title, e.g. the channel's name. */
  details: string;
  /** Opens the video's player screen, as a click on the card does. */
  onOpen: () => void;
};

/** The card's hover events, which start and cancel its preview. */
export type VideoHoverPreviewHandlers = {
  onHoverIn?: () => void;
  onHoverOut?: () => void;
};
