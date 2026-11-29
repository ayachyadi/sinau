"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  QUESTIONS_PER_SESSION,
  DEFAULT_DIFFICULTY,
  DEFAULT_QUESTION_STATUS,
  DEFAULT_AI_QUESTION_STATUS,
  DEFAULT_QUESTION_QA,
} from "@/lib/constants";
import { generateId } from "@/lib/id";

/**
 * Firestore layout:
 *
 * questionBanks/{grade}/subjects/{subjectId} = {
 *   name, time_minutes, question_count, updatedAt
 * }
 * questionBanks/{grade}/subjects/{subjectId}/questions/{questionId} = {
 *   type, question, options, correct_answer, correct_answer_text, imageUrl,
 *   topic, difficulty, grade, subject, status, source,
 *   order, createdAt, updatedAt
 * }
 *
 * Each question is its own document (rather than one big array field on the
 * subject doc) so editing, adding, or deleting a single question never has to
 * read or rewrite the whole bank — this is what makes it scale to large
 * question banks per subject.
 *
 * Metadata fields:
 * - topic: free-text sub-topic within the subject (e.g. "Penjumlahan"). Optional.
 * - difficulty: "mudah" | "sedang" | "sulit" — see DIFFICULTY_LEVELS in constants.js.
 * - grade / subject: denormalized copies of the subject's grade and name, so a
 *   question document is self-describing (useful for collectionGroup queries,
 *   exports, or analytics across the whole bank) even though they're also
 *   implied by the document's path.
 * - status: "published" | "draft" | "archived" — only "published" (or
 *   missing, for pre-existing data) questions are drawn into a practice
 *   session; draft/archived stay visible in Admin but out of real quizzes.
 * - source: how the question was created — "manual" | "ai" | "import" |
 *   "seed" | "migrated". Set automatically by whichever flow creates the
 *   question, never hand-picked by the admin.
 *
 * Ordering: questions are listed by an explicit numeric `order` field, not by
 * `createdAt`. Firestore resolves every serverTimestamp() in the same batch
 * commit to the *same* value, so batch-added questions (bulk import, AI
 * generation, migration) would otherwise all tie on createdAt and sort
 * unpredictably. `order` is computed client-side as a base timestamp plus the
 * item's index in the batch, which is always strictly increasing.
 */

function subjectsCollection(grade) {
  return collection(db, "questionBanks", grade, "subjects");
}

function subjectDocRef(grade, subjectId) {
  return doc(db, "questionBanks", grade, "subjects", subjectId);
}

function questionsCollection(grade, subjectId) {
  return collection(db, "questionBanks", grade, "subjects", subjectId, "questions");
}

function questionDocRef(grade, subjectId, questionId) {
  return doc(db, "questionBanks", grade, "subjects", subjectId, "questions", questionId);
}

// Strips Firestore-only bookkeeping fields before handing a question object
// back to the rest of the app (which doesn't need to know about `order`).
function toQuestion(docSnap) {
  const { order, ...rest } = docSnap.data();
  return { id: docSnap.id, ...rest };
}

// Fills in the metadata fields every question document should have. `fields`
// is whatever the caller (form, AI response, imported JSON) provided —
// topic/difficulty/status/source use that when present, otherwise a sensible
// default. `grade`/`subject` always come from the calling context (never
// from `fields`), since a question can't belong to a different subject than
// the one it's being written into.
//
// The default *status* depends on the resolved source: AI-generated
// questions default to Draft (they still need a human to walk them through
// Draft -> Reviewed -> Published, however confident the model was), every
// other source defaults to Published as before.
function withQuestionDefaults(fields, { grade, subject, source }) {
  const { topic, difficulty, status, source: fieldsSource, ...rest } = fields;
  const resolvedSource = fieldsSource || source;
  const defaultStatus = resolvedSource === "ai" ? DEFAULT_AI_QUESTION_STATUS : DEFAULT_QUESTION_STATUS;
  return {
    ...rest,
    topic: topic || "",
    difficulty: difficulty || DEFAULT_DIFFICULTY,
    status: status || defaultStatus,
    source: resolvedSource,
    grade,
    subject,
    qa: fields.qa || DEFAULT_QUESTION_QA,
  };
}

export async function fetchSubjects(grade) {
  if (!grade) return [];
  const snap = await getDocs(query(subjectsCollection(grade), orderBy("name")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function fetchSubjectMeta(grade, subjectId) {
  const snap = await getDoc(subjectDocRef(grade, subjectId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function fetchSubjectQuestions(grade, subjectId) {
  const snap = await getDocs(query(questionsCollection(grade, subjectId), orderBy("order")));
  return snap.docs.map(toQuestion);
}

// Convenience combined read used by pages that need both the subject's
// metadata and its full question list (Admin question list, AI-generate
// page). Two reads (metadata doc + questions query) instead of one, but each
// stays small and fast regardless of how big the bank grows.
export async function fetchSubject(grade, subjectId) {
  const meta = await fetchSubjectMeta(grade, subjectId);
  if (!meta) return null;
  const questions = await fetchSubjectQuestions(grade, subjectId);
  return { ...meta, questions };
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
  await setDoc(subjectDocRef(grade, id), {
    name,
    time_minutes: time_minutes || 20,
    question_count: 0,
    updatedAt: serverTimestamp(),
  });
  return id;
}

// Deletes a subject and every question document under it (Firestore does not
// cascade-delete subcollections automatically).
export async function deleteSubject(grade, subjectId) {
  const questionsSnap = await getDocs(questionsCollection(grade, subjectId));
  if (!questionsSnap.empty) {
    const batch = writeBatch(db);
    questionsSnap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  await deleteDoc(subjectDocRef(grade, subjectId));
}

export function newQuestionId() {
  return generateId("q");
}

// Adds one question as its own document, then bumps the subject's cached
// question_count atomically (no read-modify-write race). New questions are
// added to the end of the list. `subjectName` + `source` are denormalized
// onto the question (see withQuestionDefaults above).
export async function addQuestion(grade, subjectId, subjectName, question, source = "manual") {
  const { id, ...fields } = question;
  const questionId = id || newQuestionId();
  const now = serverTimestamp();
  await setDoc(
    questionDocRef(grade, subjectId, questionId),
    {
      ...withQuestionDefaults(fields, { grade, subject: subjectName, source }),
      order: Date.now(),
      createdAt: now,
      updatedAt: now,
    }
  );
  await updateDoc(subjectDocRef(grade, subjectId), {
    question_count: increment(1),
    updatedAt: serverTimestamp(),
  });
}

// Batch version used by the AI-generation flow, which adds several questions
// at once — one batched write instead of one round-trip per question.
export async function addQuestions(grade, subjectId, subjectName, newQuestions, source = "ai") {
  if (!newQuestions.length) return;
  const batch = writeBatch(db);
  const base = Date.now();
  newQuestions.forEach((question, index) => {
    const { id, ...fields } = question;
    const questionId = id || newQuestionId();
    batch.set(questionDocRef(grade, subjectId, questionId), {
      ...withQuestionDefaults(fields, { grade, subject: subjectName, source }),
      order: base + index,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
  await updateDoc(subjectDocRef(grade, subjectId), {
    question_count: increment(newQuestions.length),
    updatedAt: serverTimestamp(),
  });
}

// Updates just one question document directly — no need to touch any other
// question or re-write the whole bank. `order`/`createdAt`/`grade`/`subject`
// are left untouched (not part of `updatedFields`), only `updatedAt` bumps.
export async function updateQuestion(grade, subjectId, questionId, updatedFields) {
  const { id, ...fields } = updatedFields;
  await setDoc(
    questionDocRef(grade, subjectId, questionId),
    { ...fields, updatedAt: serverTimestamp() },
    { merge: true }
  );
}

export async function deleteQuestion(grade, subjectId, questionId) {
  await deleteDoc(questionDocRef(grade, subjectId, questionId));
  await updateDoc(subjectDocRef(grade, subjectId), {
    question_count: increment(-1),
    updatedAt: serverTimestamp(),
  });
}

// Full replace of a subject's question bank — used by the bulk JSON importer,
// which is meant to re-seed a subject wholesale rather than append to it.
// Deletes every existing question document, then writes the new set.
export async function replaceSubjectQuestions(grade, subjectId, subjectName, questions, source = "import") {
  const existingSnap = await getDocs(questionsCollection(grade, subjectId));
  const batch = writeBatch(db);
  existingSnap.docs.forEach((d) => batch.delete(d.ref));
  const base = Date.now();
  questions.forEach((question, index) => {
    const { id, ...fields } = question;
    const questionId = id || newQuestionId();
    batch.set(questionDocRef(grade, subjectId, questionId), {
      ...withQuestionDefaults(fields, { grade, subject: subjectName, source }),
      order: base + index,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
}

// Creates the subject (if needed) and replaces its questions in one go —
// used by the bulk JSON importer for each subject in the uploaded file.
export async function upsertSubjectWithQuestions(grade, subject) {
  await setDoc(
    subjectDocRef(grade, subject.id),
    {
      name: subject.name,
      time_minutes: subject.time_minutes || 20,
      question_count: subject.questions?.length || 0,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  await replaceSubjectQuestions(grade, subject.id, subject.name, subject.questions || []);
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
// Only "published" questions are eligible — draft/archived ones stay out of
// real practice sessions. Questions with no `status` at all (pre-existing
// data from before this field existed) are treated as published, so nothing
// already live silently disappears from quizzes.
// If the usable bank has fewer questions than the session size, every
// eligible question is used once.
export function generateQuizSet(questions, size = QUESTIONS_PER_SESSION) {
  const usable = (questions || []).filter((q) => !q.status || q.status === "published");
  const shuffled = shuffle(usable);
  return shuffled.slice(0, Math.min(size, shuffled.length));
}
