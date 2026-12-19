/**
 * Every language's text, one JSON file per area of the app, merged into i18next's single
 * "translation" namespace so keys read as `area.group.name`. English is complete; a key that
 * Italian or Spanish lacks falls back to English. Add an area's file to each language here.
 */
import enAuth from './locales/en/auth.json';
import enChannels from './locales/en/channels.json';
import enCommon from './locales/en/common.json';
import enDataStatus from './locales/en/dataStatus.json';
import enErrors from './locales/en/errors.json';
import enHome from './locales/en/home.json';
import enInbox from './locales/en/inbox.json';
import enNavigation from './locales/en/navigation.json';
import enPlayer from './locales/en/player.json';
import enPlaylists from './locales/en/playlists.json';
import enPro from './locales/en/pro.json';
import enSavedLists from './locales/en/savedLists.json';
import enSettings from './locales/en/settings.json';
import enSync from './locales/en/sync.json';
import enToday from './locales/en/today.json';
import enTopics from './locales/en/topics.json';
import enUserData from './locales/en/userData.json';
import enVideos from './locales/en/videos.json';
import enYourList from './locales/en/yourList.json';
import itAuth from './locales/it/auth.json';
import itChannels from './locales/it/channels.json';
import itCommon from './locales/it/common.json';
import itDataStatus from './locales/it/dataStatus.json';
import itErrors from './locales/it/errors.json';
import itHome from './locales/it/home.json';
import itInbox from './locales/it/inbox.json';
import itNavigation from './locales/it/navigation.json';
import itPlayer from './locales/it/player.json';
import itPlaylists from './locales/it/playlists.json';
import itPro from './locales/it/pro.json';
import itSavedLists from './locales/it/savedLists.json';
import itSettings from './locales/it/settings.json';
import itSync from './locales/it/sync.json';
import itToday from './locales/it/today.json';
import itTopics from './locales/it/topics.json';
import itUserData from './locales/it/userData.json';
import itVideos from './locales/it/videos.json';
import itYourList from './locales/it/yourList.json';
import esAuth from './locales/es/auth.json';
import esChannels from './locales/es/channels.json';
import esCommon from './locales/es/common.json';
import esDataStatus from './locales/es/dataStatus.json';
import esErrors from './locales/es/errors.json';
import esHome from './locales/es/home.json';
import esInbox from './locales/es/inbox.json';
import esNavigation from './locales/es/navigation.json';
import esPlayer from './locales/es/player.json';
import esPlaylists from './locales/es/playlists.json';
import esPro from './locales/es/pro.json';
import esSavedLists from './locales/es/savedLists.json';
import esSettings from './locales/es/settings.json';
import esSync from './locales/es/sync.json';
import esToday from './locales/es/today.json';
import esTopics from './locales/es/topics.json';
import esUserData from './locales/es/userData.json';
import esVideos from './locales/es/videos.json';
import esYourList from './locales/es/yourList.json';

export const englishTranslation = {
  auth: enAuth,
  channels: enChannels,
  common: enCommon,
  dataStatus: enDataStatus,
  errors: enErrors,
  home: enHome,
  inbox: enInbox,
  navigation: enNavigation,
  player: enPlayer,
  playlists: enPlaylists,
  pro: enPro,
  savedLists: enSavedLists,
  settings: enSettings,
  sync: enSync,
  today: enToday,
  topics: enTopics,
  userData: enUserData,
  videos: enVideos,
  yourList: enYourList,
};

const italianTranslation = {
  auth: itAuth,
  channels: itChannels,
  common: itCommon,
  dataStatus: itDataStatus,
  errors: itErrors,
  home: itHome,
  inbox: itInbox,
  navigation: itNavigation,
  player: itPlayer,
  playlists: itPlaylists,
  pro: itPro,
  savedLists: itSavedLists,
  settings: itSettings,
  sync: itSync,
  today: itToday,
  topics: itTopics,
  userData: itUserData,
  videos: itVideos,
  yourList: itYourList,
};

const spanishTranslation = {
  auth: esAuth,
  channels: esChannels,
  common: esCommon,
  dataStatus: esDataStatus,
  errors: esErrors,
  home: esHome,
  inbox: esInbox,
  navigation: esNavigation,
  player: esPlayer,
  playlists: esPlaylists,
  pro: esPro,
  savedLists: esSavedLists,
  settings: esSettings,
  sync: esSync,
  today: esToday,
  topics: esTopics,
  userData: esUserData,
  videos: esVideos,
  yourList: esYourList,
};

export const resources = {
  en: { translation: englishTranslation },
  it: { translation: italianTranslation },
  es: { translation: spanishTranslation },
};
