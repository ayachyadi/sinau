/**
 * Mengisi `topic` (dan, dengan --difficulty, `difficulty`) pada soal yang SUDAH ada di
 * Firestore, memakai nilai di data/questions.json — tanpa menyentuh soal, kunci, status,
 * QA, atau hasil audit.
 *
 * Kenapa bukan `npm run seed`? Seed MENGGANTI semua soal pada mata pelajaran itu,
 * sehingga suntingan admin, status, QA, dan hasil audit ikut hilang. Skrip ini
 * hanya mengubah field yang disebut pada dokumen yang id-nya cocok.
 *
 * Penguasaan per topik dan analisis kesalahan (src/lib/topicMastery.js, errorAnalysis.js)
 * hanya menghitung jawaban yang soalnya punya topik / tingkat kesulitan, dan nilainya
 * dicatat di attempt saat dikerjakan — jadi jalankan ini sebelum anak mengerjakan soal.
 *
 * Aturan:
 *   - topic: diisi kalau di Firestore masih kosong.
 *   - difficulty (hanya dengan --difficulty): diisi kalau di Firestore kosong ATAU masih
 *     bernilai bawaan "sedang" (soal seed otomatis "sedang"). Tingkat yang sengaja kamu
 *     atur selain "sedang" tidak ditimpa.
 *   - --overwrite: ganti juga nilai yang sudah terisi (termasuk "sedang" yang disengaja).
 *
 * Pemakaian:
 *   node scripts/applyQuestionTopics.js                          (dry-run: hanya menampilkan rencana)
 *   node scripts/applyQuestionTopics.js --difficulty             (dry-run, topik + tingkat kesulitan)
 *   node scripts/applyQuestionTopics.js --difficulty --apply     (menulis ke Firestore)
 *   Opsi: --grade=1  --file=data/questions.json  --overwrite
 *
 * Setup: sama dengan `npm run seed` (service-account.json di root proyek).
 */

const fs = require("fs");
const path = require("path");

const DEFAULT_DIFFICULTY = "sedang"; // sama dengan DEFAULT_DIFFICULTY di src/lib/constants.js
const VALID_DIFFICULTIES = ["mudah", "sedang", "sulit"];

// Murni (diuji terpisah): membandingkan nilai di file dengan dokumen yang ada.
//   bank:     { subjects: [{ id, questions: [{ id, topic, difficulty }] }] }
//   existing: Map<`${subjectId}/${questionId}`, { topic, difficulty }>  (dokumen di Firestore)
//   -> { updates: [{ subjectId, questionId, changes: { topic?: {from,to}, difficulty?: {from,to} } }], summary }
function planQuestionUpdates(bank, existing, { overwrite = false, difficulty = false } = {}) {
  const updates = [];
  const summary = { updates: 0, topics: 0, difficulties: 0, alreadySet: 0, unchanged: 0, missingInFirestore: 0, nothingInFile: 0 };

  for (const subject of bank.subjects || []) {
    for (const q of subject.questions || []) {
      const topic = String(q.topic || "").trim();
      const level = String(q.difficulty || "").trim();
      const wantsDifficulty = difficulty && VALID_DIFFICULTIES.includes(level);
      if (!topic && !wantsDifficulty) {
        summary.nothingInFile++;
        continue;
      }
      const doc = existing.get(`${subject.id}/${q.id}`);
      if (!doc) {
        summary.missingInFirestore++;
        continue;
      }

      const changes = {};
      let skipped = false;
      let same = true;

      if (topic) {
        const current = String(doc.topic || "").trim();
        if (current !== topic) same = false;
        if (current === topic) {
          // sudah sesuai
        } else if (current && !overwrite) skipped = true;
        else changes.topic = { from: current, to: topic };
      }
      if (wantsDifficulty) {
        const current = String(doc.difficulty || "").trim();
        if (current !== level) same = false;
        if (current === level) {
          // sudah sesuai
        } else if (current && current !== DEFAULT_DIFFICULTY && !overwrite) skipped = true;
        else changes.difficulty = { from: current, to: level };
      }

      if (Object.keys(changes).length > 0) {
        updates.push({ subjectId: subject.id, questionId: q.id, changes });
        summary.updates++;
        if (changes.topic) summary.topics++;
        if (changes.difficulty) summary.difficulties++;
      } else if (skipped) summary.alreadySet++;
      else if (same) summary.unchanged++;
    }
  }
  return { updates, summary };
}

// Versi lama (hanya topik); dipertahankan untuk kompatibilitas.
function planTopicUpdates(bank, existing, options = {}) {
  const { updates, summary } = planQuestionUpdates(bank, existing, { ...options, difficulty: false });
  return {
    updates: updates.map((u) => ({ subjectId: u.subjectId, questionId: u.questionId, from: u.changes.topic.from, to: u.changes.topic.to })),
    summary: { updates: summary.updates, alreadySet: summary.alreadySet, unchanged: summary.unchanged, missingInFirestore: summary.missingInFirestore, noTopicInFile: summary.nothingInFile },
  };
}

function parseArgs() {
  const args = {};
  for (const a of process.argv.slice(2)) {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    if (k) args[k] = v.length ? v.join("=") : true;
  }
  return args;
}

async function main() {
  const args = parseArgs();
  const grade = args.grade && args.grade !== true ? String(args.grade) : "1";
  const file = path.join(__dirname, "..", args.file && args.file !== true ? args.file : "data/questions.json");
  const bank = JSON.parse(fs.readFileSync(file, "utf8"));

  const admin = require("firebase-admin");
  const keyPath = path.join(__dirname, "..", "service-account.json");
  if (!fs.existsSync(keyPath)) throw new Error("service-account.json tidak ditemukan di root proyek.");
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(keyPath, "utf8"))) });
  const db = admin.firestore();

  const existing = new Map();
  for (const subject of bank.subjects || []) {
    const snap = await db.collection("questionBanks").doc(grade).collection("subjects").doc(subject.id).collection("questions").get();
    snap.docs.forEach((d) => existing.set(`${subject.id}/${d.id}`, { topic: d.data().topic, difficulty: d.data().difficulty }));
  }

  const { updates, summary } = planQuestionUpdates(bank, existing, { overwrite: Boolean(args.overwrite), difficulty: Boolean(args.difficulty) });
  console.log(
    `Kelas ${grade}: ${summary.updates} soal akan diperbarui (${summary.topics} topik${args.difficulty ? `, ${summary.difficulties} tingkat kesulitan` : ""}), ${summary.unchanged} sudah sesuai, ${summary.alreadySet} sudah punya nilai lain (dibiarkan; pakai --overwrite untuk mengganti), ${summary.missingInFirestore} tidak ada di Firestore, ${summary.nothingInFile} tanpa nilai di file.`
  );
  for (const u of updates.slice(0, 200)) {
    const parts = Object.entries(u.changes).map(([field, c]) => `${field}: ${c.from ? `"${c.from}" -> ` : ""}"${c.to}"`);
    console.log(`  ${u.subjectId}/${u.questionId}: ${parts.join("; ")}`);
  }

  if (!args.apply) {
    console.log("\nDry-run: tidak ada yang ditulis. Tambahkan --apply untuk menerapkan.");
    return;
  }

  for (let i = 0; i < updates.length; i += 400) {
    const batch = db.batch();
    for (const u of updates.slice(i, i + 400)) {
      const ref = db.collection("questionBanks").doc(grade).collection("subjects").doc(u.subjectId).collection("questions").doc(u.questionId);
      batch.update(ref, Object.fromEntries(Object.entries(u.changes).map(([field, c]) => [field, c.to])));
    }
    await batch.commit();
  }
  console.log(`\nSelesai: ${updates.length} soal diperbarui.`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { planQuestionUpdates, planTopicUpdates };
