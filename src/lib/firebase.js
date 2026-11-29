"use client";

import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Avoid re-initializing during Next.js hot reload
export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Firestore with persistent (IndexedDB-backed) local cache, so documents the
// child already fetched while online — the question bank for a subject
// they've started, their own attempts — stay readable if the connection
// drops or the app is reopened fully offline. This is also what lets a quiz
// already in progress keep running with no network: the questions came from
// this cache in the first place.
//
// Guarded two ways:
//  - SSR has no IndexedDB, so the persistent cache can only be requested in
//    the browser; the server-rendered pass falls back to the plain (memory)
//    client, which is never actually used to serve data there anyway.
//  - initializeFirestore() throws if called more than once for the same app
//    (e.g. Next.js dev fast-refresh re-running this module) — that's caught
//    and treated as "already set up", reusing the existing instance instead
//    of crashing.
function createFirestoreClient() {
  if (typeof window === "undefined") {
    return getFirestore(app);
  }
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    return getFirestore(app);
  }
}

export const db = createFirestoreClient();
export const googleProvider = new GoogleAuthProvider();
