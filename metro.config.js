// Learn more https://docs.expo.dev/guides/customizing-metro
const path = require('path');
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

/**
 * Modules that web bundles get in place of a library's own:
 * - AsyncStorage kept in IndexedDB; the library's web version uses localStorage, which runs out
 *   of room at 5 MB.
 * - Material Community Icons with only the icons the app uses, instead of a 1.3 MB font.
 */
const WEB_MODULE_REPLACEMENTS = {
  '@react-native-async-storage/async-storage': path.join(
    __dirname,
    'src/features/storage/webAsyncStorage.ts',
  ),
  '@expo/vector-icons/MaterialCommunityIcons': path.join(
    __dirname,
    'src/components/icons/webMaterialCommunityIcons.ts',
  ),
};

const resolveWithDefaults = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const webReplacement = platform === 'web' ? WEB_MODULE_REPLACEMENTS[moduleName] : undefined;

  if (webReplacement) {
    return { type: 'sourceFile', filePath: webReplacement };
  }

  return (resolveWithDefaults ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
