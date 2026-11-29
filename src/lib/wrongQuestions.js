// "Ulang Soal Salah": daftar soal yang perlu diulang, dihitung murni dari
// riwayat attempt (tanpa penyimpanan terpisah — seperti milestone dan penguasaan
// topik, mereset riwayat otomatis mengosongkan daftar ini).
//
// Aturan:
//   - Sebuah soal masuk daftar kalau pernah dijawab salah (jawaban kosong juga
//     dihitung salah — soal yang tidak sempat dikerjakan perlu diulang).
//   - Soal keluar dari daftar setelah dijawab BENAR `graduateAfter` kali
//     berturut-turut sejak salah terakhir (bawaan: 1 kali). Jadi mengulangnya
//     di sesi Latihan, Asesmen, maupun sesi Ulang Soal Salah sama-sama
//     menghapusnya dari daftar; salah lagi memasukkannya kembali.
//   - Semua mode dihitung (Latihan, Asesmen, Ulang), karena jawaban benar di mode
//     mana pun adalah bukti bahwa soal itu sudah dikuasai.
//   - Soal dikenali per (mata pelajaran, id soal).

import { toMillis } from "@/lib/topicMastery";

export const WRONG_QUESTIONS_CONFIG = {
  graduateAfter: 1,
};

const keyOf = (subjectId, questionId) => `${subjectId}::${questionId}`;

// Menggabungkan attempt dari Firestore dengan attempt yang masih antre di
// perangkat (belum tersinkron). Id antrean = id dokumen Firestore, jadi attempt
// yang sama tidak dihitung dua kali; kalau ada di keduanya, salinan antrean yang
// dipakai karena bisa jadi lebih baru (mis. nilai isian yang dinaikkan AI).
//   queued: [{ localId, payload, queuedAt }]  (bentuk getQueuedAttempts)
export function mergeAttempts(fetched, queued) {
  const queuedAttempts = (queued || []).map((item) => ({
    ...item.payload,
    id: item.localId,
    createdAt: new Date(item.queuedAt),
  }));
  const queuedIds = new Set(queuedAttempts.map((a) => a.id));
  return [...queuedAttempts, ...(fetched || []).filter((a) => !queuedIds.has(a.id))];
}

// attempts: urutan apa pun. Mengembalikan
//   { subjects: [{ subjectId, subjectName, questions: [entry], topics: [{ label, count }] }], total }
// entry: { questionId, subjectId, subjectName, topic, wrongCount, lastWrongAt, snapshot }
// `snapshot` = catatan jawaban terbaru untuk soal itu (soal, pilihan, kunci), dipakai
// kalau soal aslinya tidak bisa dimuat dari bank soal.
export function computeWrongQuestions(attempts, overrides = {}) {
  const { graduateAfter } = { ...WRONG_QUESTIONS_CONFIG, ...overrides };

  const ordered = (attempts || [])
    .map((a, i) => ({ a, i, ms: toMillis(a.createdAt) ?? 0 }))
    .sort((x, y) => x.ms - y.ms || y.i - x.i); // terlama -> terbaru

  const state = new Map();
  for (const { a, ms } of ordered) {
    const subjectId = a.subjectId || a.subjectName || "";
    for (const answer of a.answers || []) {
      if (!answer.questionId) continue;
      const k = keyOf(subjectId, answer.questionId);
      if (!state.has(k)) {
        state.set(k, { questionId: answer.questionId, subjectId, subjectName: a.subjectName || "", topic: "", wrongCount: 0, lastWrongAt: null, streak: 0, everWrong: false, snapshot: null });
      }
      const s = state.get(k);
      s.subjectName = a.subjectName || s.subjectName;
      s.snapshot = answer;
      if (answer.topic) s.topic = String(answer.topic).trim();
      if (answer.isCorrect) {
        s.streak++;
      } else {
        s.streak = 0;
        s.everWrong = true;
        s.wrongCount++;
        s.lastWrongAt = ms || s.lastWrongAt;
      }
    }
  }

  const bySubject = new Map();
  for (const s of state.values()) {
    if (!s.everWrong || s.streak >= graduateAfter) continue;
    if (!bySubject.has(s.subjectId)) bySubject.set(s.subjectId, { subjectId: s.subjectId, subjectName: s.subjectName, questions: [] });
    bySubject.get(s.subjectId).questions.push({
      questionId: s.questionId,
      subjectId: s.subjectId,
      subjectName: s.subjectName,
      topic: s.topic,
      wrongCount: s.wrongCount,
      lastWrongAt: s.lastWrongAt,
      snapshot: s.snapshot,
    });
  }

  const subjects = [...bySubject.values()]
    .map((subject) => {
      // Yang paling sering salah dulu, lalu yang paling baru salah.
      const questions = subject.questions.sort(
        (a, b) => b.wrongCount - a.wrongCount || (b.lastWrongAt ?? 0) - (a.lastWrongAt ?? 0) || String(a.questionId).localeCompare(String(b.questionId))
      );
      const counts = new Map();
      for (const q of questions) {
        const label = q.topic || "";
        if (label) counts.set(label, (counts.get(label) || 0) + 1);
      }
      const topics = [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "id"));
      return { ...subject, questions, topics };
    })
    .sort((a, b) => b.questions.length - a.questions.length || a.subjectName.localeCompare(b.subjectName, "id"));

  return { subjects, total: subjects.reduce((n, s) => n + s.questions.length, 0) };
}

export function pendingForSubject(result, subjectId) {
  return result.subjects.find((s) => s.subjectId === subjectId) || { subjectId, subjectName: "", questions: [], topics: [] };
}

// Soal dari catatan jawaban (dipakai saat bank soal tidak bisa dimuat).
function questionFromSnapshot(entry) {
  const a = entry.snapshot || {};
  return {
    id: entry.questionId,
    type: a.type,
    topic: entry.topic || "",
    question: a.question,
    imageUrl: a.imageUrl || null,
    options: a.options || [],
    correct_answer: a.correctAnswer,
    correct_answer_text: a.correctAnswerText,
  };
}

function shuffled(list, rng) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Menyusun soal untuk satu sesi ulang.
//   pool:          entry dari computeWrongQuestions (sudah terurut prioritas)
//   liveQuestions: soal terkini dari bank soal, atau null kalau tidak bisa dimuat
//
// Dengan bank soal tersedia, soal yang dipakai adalah versi TERKINI (kunci yang
// sudah diperbaiki admin berlaku), dan soal yang sudah dihapus atau tidak lagi
// Aktif dilewati. Tanpa bank soal (offline), dipakai catatan dari attempt.
// `size` soal teratas menurut prioritas dipilih, lalu diacak urutannya.
export function buildReviewSet(pool, liveQuestions, { size = 15, rng = Math.random } = {}) {
  const live = Array.isArray(liveQuestions) ? new Map(liveQuestions.map((q) => [q.id, q])) : null;
  const questions = [];
  let dropped = 0;

  for (const entry of pool) {
    if (questions.length >= size) break;
    if (!live) {
      questions.push(questionFromSnapshot(entry));
      continue;
    }
    const q = live.get(entry.questionId);
    if (!q || (q.status && q.status !== "published")) {
      dropped++;
      continue;
    }
    questions.push(q);
  }
  return { questions: shuffled(questions, rng), dropped };
}
