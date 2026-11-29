"use client";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export async function getUserProfile(uid) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  return snap.exists() ? snap.data() : null;
}

export async function saveUserProfile(uid, { email, childName, grade, childPhotoURL }) {
  const ref = doc(db, "users", uid);
  await setDoc(
    ref,
    {
      email,
      childName,
      grade,
      childPhotoURL: childPhotoURL || null,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

// Riwayat target harian anak (lihat src/lib/dailyGoal.js).
export async function saveDailyGoal(uid, history) {
  const ref = doc(db, "users", uid);
  await setDoc(ref, { dailyGoal: { history }, updatedAt: serverTimestamp() }, { merge: true });
}

// `attemptId` is a caller-supplied, locally-generated id (see
// src/lib/attemptQueue.js) rather than an auto-id from addDoc — this makes
// saving idempotent, so a retried/duplicate sync attempt (e.g. two "online"
// events firing close together) safely overwrites the same document instead
// of ever creating a duplicate attempt.
//
// `completedAtMs` is the client-clock timestamp captured the moment the quiz
// actually finished. It's used as `createdAt` instead of serverTimestamp()
// so an attempt finished offline and synced hours later still sorts into the
// correct place in the child's history, rather than appearing as if it
// happened whenever the sync happened to succeed.
export async function saveAttempt(uid, attemptId, attempt, completedAtMs) {
  const ref = doc(db, "users", uid, "attempts", attemptId);
  await setDoc(ref, {
    ...attempt,
    createdAt: completedAtMs ? new Date(completedAtMs) : serverTimestamp(),
  });
}

export async function fetchAttempts(uid) {
  const ref = collection(db, "users", uid, "attempts");
  const snap = await getDocs(query(ref, orderBy("createdAt", "desc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getAttempt(uid, attemptId) {
  const ref = doc(db, "users", uid, "attempts", attemptId);
  const snap = await getDoc(ref);
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Deletes every attempt for this user. Milestones have no separate storage —
// they're computed from attempts — so this also effectively resets milestone
// progress back to zero.
export async function deleteAllAttempts(uid) {
  const ref = collection(db, "users", uid, "attempts");
  const snap = await getDocs(ref);
  if (snap.empty) return;
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}
