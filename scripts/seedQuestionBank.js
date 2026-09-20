/**
 * One-time / bulk import script.
 *
 * Reads data/questions.json (same structure as public/templates/question-bank-template.json,
 * plus an optional top-level "metadata") and writes each subject into Firestore at
 * questionBanks/{grade}/subjects/{subjectId}.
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
    await db
      .collection("questionBanks")
      .doc(grade)
      .collection("subjects")
      .doc(subject.id)
      .set(
        {
          name: subject.name,
          time_minutes: subject.time_minutes || 20,
          question_count: subject.questions?.length || 0,
          questions: subject.questions || [],
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    console.log(`  ✓ ${subject.name} (${subject.questions?.length || 0} soal)`);
  }

  console.log("Selesai.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
