import type { ConfigContext, ExpoConfig } from 'expo/config';

const APP_IDENTIFIER = 'com.vidbento.app';
const DARK_BACKGROUND_COLOR = '#0F0F12';

/**
 * `EXPO_TV=1` switches prebuild, Metro and EAS to the Google TV app (see `npm run start:tv`
 * and the `*_tv` profiles in eas.json). The same variable is read by `@react-native-tvos/config-tv`.
 */
const IS_TV_BUILD = ['1', 'true'].includes(process.env.EXPO_TV ?? '');

/** EAS project created with `eas init` (a public identifier, not a secret). */
const EAS_PROJECT_ID = 'a1ac9132-586b-4669-9973-364a2cfca2a7';

/**
 * OAuth client IDs from the Google Cloud project "ty-organizer" (Google Auth Platform > Clients).
 * They are public identifiers, not secrets: they ship inside every app binary. The app reads
 * them at runtime through `src/config/googleOAuthConfig.ts`. Android needs no ID here, because
 * Google matches the app by package name and signing certificate SHA-1.
 */
const GOOGLE_OAUTH_CLIENT_IDS = {
  webClientId: '1036670238058-qbs1dnuu6vsiankrgg5ra8atp1rk2dbq.apps.googleusercontent.com',
  iosClientId: '1036670238058-luc4tosvq6upbji26jq8ldc5o4frndo5.apps.googleusercontent.com',
};

/**
 * Google Sign-In on iOS needs the "reversed" iOS client ID registered as a URL scheme,
 * e.g. `com.googleusercontent.apps.1234-abcd` for client ID `1234-abcd.apps.googleusercontent.com`.
 */
function buildGoogleIosUrlScheme(iosClientId: string): string {
  const clientIdPrefix = iosClientId.replace('.apps.googleusercontent.com', '');
  return `com.googleusercontent.apps.${clientIdPrefix}`;
}

/**
 * The Google TV app signs in with Google's device flow ("TVs and Limited Input devices" client).
 * Its secret is not confidential for installed apps (Google documents this), but it is still kept
 * out of git: set it in `.env.local` locally and as an EAS environment variable for cloud builds.
 */
function buildGoogleTvOAuthConfig() {
  return {
    clientId: process.env.GOOGLE_TV_OAUTH_CLIENT_ID ?? '',
    clientSecret: process.env.GOOGLE_TV_OAUTH_CLIENT_SECRET ?? '',
  };
}

function buildExtraConfig(): ExpoConfig['extra'] {
  return {
    googleOAuth: GOOGLE_OAUTH_CLIENT_IDS,
    ...(IS_TV_BUILD ? { googleTvOAuth: buildGoogleTvOAuthConfig() } : {}),
    eas: { projectId: EAS_PROJECT_ID },
  };
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'VidBento',
  owner: 'paolo.tozzo',
  slug: 'yt-organizer',
  scheme: 'vidbento',
  version: '1.0.0',
  // TVs have a single fixed orientation; locking portrait there would rotate the app sideways.
  orientation: IS_TV_BUILD ? 'default' : 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: DARK_BACKGROUND_COLOR,
  ios: {
    bundleIdentifier: APP_IDENTIFIER,
    supportsTablet: true,
    // Firebase project "ty-organizer" (sync), app "VidBento iOS". Kept out of git like the Android file.
    googleServicesFile: './GoogleService-Info.plist',
  },
  android: {
    package: APP_IDENTIFIER,
    adaptiveIcon: {
      backgroundColor: DARK_BACKGROUND_COLOR,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Keeps topics, saved lists and cached YouTube data out of Google Drive backups, so no copy
    // outlives the 30-day limit or a Delete my data request (see vidbento.com/data-retention).
    allowBackup: false,
    // Firebase project "ty-organizer" (sync). Downloaded from the Firebase console and kept out of
    // git; the phone and TV apps share this package, so one file serves both.
    googleServicesFile: './google-services.json',
    // Permissions from Expo's manifest template and transitive libraries that no feature uses.
    // Play asks every requested permission to be declared and justified, so the app asks for none
    // of these. (Secure storage never uses requireAuthentication, so it needs no biometrics.)
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ],
  },
  web: {
    ...config.web,
    favicon: './assets/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-system-ui',
    [
      'expo-splash-screen',
      {
        backgroundColor: DARK_BACKGROUND_COLOR,
        image: './assets/splash-icon.png',
        imageWidth: 160,
      },
    ],
    'expo-web-browser',
    'expo-sqlite',
    'expo-secure-store',
    // Declares the app's languages, so Android 13+ and iOS offer them in the per-app language
    // setting. Keep in step with SUPPORTED_LANGUAGES in src/i18n/languages.ts. RTL stays off: no
    // supported language needs it and the layouts are not built for it.
    [
      'expo-localization',
      { supportedLocales: ['en', 'it', 'es'], supportsRTL: false },
    ],
    // Lets the player screen rotate while the rest of the app stays portrait.
    ['expo-screen-orientation', { initialOrientation: 'PORTRAIT_UP' }],
    // The YouTube cache outgrew AsyncStorage's 6 MB default on Android with hundreds of channels.
    ['./plugins/withAsyncStorageDatabaseSize', { sizeInMegabytes: 50 }],
    // Light navigation buttons on the dark app, instead of Android's white contrast strip.
    './plugins/withDarkAndroidNavigationBar',
    // Generates the Android TV / Apple TV native projects when EXPO_TV=1, and has no effect otherwise.
    ['@react-native-tvos/config-tv', { androidTVBanner: './assets/android-tv-banner.png' }],
    [
      '@react-native-google-signin/google-signin',
      { iosUrlScheme: buildGoogleIosUrlScheme(GOOGLE_OAUTH_CLIENT_IDS.iosClientId) },
    ],
    // Firebase Auth and Firestore for sync.
    '@react-native-firebase/app',
    '@react-native-firebase/auth',
    // Firebase Android 35 is compiled with Kotlin 2.4; React Native's default 2.2 can't read it.
    ['./plugins/withKotlinVersion', { version: '2.4.0' }],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: buildExtraConfig(),
});
