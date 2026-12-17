# VidBento (yt-organizer)

VidBento organizes the YouTube channels you follow into topics and helps you watch what they
upload. It runs on Android and iOS phones and on Google TV, built with React Native and Expo.

The app only works with the user's subscriptions and playlists. It doesn't look at or change
the user's own channel, and it never posts, comments or subscribes on YouTube. The only thing it
changes there is which videos are in the user's playlists, when they tick or untick one.

## What the app does

The app has four tabs, plus a player and a settings screen.

- **Home.** Where the app opens: videos to continue, a random viewing plan for a chosen amount of
  time, made from this week's unplayed uploads in the user's topics, and the latest videos per
  topic.
- **Channels.** The user's YouTube subscriptions, filed under topics they create (a channel can be
  in several topics, like Gmail labels). Search by name, sort by relevance, unread, latest
  upload or A to Z, pin topics and channels, and drag topics to reorder them. Channels with no
  topic stay under "Unassigned". A channel's page has Videos, Shorts and Playlists tabs.
- **Topics.** Each topic as one feed: the newest uploads of all its channels, newest first.
- **Your list.** Every list of videos as a stacked thumbnail that opens it: Continue watching
  (videos started in the app and not finished, for 30 days), the lists the user keeps in the app,
  such as Watch later, then the user's own YouTube playlists. YouTube's own Watch later isn't among
  them, since YouTube doesn't let apps read it. Save (Save to on the TV's player) puts a video in
  any of these lists and playlists, or takes it out, with a checkbox for each.
- **Player.** Videos play in the app with YouTube's embedded player (the privacy-enhanced
  player for Made for Kids videos). It shows chapters from description timestamps and counts
  down to the next video in a list or plan. Share sends the video's link from the phone; the TV
  shows it as a QR code to scan. The TV's player has its own controls below the video, with
  subtitles and playback speed under Settings. The embedded player gives apps no way to change the
  audio track or the quality.
- **Settings.** Hide Shorts, Clear cached data, Sign out, Disconnect YouTube account (revokes
  the app's Google access and deletes the user's data on the device) and Delete my data.

Topics, lists, watch progress, the sort order and today's plan are the user's own data. They
are kept **on the device** (SQLite, one set per Google account) and aren't synced between
devices yet.

## Google permissions

| App | Scopes | Why |
| --- | --- | --- |
| Phone | `youtube.readonly` | Read the subscriptions, channels, playlists and videos the app shows |
| Phone | `youtube` | Add a video to the user's playlists or take it out (`playlistItems.insert` and `playlistItems.delete`), the only writes |
| Google TV | `youtube`, `openid`, `email`, `profile` | Google's device flow allows no read-only YouTube scope, so the TV uses the main one for the same features |

The list lives in `src/features/auth/youtubeScopes.ts`. Google's verification wants the narrowest
scopes that cover the shipped features, so add a scope only together with a feature that needs
it, and update the sign-in text (`src/features/auth/screens/SignInScreen*.tsx`) and this table.

## Caching YouTube data

Data from YouTube is cached on the device (AsyncStorage, per Google account), so the app opens
fast and spends little quota. Topic feeds and latest-upload checks read each channel's free
uploads feed (`youtube.com/feeds/videos.xml`), which costs no quota. Cache ages, retry delays and
request limits are all set in `src/features/youtube/freshnessPolicy.ts`:

| Data | Reused for |
| --- | --- |
| Subscription list and "new" counts | 6 hours (shown at once even when older, then replaced) |
| Unread ranking (relevance is the order of the subscription list) | 6 hours |
| Latest upload per channel | 1 hour (15 minutes on pull to refresh) |
| A channel's videos, a topic's feed, a playlist's first page | 1 hour |
| Your playlists and which videos are in them, a channel's playlists | 6 hours |
| A channel's banner and description | 24 hours |

- **One copy per account.** Screens read from three shared stores: `ChannelFeedStore` (feeds),
  `YoutubeResourceStore` (API data) and `VideoLengthStore`. Saved data shows first; only what is
  past its age is requested, once however many screens show it.
- **When data is checked:** when a screen opens or comes back in front, when the app returns to
  the foreground or is back online, and every 10 minutes while it is open
  (`src/features/refresh/DataRefreshTriggers.tsx`).
- **When a check fails**, the older data stays, the screen says so, and it is tried again with
  growing delays. Failing feeds never cause API requests on their own, except for a channel's
  page whose videos are over a day old.
- **Pull to refresh** asks YouTube again, except for feeds read in the last 2 minutes.
- **Trying out feed trouble.** Build with `EXPO_PUBLIC_SIMULATE_FEED_TROUBLE=0.5` to make half of
  the feed requests fail. Never set it for a store build.
- **Clear cached data** (Settings) deletes all cached YouTube data and reloads it. Topics and
  lists are kept.
- **30-day limit.** YouTube's API policies allow keeping API data for at most 30 days. Copies kept
  beyond the cache (in saved lists, watch progress, video lengths) are fetched again after 25
  days and deleted after 30 (`src/features/youtube/apiDataRetention.ts`).
- **Changing a data shape or the requested fields?** Bump `YOUTUBE_CACHE_SCHEMA_VERSION` in
  `src/features/youtube/youtubeDataCacheKeys.ts`. On the next launch every entry from an older
  version is deleted, so stale shapes are never read.

## Requirements

- Node.js 20+
- Xcode (for iOS) and/or Android Studio with an emulator or device (for Android)

Google Sign-In uses native code, so the app **does not run in Expo Go**. It runs as a
development build, which the commands below create.

## Setup

```sh
npm install
```

The Google OAuth client IDs live in `app.config.ts` (`GOOGLE_OAUTH_CLIENT_IDS`). They are public
identifiers, not secrets, so no environment setup is needed.

## Run

```sh
npm run ios       # builds and launches the iOS development build
npm run android   # builds and launches the Android development build
```

After the first native build, `npm start` is enough for JavaScript-only changes.
Rebuild with `npm run ios` / `npm run android` after adding native dependencies or
changing `app.config.ts`.

## Run on an Android phone (EAS development build)

This needs no Android Studio: Expo builds the APK in the cloud (free plan works).

```sh
npx eas-cli@latest login                                   # once, with your Expo account
npx eas-cli@latest build --profile development --platform android
```

The EAS project is already linked (`EAS_PROJECT_ID` in `app.config.ts`). When the build finishes, open its link on the phone,
install the APK (allow "install unknown apps" for your browser on MIUI), then run
`npm start` on the Mac and open the project from the development build.

EAS signs the APK with its own keystore, so its SHA-1 must be registered as an Android OAuth
client too. See it with `npx eas-cli@latest credentials -p android` (Keystore section).

## Run on Google TV

The project uses [react-native-tvos](https://github.com/react-native-tvos/react-native-tvos) in
place of `react-native`: it builds the phone app unchanged and, with `EXPO_TV=1`, the Google TV
app (`@react-native-tvos/config-tv` adds the TV launcher entry and banner at prebuild).

- **TV screens** are files named `*.tv.tsx` next to their phone versions (e.g.
  `SignInScreen.tv.tsx`). Metro only picks them when started with `EXPO_TV=1`, so phone bundles
  never include them. Route files in `src/app` just re-export a screen; keep `.tv` files out of
  `src/app`, where Expo Router would treat them as extra routes.
- **Sign-in** uses Google's device flow (a code entered at google.com/device), with the
  "VidBento TV" client (type "TVs and Limited Input devices"). Put its values in `.env.local`
  (git-ignored), and as EAS environment variables for cloud builds:

  ```sh
  GOOGLE_TV_OAUTH_CLIENT_ID=...apps.googleusercontent.com
  GOOGLE_TV_OAUTH_CLIENT_SECRET=...
  ```

  The device flow doesn't allow `youtube.readonly`, so the TV app asks for the main `youtube`
  scope (see Google permissions).
- **Build locally** (needs JDK 17 and the Android SDK, e.g. `brew install openjdk@17` and
  `brew install --cask android-commandlinetools`), with the TV connected over wireless debugging
  (`adb mdns services`, then `adb pair` / `adb connect`):

  ```sh
  npm run android:tv   # clean TV prebuild, build and install on the connected TV
  npm run start:tv     # Metro for the TV on port 8082
  npm run start:phone  # Metro for the phone on port 8083, both can run at once
  ```

  `android/` holds whichever variant was prebuilt last; `npm run android` prebuilds the phone
  variant again. EAS profiles `development_tv` and `preview_tv` build the TV app in the cloud.
- **See changes in seconds**: install a development app once, then keep Metro running. It shares its
  signing key and data with the release app, so either installs over the other.

  ```sh
  DEV=1 scripts/buildmac.sh phone                     # build on the build Mac, install and open
  DEV=1 OPEN_ONLY=1 scripts/install-android.sh phone  # open the installed app from Metro again
  scripts/install-android.sh phone                    # put the last release build back
  ```

  The development app only works while Metro runs on this Mac, on the same Wi-Fi. Native changes
  (a new native module, `app.config.ts`, `plugins/`) need a new one. It works on the TV too (`tv`),
  but a Chromecast HD is 4 to 5 times slower with it, so judge speed and focus on a release build.
- **Store builds**: `production` (phone) and `production_tv` (TV) both auto-increment the
  versionCode EAS keeps remotely (`appVersionSource: remote`). Phone and TV share the package
  name, so they share that counter and every build gets a versionCode no other build has, which
  Play requires when the phone and TV releases live in one listing.

  ```sh
  npx eas-cli@latest build --profile production --platform android
  npx eas-cli@latest build --profile production_tv --platform android
  ```

## Google Cloud configuration

| Item | Value |
| --- | --- |
| Project | `ty-organizer` |
| Consent screen | "VidBento", External, Testing (test users only) |
| Bundle id / package | `com.vidbento.app` (was `com.paolotozzo.ytorganizer` until 2026-12-17) |
| iOS client | `iosClientId` in `app.config.ts`, plus its reversed URL scheme |
| Web client | `webClientId` in `app.config.ts` (ID token audience) |
| Android clients | matched by package + SHA-1, no value needed in the app |
| TV client | "TVs and Limited Input devices", from `.env.local` (see Run on Google TV) |

Android sign-in only works when the APK's signing certificate SHA-1 is registered on an
Android client. A local `npm run android` build is signed with Expo's default debug key
(`5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`), which has its own client.
EAS builds and Play Store releases use different keys: add their SHA-1s as new Android
clients when you get there. Error `DEVELOPER_ERROR` on Android almost always means a
SHA-1 or package mismatch.

## Scripts

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (business logic only) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |

## Project structure

TV versions of screens sit next to the phone ones as `*.tv.tsx` (see Run on Google TV).

```
src/
  app/                    Expo Router routes; each file re-exports a screen
    (inbox)/(tabs)/       Home, Channels, Topics and Your list
    (inbox)/              Channel, topic, playlist, list, watch and settings screens
  components/             Shared UI components (tv/ for the TV ones)
  config/                 Runtime access to app config values
  features/auth/          Google sign-in (phone and TV device flow), session, YouTube scopes
  features/subscriptions/ The user's subscriptions from the YouTube Data API
  features/folders/       Topic library rules (pure, unit tested) and storage
  features/home/          Home: videos to continue, the daily plan and the latest per topic
  features/inbox/         Channels: channels under topics, search and selection
  features/sorting/       Channel sort orders and latest-upload checks
  features/channels/      A channel's page: profile and Videos, Shorts, Playlists tabs
  features/topics/        Topic feeds built from the channels' uploads feeds
  features/today/         The daily viewing plan
  features/savedLists/    Lists kept in the app (pure, unit tested) behind a store
  features/yourList/      The Your list tab: lists kept in the app and YouTube playlists together
  features/playlists/     The user's and channels' YouTube playlists, saving to them
  features/dataStatus/    What screens say about checks going on and failed refreshes
  features/network/       Whether the app is offline, judged by its own requests
  features/refresh/       When data on screen is checked again
  features/videos/        Video lists, lengths, formatting, the video card and save sheet
  features/player/        Embedded player, chapters, Up next, watch progress
  features/shorts/        Telling Shorts apart and Hide Shorts
  features/settings/      Settings, About, account actions, legal links
  features/userData/      On-device storage of the user's data and deleting it
  features/youtube/       YouTube Data API and feed clients, shared API data, on-device cache and data retention
  features/navigation/    Tab layouts for phone and TV
  theme/                  Colors and spacing
```
