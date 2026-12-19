import { IndexedDbKeyValueStore } from './indexedDbKeyValueStore';

/**
 * AsyncStorage for the web app, kept in IndexedDB. Metro gives web bundles this module in place
 * of `@react-native-async-storage/async-storage` (see metro.config.js), whose web version uses
 * localStorage and would run out of room. It has the same methods the app calls.
 */
const webAsyncStorage = new IndexedDbKeyValueStore('vidbento-async-storage');

export default webAsyncStorage;
