"use client";

// Persists an in-progress practice session (selected questions, answers,
// current position, start time) so a refresh, closed tab, or reload doesn't
// wipe out what the child has already answered. IndexedDB is used instead of
// localStorage since it handles structured objects natively and isn't capped
// by localStorage's small string-only quota.
//
// Best-effort by design: every function swallows its own errors (private
// browsing, disabled storage, unsupported browser, etc.) and falls back to
// "no saved progress" rather than ever blocking or crashing the quiz itself.

const DB_NAME = "sinau-quiz-progress";
const DB_VERSION = 1;
const STORE_NAME = "progress";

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
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function keyFor(uid, subjectId) {
  return `${uid}::${subjectId}`;
}

// progress: { grade, quizSet, answers, currentIndex, startedAt, durationLimitSeconds }
export async function saveQuizProgress(uid, subjectId, progress) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({
        key: keyFor(uid, subjectId),
        uid,
        subjectId,
        ...progress,
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore — losing local persistence should never break the quiz itself.
  }
}

export async function loadQuizProgress(uid, subjectId) {
  try {
    const db = await openDB();
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(keyFor(uid, subjectId));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function clearQuizProgress(uid, subjectId) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(keyFor(uid, subjectId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore.
  }
}
