// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/**
 * When Metro runs for the Google TV app (`npm run start:tv`, which sets EXPO_TV=1), files named
 * `*.tv.tsx` (or `.tv.ts`, `.android.tv.tsx`, ...) replace their phone counterparts. Phone bundles
 * never see them. Keep `.tv` files out of `src/app`: Expo Router would treat them as extra routes.
 */
function prependTvSourceExtensions(sourceExts) {
  return [...sourceExts.map((extension) => `tv.${extension}`), ...sourceExts];
}

if (['1', 'true'].includes(process.env.EXPO_TV ?? '')) {
  config.resolver.sourceExts = prependTvSourceExtensions(config.resolver.sourceExts);
}

module.exports = config;
