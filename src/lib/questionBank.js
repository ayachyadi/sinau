"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { QUESTIONS_PER_SESSION } from "@/lib/constants";
import { generateId } from "@/lib/id";

/**
 * Firestore layout:
 * questionBanks/{grade}/subjects/{subjectId} = {
 *   name, time_minutes, question_count, questions: [...], updatedAt
 * }
 */

function subjectsCollection(grade) {
  return collection(db, "questionBanks", grade, "subjects");
}

export async function fetchSubjects(grade) {
  if (!grade) return [];
  const snap = await getDocs(query(subjectsCollection(grade), orderBy("name")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function fetchSubject(grade, subjectId) {
  const ref = doc(db, "questionBanks", grade, "subjects", subjectId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function upsertSubject(grade, subject) {
  const ref = doc(db, "questionBanks", grade, "subjects", subject.id);
  await setDoc(
    ref,
    {
      name: subject.name,
      time_minutes: subject.time_minutes || 20,
      question_count: subject.questions?.length || 0,
      questions: subject.questions || [],
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function deleteSubject(grade, subjectId) {
  const ref = doc(db, "questionBanks", grade, "subjects", subjectId);
  await deleteDoc(ref);
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

// Creates a new, empty subject and returns its generated id.
export async function createSubject(grade, { name, time_minutes }) {
  const id = `${slugify(name) || "mapel"}-${Date.now().toString(36)}`;
  await upsertSubject(grade, { id, name, time_minutes: time_minutes || 20, questions: [] });
  return id;
}

export function newQuestionId() {
  return generateId("q");
}

// Manual CRUD on individual questions. Questions live as an array field on the
// subject document, so each of these re-reads, mutates, and re-writes the array.
export async function addQuestion(grade, subjectId, question) {
  const subject = await fetchSubject(grade, subjectId);
  if (!subject) throw new Error("Mata pelajaran tidak ditemukan.");
  const questions = [...(subject.questions || []), question];
  await upsertSubject(grade, { id: subjectId, name: subject.name, time_minutes: subject.time_minutes, questions });
}

// Batch version used by the AI-generation flow, which adds several questions at once.
export async function addQuestions(grade, subjectId, newQuestions) {
  const subject = await fetchSubject(grade, subjectId);
  if (!subject) throw new Error("Mata pelajaran tidak ditemukan.");
  const questions = [...(subject.questions || []), ...newQuestions];
  await upsertSubject(grade, { id: subjectId, name: subject.name, time_minutes: subject.time_minutes, questions });
}

export async function updateQuestion(grade, subjectId, questionId, updatedFields) {
  const subject = await fetchSubject(grade, subjectId);
  if (!subject) throw new Error("Mata pelajaran tidak ditemukan.");
  const questions = (subject.questions || []).map((q) =>
    q.id === questionId ? { ...q, ...updatedFields, id: questionId } : q
  );
  await upsertSubject(grade, { id: subjectId, name: subject.name, time_minutes: subject.time_minutes, questions });
}

export async function deleteQuestion(grade, subjectId, questionId) {
  const subject = await fetchSubject(grade, subjectId);
  if (!subject) throw new Error("Mata pelajaran tidak ditemukan.");
  const questions = (subject.questions || []).filter((q) => q.id !== questionId);
  await upsertSubject(grade, { id: subjectId, name: subject.name, time_minutes: subject.time_minutes, questions });
}

// Fisher-Yates shuffle, does not mutate the input array.
function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Draws up to QUESTIONS_PER_SESSION random questions from a subject's bank.
// If the bank has fewer questions than the session size, every question is used once.
export function generateQuizSet(questions, size = QUESTIONS_PER_SESSION) {
  const shuffled = shuffle(questions || []);
  return shuffled.slice(0, Math.min(size, shuffled.length));
}
