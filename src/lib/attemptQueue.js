"use client";

// A finished quiz attempt is written here FIRST, before ever touching
// Firestore — this local write is fast and always succeeds regardless of
// connectivity, so a result can never be lost between "the child tapped
// Selesai" and "the write actually reached Firestore". A background sync
// (see src/lib/syncAttempts.js) then drains this queue: on success an entry
// is removed, on failure (still offline, transient error) it's left in place
// for the next sync attempt — on the next app load or the next `online`
// browser event.
//
// Each attempt gets a locally-generated id up front, and that same id is
// used as the Firestore document id when syncing (setDoc, not addDoc) — so
// retrying (or two sync attempts racing each other) overwrites the same
// document instead of ever creating duplicate attempts.

const DB_NAME = "sinau-attempt-queue";
const DB_VERSION = 1;
const STORE_NAME = "queue";

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB tidak tersedia di browser ini."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "localId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// payload: the same shape saveAttempt() expects (subjectId, subjectName,
// score, correctCount, totalQuestions, timeSpentSeconds, durationLimitSeconds, answers)
export async function enqueueAttempt(uid, localId, payload) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put({ localId, uid, payload, queuedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getQueuedAttempts(uid) {
  try {
    const db = await openDB();
    const all = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return all.filter((item) => item.uid === uid);
  } catch {
    return [];
  }
}

export async function removeQueuedAttempt(localId) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(localId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore — worst case the next sync pass just re-syncs (harmless, same id).
  }
}
