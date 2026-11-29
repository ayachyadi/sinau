/**
 * One-time / bulk import script.
 *
 * Reads data/questions.json (same structure as public/templates/question-bank-template.json,
 * plus an optional top-level "metadata") and writes each subject into Firestore at
 * questionBanks/{grade}/subjects/{subjectId}, with each question as its own document
 * under a `questions` subcollection (see src/lib/questionBank.js for why).
 *
 * Re-running this for a subject REPLACES its existing questions (deletes the old
 * question documents first) rather than appending to them.
 *
 * Setup:
 *   1. Firebase Console > Project settings > Service accounts > Generate new private key.
 *   2. Save the downloaded file as service-account.json in the project root (gitignored).
 *   3. Run: npm run seed -- --grade=1 --file=data/questions.json
 *
 * --grade defaults to 1 if omitted. --file defaults to data/questions.json.
 */

const fs = require("fs");
const path = require("path");
const admin = require("firebase-admin");

function parseArgs() {
  const args = { grade: "1", file: "data/questions.json" };
  for (const arg of process.argv.slice(2)) {
    const [key, value] = arg.replace(/^--/, "").split("=");
    if (key && value) args[key] = value;
  }
  return args;
}

async function replaceQuestions(db, grade, subjectId, subjectName, questions) {
  const questionsRef = db
    .collection("questionBanks")
    .doc(grade)
    .collection("subjects")
    .doc(subjectId)
    .collection("questions");

  const existing = await questionsRef.get();
  let batch = db.batch();
  let ops = 0;

  for (const docSnap of existing.docs) {
    batch.delete(docSnap.ref);
    ops++;
    if (ops === 400) {
      await batch.commit();
      batch = db.batch();
      ops = 0;
    }
  }

  const base = Date.now();
  let index = 0;
  for (const question of questions) {
    const { id, topic, difficulty, status, source, ...fields } = question;
    const questionId = id || questionsRef.doc().id;
    const now = admin.firestore.FieldValue.serverTimestamp();
    batch.set(questionsRef.doc(questionId), {
      ...fields,
      topic: topic || "",
      difficulty: difficulty || "sedang",
      status: status || "published",
      source: source || "seed",
      grade,
      subject: subjectName,
      order: base + index++,
      createdAt: now,
      updatedAt: now,
    });
    ops++;
    if (ops === 400) {
      await batch.commit();
      batch = db.batch();
      ops = 0;
    }
  }

  if (ops > 0) await batch.commit();
}

async function main() {
  const { grade, file } = parseArgs();

  const serviceAccountPath = path.join(__dirname, "..", "service-account.json");
  if (!fs.existsSync(serviceAccountPath)) {
    console.error(
      "service-account.json tidak ditemukan. Unduh dari Firebase Console > Project settings > Service accounts."
    );
    process.exit(1);
  }

  const filePath = path.join(__dirname, "..", file);
  if (!fs.existsSync(filePath)) {
    console.error(`File soal tidak ditemukan: ${filePath}`);
    process.exit(1);
  }

  const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, "utf8"));
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  const db = admin.firestore();

  const bank = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const subjects = bank.subjects || [];

  console.log(`Mengimpor ${subjects.length} mata pelajaran ke Kelas ${grade}...`);

  for (const subject of subjects) {
    const subjectRef = db.collection("questionBanks").doc(grade).collection("subjects").doc(subject.id);
    await subjectRef.set(
      {
        name: subject.name,
        time_minutes: subject.time_minutes || 20,
        question_count: subject.questions?.length || 0,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    await replaceQuestions(db, grade, subject.id, subject.name, subject.questions || []);
    console.log(`  ✓ ${subject.name} (${subject.questions?.length || 0} soal)`);
  }

  console.log("Selesai.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

