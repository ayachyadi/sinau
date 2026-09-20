"use client";

import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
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

export async function saveAttempt(uid, attempt) {
  const ref = collection(db, "users", uid, "attempts");
  await addDoc(ref, {
    ...attempt,
    createdAt: serverTimestamp(),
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
