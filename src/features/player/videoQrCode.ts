import createQrCode from 'qrcode-generator';

import { buildVideoUrl } from '@/features/videos/channelVideo';

/** Picks the smallest code the link fits in. */
const SMALLEST_FITTING_TYPE = 0;
/** Recovers about 15% of a damaged code, the usual choice for codes shown on a screen. */
const ERROR_CORRECTION_LEVEL = 'M';
/** Image pixels per square: sharp on a 1080p TV, yet quick to draw on a Chromecast. */
const SQUARE_SIZE = 6;
/** The white margin the QR standard asks for, so cameras find the code on a dark screen. */
const MARGIN_SQUARES = 4;

/** The video's YouTube link as a QR code, black on white: the data URI of a square image. */
export function createVideoQrCodeUri(videoId: string): string {
  const qrCode = createQrCode(SMALLEST_FITTING_TYPE, ERROR_CORRECTION_LEVEL);
  qrCode.addData(buildVideoUrl(videoId));
  qrCode.make();

  return qrCode.createDataURL(SQUARE_SIZE, MARGIN_SQUARES * SQUARE_SIZE);
}
