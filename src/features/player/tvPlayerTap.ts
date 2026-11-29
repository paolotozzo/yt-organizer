import { requireOptionalNativeModule } from 'expo';

type TvPlayerTapNativeModule = {
  tapAsync: (viewTag: number, xFraction: number, yFraction: number) => Promise<void>;
};

const nativeModule = requireOptionalNativeModule<TvPlayerTapNativeModule>('TvPlayerTap');

/**
 * Taps the native view `viewTag` (from findNodeHandle) at a point given as fractions of its width
 * and height. Android only; elsewhere, or in a build without the module, it does nothing.
 */
export async function tapView(viewTag: number, xFraction: number, yFraction: number): Promise<void> {
  await nativeModule?.tapAsync(viewTag, xFraction, yFraction);
}
