/**
 * One-time migration + backfill script. Handles two situations, both safe to
 * run repeatedly:
 *
 * 1. LEGACY ARRAY FORMAT — a subject still has an inline `questions` array
 *    field on its document (from before questions were split into a
 *    subcollection). Moves each question into its own document under a
 *    `questions` subcollection (see src/lib/questionBank.js for why), then
 *    drops the old array field.
 *
 * 2. MISSING METADATA — a question document (whether just migrated above, or
 *    already in the subcollection from before topic/difficulty/status/source
 *    existed as fields) has no `source` field, used here as the signal that
 *    it predates this metadata. Backfills sensible defaults: topic: "",
 *    difficulty: "sedang", status: "published", source: "migrated", plus the
 *    denormalized `grade`/`subject` fields — without touching any question
 *    that already has real metadata set.
 *
 * Setup:
 *   1. Firebase Console > Project settings > Service accounts > Generate new private key.
 *   2. Save the downloaded file as service-account.json in the project root (gitignored).
 *   3. Run: npm run migrate-questions
 *
 * Optionally restrict to one grade: npm run migrate-questions -- --grade=1
 */

const fs = require("fs");
const path = require("path");
const admin = require("firebase-admin");

function parseArgs() {
  const args = {};
  for (const arg of process.argv.slice(2)) {
    const [key, value] = arg.replace(/^--/, "").split("=");
    if (key && value) args[key] = value;
  }
  return args;
}

function withCommit(db) {
  let batch = db.batch();
  let ops = 0;
  return {
    set(ref, data) {
      batch.set(ref, data, { merge: true });
      ops++;
    },
    async flushIfNeeded() {
      if (ops >= 400) {
        await batch.commit();
        batch = db.batch();
        ops = 0;
      }
    },
    async commitRemaining() {
      if (ops > 0) await batch.commit();
    },
  };
}

async function migrateLegacyArray(db, grade, subjectSnap) {
  const data = subjectSnap.data();
  const questions = data.questions;
  const questionsRef = subjectSnap.ref.collection("questions");
  const base = Date.now();
  const writer = withCommit(db);
  let migrated = 0;

  for (let index = 0; index < questions.length; index++) {
    const { id, topic, difficulty, status, source, ...fields } = questions[index];
    const questionId = id || questionsRef.doc().id;
    const now = admin.firestore.FieldValue.serverTimestamp();
    writer.set(questionsRef.doc(questionId), {
      ...fields,
      topic: topic || "",
      difficulty: difficulty || "sedang",
      status: status || "published",
      source: source || "migrated",
      grade,
      subject: data.name || "",
      order: base + index,
      createdAt: now,
      updatedAt: now,
    });
    migrated++;
    await writer.flushIfNeeded();
  }
  await writer.commitRemaining();

  await subjectSnap.ref.update({
    questions: admin.firestore.FieldValue.delete(),
    question_count: migrated,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  console.log(`  ✓ ${data.name || subjectSnap.id}: ${migrated} soal dipindahkan ke subcollection.`);
}

async function backfillMetadata(db, grade, subjectSnap) {
  const data = subjectSnap.data();
  const questionsSnap = await subjectSnap.ref.collection("questions").get();
  const writer = withCommit(db);
  let backfilled = 0;

  for (const questionDoc of questionsSnap.docs) {
    const q = questionDoc.data();
    if (q.source) continue; // already has metadata, leave it alone

    writer.set(questionDoc.ref, {
      topic: q.topic || "",
      difficulty: q.difficulty || "sedang",
      status: q.status || "published",
      source: "migrated",
      grade,
      subject: data.name || "",
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    backfilled++;
    await writer.flushIfNeeded();
  }
  await writer.commitRemaining();

  if (backfilled > 0) {
    console.log(`  ✓ ${data.name || subjectSnap.id}: ${backfilled} soal di-backfill metadata-nya.`);
  } else {
    console.log(`  – ${data.name || subjectSnap.id}: metadata sudah lengkap, dilewati.`);
  }
}

async function processSubject(db, grade, subjectSnap) {
  const data = subjectSnap.data();
  if (Array.isArray(data.questions)) {
    await migrateLegacyArray(db, grade, subjectSnap);
  } else {
    await backfillMetadata(db, grade, subjectSnap);
  }
}

async function main() {
  const { grade } = parseArgs();

  const serviceAccountPath = path.join(__dirname, "..", "service-account.json");
  if (!fs.existsSync(serviceAccountPath)) {
    console.error(
      "service-account.json tidak ditemukan. Unduh dari Firebase Console > Project settings > Service accounts."
    );
    process.exit(1);
  }

  const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, "utf8"));
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  const db = admin.firestore();

  const gradesSnap = grade
    ? { docs: [db.collection("questionBanks").doc(grade)] }
    : await db.collection("questionBanks").listDocuments().then((refs) => ({ docs: refs }));

  for (const gradeRef of gradesSnap.docs) {
    const gradeId = gradeRef.id;
    const subjectsSnap = await gradeRef.collection("subjects").get();
    if (subjectsSnap.empty) continue;

    console.log(`Kelas ${gradeId}: memeriksa ${subjectsSnap.size} mata pelajaran...`);
    for (const subjectSnap of subjectsSnap.docs) {
      await processSubject(db, gradeId, subjectSnap);
    }
  }

  console.log("Migrasi & backfill metadata selesai.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
