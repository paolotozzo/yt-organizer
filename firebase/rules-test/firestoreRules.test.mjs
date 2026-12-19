/**
 * Checks firebase/firestore.rules against the Firestore emulator: the synced library needs Pro,
 * a running trial or the paywall switched off; entitlements are read-only apart from starting
 * the trial once; Free accounts change their active topics once per activeTopicSwapDays.
 *
 * Run with `npm install && npm test` in this folder (the emulator needs Java 25 or later).
 */
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';

const env = await initializeTestEnvironment({
  projectId: 'demo-paywall',
  firestore: {
    rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    host: '127.0.0.1',
    port: 8085,
  },
});
const uid = 'google-1';
const db = env.authenticatedContext(uid).firestore();
const other = env.authenticatedContext('google-2').firestore();
const day = 24 * 60 * 60 * 1000;
let failureCount = 0;

/** Writes as the server does, past the rules. */
function admin(write) {
  return env.withSecurityRulesDisabled((context) => write(context.firestore()));
}

async function check(label, expectation) {
  try {
    await expectation;
    console.log('ok  ', label);
  } catch (error) {
    failureCount += 1;
    console.log('FAIL', label, error.message);
  }
}

// no entitlement: library denied
await check('library write denied without entitlement', assertFails(setDoc(doc(db,'users',uid,'library','topics'),{a:1})));
// client starts trial
await check('client creates trial with server time', assertSucceeds(setDoc(doc(db,'entitlements',uid),{trialStartedAt: serverTimestamp()})));
await check('client cannot recreate/update trial', assertFails(setDoc(doc(db,'entitlements',uid),{trialStartedAt: serverTimestamp()})));
await check('client cannot set isPro', assertFails(updateDoc(doc(db,'entitlements',uid),{isPro:true})));
await check('other cannot read entitlement', assertFails(getDoc(doc(other,'entitlements',uid))));
await check('owner reads entitlement', assertSucceeds(getDoc(doc(db,'entitlements',uid))));
await check('client cannot create with past date', assertFails(setDoc(doc(other,'entitlements','google-2'),{trialStartedAt: Timestamp.fromMillis(Date.now()-30*day)})));
await check('library write allowed in trial', assertSucceeds(setDoc(doc(db,'users',uid,'library','topics'),{a:1})));
await check('library read allowed in trial', assertSucceeds(getDoc(doc(db,'users',uid,'library','topics'))));
// expire trial
await admin(f => setDoc(doc(f,'entitlements',uid),{trialStartedAt: Timestamp.fromMillis(Date.now()-8*day)}));
await check('library write denied after trial', assertFails(setDoc(doc(db,'users',uid,'library','topics'),{a:2})));
await check('library read denied after trial', assertFails(getDoc(doc(db,'users',uid,'library','topics'))));
await check('library delete allowed after trial', assertSucceeds(deleteDoc(doc(db,'users',uid,'library','topics'))));
// config extends trial
await admin(f => setDoc(doc(f,'config','paywall'),{trialDays: 10}));
await check('longer trialDays in config re-opens sync', assertSucceeds(setDoc(doc(db,'users',uid,'library','topics'),{a:3})));
await admin(f => setDoc(doc(f,'config','paywall'),{trialDays: 7}));
await check('config readable by anyone', assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(),'config','paywall'))));
await check('config not writable', assertFails(setDoc(doc(db,'config','paywall'),{trialDays: 99})));
// pro
await admin(f => updateDoc(doc(f,'entitlements',uid),{isPro:true}));
await check('library write allowed for Pro', assertSucceeds(setDoc(doc(db,'users',uid,'library','topics'),{a:4})));
await admin(f => updateDoc(doc(f,'entitlements',uid),{isPro:false}));
// paywall off
await admin(f => setDoc(doc(f,'config','paywall'),{paywallEnabled:false}));
await check('paywall off allows sync', assertSucceeds(setDoc(doc(db,'users',uid,'library','topics'),{a:5})));
await admin(f => setDoc(doc(f,'config','paywall'),{paywallEnabled:true, freeTopicLimit: 2, activeTopicSwapDays: 7}));
// user record
await check('record lastSeen create', assertSucceeds(setDoc(doc(db,'users',uid),{googleUserId:'1', lastSeenAt: serverTimestamp(), lastSeenPlatform:'android'},{merge:true})));
await check('record dataDeletedAt', assertSucceeds(setDoc(doc(db,'users',uid),{dataDeletedAt: serverTimestamp()},{merge:true})));
await check('record other field denied', assertFails(setDoc(doc(db,'users',uid),{isPro:true},{merge:true})));
await check('other user cannot write record', assertFails(setDoc(doc(other,'users',uid),{lastSeenAt: serverTimestamp()},{merge:true})));
// active topics
const activeTopics = doc(db, 'activeTopics', uid);
await check('auto pick create', assertSucceeds(setDoc(activeTopics,{folderIds:['a','b'],changedAt:serverTimestamp(),chosenByPerson:false})));
await check('too many topics denied', assertFails(setDoc(activeTopics,{folderIds:['a','b','c'],changedAt:serverTimestamp(),chosenByPerson:true})));
await check('person replaces auto pick at once', assertSucceeds(setDoc(activeTopics,{folderIds:['c','d'],changedAt:serverTimestamp(),chosenByPerson:true})));
await check('second change within 7 days denied', assertFails(setDoc(activeTopics,{folderIds:['a','d'],changedAt:serverTimestamp(),chosenByPerson:true})));
await check('reset to auto denied', assertFails(setDoc(activeTopics,{folderIds:['a','d'],changedAt:serverTimestamp(),chosenByPerson:false})));
await check('fake old changedAt denied', assertFails(setDoc(activeTopics,{folderIds:['a','d'],changedAt:Timestamp.fromMillis(Date.now()-30*day),chosenByPerson:true})));
await check('delete denied', assertFails(deleteDoc(activeTopics)));
await admin(f => setDoc(doc(f,'activeTopics',uid),{folderIds:['c','d'],changedAt:Timestamp.fromMillis(Date.now()-8*day),chosenByPerson:true}));
await check('change after 7 days allowed', assertSucceeds(setDoc(activeTopics,{folderIds:['a','d'],changedAt:serverTimestamp(),chosenByPerson:true})));
await admin(f => updateDoc(doc(f,'entitlements',uid),{isPro:true}));
await check('Pro changes any time', assertSucceeds(setDoc(activeTopics,{folderIds:['a','b'],changedAt:serverTimestamp(),chosenByPerson:true})));
await check('deviceChecks delete ok', assertSucceeds(deleteDoc(doc(db,'users',uid,'deviceChecks','tv'))));
await check('deviceChecks write denied', assertFails(setDoc(doc(db,'users',uid,'deviceChecks','tv'),{a:1})));
await env.cleanup();
console.log(failureCount ? `${failureCount} FAILED` : 'ALL PASSED');
process.exit(failureCount ? 1 : 0);
