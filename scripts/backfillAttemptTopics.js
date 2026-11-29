/**
 * Melengkapi `topic` (dan, dengan --difficulty, `difficulty`) pada jawaban di attempt LAMA.
 *
 * Latar belakang: topik dicatat di tiap jawaban saat soal dikerjakan (snapshot). Attempt
 * yang dikerjakan SEBELUM fitur itu ada tidak punya topik, sehingga muncul catatan
 * "N jawaban belum punya topik dan tidak ikut dihitung" di Analytics. Tiap jawaban
 * lama masih menyimpan `questionId`, jadi topiknya bisa dicari dari bank soal.
 *
 * Yang dilakukan: untuk setiap jawaban yang topiknya kosong, cari soalnya di bank soal
 * (mata pelajaran + id soal) dan isi topiknya. Hanya field `answers` pada attempt
 * yang berubah; nilai, waktu, mode, dan isi jawaban tidak disentuh. Jawaban yang sudah
 * punya topik tidak diubah.
 *
 * Pengaman supaya topik tidak salah tempel:
 *   - Hanya attempt milik user yang kelasnya (`users/<uid>.grade`) sama dengan --grade.
 *     Id soal bisa sama di kelas lain, jadi attempt user kelas lain dilewati.
 *   - Teks soal di attempt harus sama dengan teks soal di bank (soal yang isinya sudah
 *     diganti dilewati). Pakai --ignore-text kalau teksnya memang sengaja diubah.
 *   - Soal yang belum punya topik di bank, atau sudah dihapus, tidak bisa diisi; skrip
 *     melaporkannya (beri topik lewat halaman admin atau `applyQuestionTopics.js`).
 *
 * Tingkat kesulitan (--difficulty) diambil dari nilai SAAT INI di bank soal. Jalankan
 * `node scripts/applyQuestionTopics.js --difficulty --apply` dulu, kalau tidak jawaban
 * lama akan diberi tingkat bawaan "sedang".
 *
 * Pemakaian:
 *   node scripts/backfillAttemptTopics.js                   (dry-run: hanya menampilkan rencana)
 *   node scripts/backfillAttemptTopics.js --apply           (menulis ke Firestore)
 *   Opsi: --grade=1  --difficulty  --ignore-text  --user=<uid>  (batasi ke satu user)
 *
 * Sebaiknya dijalankan saat tidak ada anak yang sedang mengerjakan soal.
 * Setup: sama dengan `npm run seed` (service-account.json di root proyek).
 */

const fs = require("fs");
const path = require("path");

const VALID_DIFFICULTIES = ["mudah", "sedang", "sulit"];

const clean = (v) => String(v ?? "").trim();
const normText = (v) => clean(v).toLowerCase().replace(/[.,!?;:'"()\-…]/g, "").replace(/\s+/g, " ");
const validDifficulty = (v) => {
  const d = clean(v).toLowerCase();
  return VALID_DIFFICULTIES.includes(d) ? d : "";
};

// Murni (diuji terpisah). Memutuskan isi baru untuk `answers` satu attempt.
//   lookup(subjectId, questionId) -> { question, topic, difficulty } | null
// Mengembalikan { changed, answers, counts }; `answers` adalah salinan (input tidak diubah).
function planAttemptBackfill(attempt, lookup, { difficulty = false, ignoreText = false } = {}) {
  const counts = { topicFilled: 0, difficultyFilled: 0, alreadyTagged: 0, notInBank: 0, bankHasNoTopic: 0, textMismatch: 0 };
  const unresolved = []; // { questionId, reason }
  let changed = false;

  const answers = (attempt.answers || []).map((answer) => {
    const needsTopic = !clean(answer.topic);
    const needsDifficulty = difficulty && !validDifficulty(answer.difficulty);
    if (!needsTopic && !needsDifficulty) {
      counts.alreadyTagged++;
      return answer;
    }

    const q = lookup(attempt.subjectId, answer.questionId);
    if (!q) {
      counts.notInBank++;
      unresolved.push({ questionId: answer.questionId, reason: "tidak ada di bank soal" });
      return answer;
    }
    if (!ignoreText && answer.question && q.question && normText(answer.question) !== normText(q.question)) {
      counts.textMismatch++;
      unresolved.push({ questionId: answer.questionId, reason: "teks soal berbeda" });
      return answer;
    }

    const next = { ...answer };
    if (needsTopic) {
      if (clean(q.topic)) {
        next.topic = clean(q.topic);
        counts.topicFilled++;
        changed = true;
      } else {
        counts.bankHasNoTopic++;
        unresolved.push({ questionId: answer.questionId, reason: "soal belum punya topik di bank" });
      }
    }
    if (needsDifficulty && validDifficulty(q.difficulty)) {
      next.difficulty = validDifficulty(q.difficulty);
      counts.difficultyFilled++;
      changed = true;
    }
    return next;
  });

  return { changed, answers, counts, unresolved };
}

const addCounts = (total, c) => {
  for (const k of Object.keys(c)) total[k] = (total[k] || 0) + c[k];
};

// Menjalankan seluruh proses terhadap `db` (Firestore Admin atau tiruan untuk tes).
async function run({ db, grade = "1", apply = false, difficulty = false, ignoreText = false, user = null, log = console.log }) {
  // 1. Bank soal kelas ini -> peta `${subjectId}/${questionId}`
  const bank = new Map();
  const subjectsSnap = await db.collection("questionBanks").doc(grade).collection("subjects").get();
  for (const s of subjectsSnap.docs) {
    const qSnap = await s.ref.collection("questions").get();
    for (const d of qSnap.docs) {
      const data = d.data();
      bank.set(`${s.id}/${d.id}`, { question: data.question, topic: data.topic, difficulty: data.difficulty });
    }
  }
  const lookup = (subjectId, questionId) => bank.get(`${subjectId}/${questionId}`) || null;

  // 2. Semua attempt (users/<uid>/attempts/<id>)
  const gradeOf = new Map();
  const userGrade = async (uid) => {
    if (!gradeOf.has(uid)) {
      const snap = await db.collection("users").doc(uid).get();
      gradeOf.set(uid, snap.exists ? clean(snap.data().grade) : null);
    }
    return gradeOf.get(uid);
  };

  const report = { attempts: 0, attemptsToUpdate: 0, skippedOtherGrade: 0, counts: {}, unresolved: new Map() };
  const updates = [];

  for await (const doc of db.collectionGroup("attempts").stream()) {
    const parts = doc.ref.path.split("/"); // users/<uid>/attempts/<id>
    if (parts.length !== 4 || parts[0] !== "users") continue;
    const uid = parts[1];
    if (user && uid !== user) continue;
    report.attempts++;

    if ((await userGrade(uid)) !== clean(grade)) {
      report.skippedOtherGrade++;
      continue;
    }

    const attempt = doc.data();
    const plan = planAttemptBackfill(attempt, lookup, { difficulty, ignoreText });
    addCounts(report.counts, plan.counts);
    for (const u of plan.unresolved) {
      const key = `${attempt.subjectId}/${u.questionId} — ${u.reason}`;
      report.unresolved.set(key, (report.unresolved.get(key) || 0) + 1);
    }
    if (plan.changed) {
      updates.push({ ref: doc.ref, answers: plan.answers });
      report.attemptsToUpdate++;
    }
  }

  const c = report.counts;
  log(`Kelas ${grade}: ${report.attempts} attempt diperiksa, ${report.attemptsToUpdate} akan diperbarui${report.skippedOtherGrade ? `, ${report.skippedOtherGrade} dilewati (user kelas lain)` : ""}.`);
  log(`  Topik terisi: ${c.topicFilled || 0} jawaban${difficulty ? ` · tingkat kesulitan terisi: ${c.difficultyFilled || 0}` : ""} · sudah bertopik: ${c.alreadyTagged || 0}`);
  log(`  Tidak bisa diisi: ${c.notInBank || 0} soal tidak ada di bank · ${c.bankHasNoTopic || 0} soal belum punya topik di bank · ${c.textMismatch || 0} teks soal berbeda`);
  if (report.unresolved.size > 0) {
    log("  Rincian yang tidak bisa diisi (soal — alasan × jumlah jawaban):");
    [...report.unresolved].sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, n]) => log(`    ${k} × ${n}`));
  }

  if (!apply) {
    log("\nDry-run: tidak ada yang ditulis. Tambahkan --apply untuk menerapkan.");
    return { ...report, applied: 0 };
  }

  for (let i = 0; i < updates.length; i += 400) {
    const batch = db.batch();
    for (const u of updates.slice(i, i + 400)) batch.update(u.ref, { answers: u.answers });
    await batch.commit();
  }
  log(`\nSelesai: ${updates.length} attempt diperbarui.`);
  return { ...report, applied: updates.length };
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
  const admin = require("firebase-admin");
  const keyPath = path.join(__dirname, "..", "service-account.json");
  if (!fs.existsSync(keyPath)) throw new Error("service-account.json tidak ditemukan di root proyek.");
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(keyPath, "utf8"))) });

  await run({
    db: admin.firestore(),
    grade: args.grade && args.grade !== true ? String(args.grade) : "1",
    apply: Boolean(args.apply),
    difficulty: Boolean(args.difficulty),
    ignoreText: Boolean(args["ignore-text"]),
    user: args.user && args.user !== true ? String(args.user) : null,
  });
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { planAttemptBackfill, run };
