// Deteksi topik lemah + analisis tingkat kesalahan (error rate) per topik dan
// per tingkat kesulitan.
//
// Dibangun di atas penguasaan per topik (topicMastery.js) supaya angkanya SAMA
// dengan yang tampil di daftar penguasaan: tingkat kesalahan topik = 1 − penguasaan,
// dengan bobot yang sama (sesi terbaru berbobot lebih besar, sesi sebelumnya dikali
// `decay` per sesi). Yang ditambahkan di sini:
//   - tingkat kesalahan per tingkat kesulitan (mudah/sedang/sulit), keseluruhan,
//     per mata pelajaran, dan per topik (matriks topik × tingkat kesulitan);
//   - status tiap topik: lemah / waspada / aman / belum cukup data;
//   - diagnosis POLA kesalahan pada topik yang lemah atau waspada.
//
// Semuanya diturunkan dari riwayat attempt (jawaban mencatat `topic` dan
// `difficulty` soalnya saat dikerjakan; lihat computeResults di scoring.js).
// Jawaban tanpa tingkat kesulitan (attempt lama, atau soal tanpa tingkat) tetap
// dihitung di tingkat topik, tetapi tidak masuk perincian per tingkat kesulitan.

import { MASTERY_CONFIG, computeTopicMastery, orderAttempts, topicKey, weightedAccuracy } from "@/lib/topicMastery";

export const DIFFICULTIES = ["mudah", "sedang", "sulit"];

export const DIFFICULTY_LABELS = { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" };

export const STATUS_LABELS = {
  lemah: "Lemah",
  waspada: "Waspada",
  aman: "Aman",
  belum_cukup: "Belum cukup data",
};

export const ANALYSIS_CONFIG = {
  // Minimal jawaban pada satu tingkat kesulitan agar dipakai untuk diagnosis.
  minPerDifficulty: 3,
  // Soal MUDAH dengan kesalahan ≥ ini: konsep dasar belum kuat.
  foundationAt: 0.4,
  // Soal mudah dengan kesalahan < ini dianggap aman.
  safeAt: 0.2,
  // Soal sedang/sulit dengan kesalahan ≥ ini (saat soal mudah aman): kesulitan ada di tingkat lanjut.
  hardGapAt: 0.4,
  // Soal mudah lebih sering salah daripada soal sulit dengan selisih ≥ ini: pola janggal.
  invertedGap: 0.15,
  // Minimal jawaban pada satu tingkat agar dihitung dalam ringkasan keseluruhan.
  minForInsight: 5,
};

export const DIAGNOSES = {
  dasar: {
    label: "Konsep dasar belum kuat",
    text: "Salah bahkan di soal mudah. Ulangi materi dasarnya dulu sebelum lanjut ke soal yang lebih sulit.",
  },
  lanjutan: {
    label: "Kesulitan di soal tingkat lanjut",
    text: "Soal mudah sudah aman, tetapi masih salah di soal sedang/sulit. Perbanyak latihan soal bertingkat.",
  },
  merata: {
    label: "Salah di semua tingkat kesulitan",
    text: "Kesalahan muncul di semua tingkat, jadi materi topik ini perlu dipelajari ulang dari awal.",
  },
  belum_jelas: {
    label: "Pola kesalahan belum jelas",
    text: "Jawaban per tingkat kesulitan belum cukup untuk menentukan polanya. Teruskan berlatih.",
  },
};

export function normalizeDifficulty(value) {
  const v = String(value || "").trim().toLowerCase();
  return DIFFICULTIES.includes(v) ? v : "";
}

// sessions: [{ correct, total }] terlama -> terbaru. null kalau tidak ada data.
function cellFrom(sessions, decay) {
  if (!sessions || sessions.length === 0) return null;
  const correct = sessions.reduce((n, s) => n + s.correct, 0);
  const total = sessions.reduce((n, s) => n + s.total, 0);
  return {
    correct,
    total,
    errors: total - correct,
    sessions: sessions.length,
    errorRate: 1 - weightedAccuracy(sessions, decay),
    rawErrorRate: total ? (total - correct) / total : 0,
  };
}

function addTo(map, key, isCorrect) {
  if (!map.has(key)) map.set(key, { correct: 0, total: 0 });
  const c = map.get(key);
  c.total++;
  if (isCorrect) c.correct++;
}

function pushSessions(target, perSession) {
  for (const [key, counts] of perSession) {
    if (!target.has(key)) target.set(key, []);
    target.get(key).push(counts);
  }
}

function diagnose(byDifficulty, config) {
  const enough = (c) => c && c.total >= config.minPerDifficulty;
  const easy = byDifficulty.mudah;

  if (enough(easy) && easy.errorRate >= config.foundationAt) return "dasar";

  const harder = [byDifficulty.sedang, byDifficulty.sulit].filter(enough);
  if (enough(easy) && easy.errorRate < config.safeAt && harder.some((c) => c.errorRate >= config.hardGapAt)) return "lanjutan";

  const known = DIFFICULTIES.map((d) => byDifficulty[d]).filter(enough);
  if (known.length >= 2 && known.every((c) => c.errorRate >= config.safeAt)) return "merata";

  return "belum_jelas";
}

// attempts: sudah difilter per mode oleh pemanggil (Latihan atau Asesmen).
export function computeErrorAnalysis(attempts, overrides = {}) {
  const config = { ...MASTERY_CONFIG, ...ANALYSIS_CONFIG, ...overrides };
  const mastery = computeTopicMastery(attempts, overrides);

  // Kumpulkan "sesi" per kelompok, dari yang terlama ke terbaru.
  const subjectSessions = new Map(); // subjectKey -> [{correct,total}]
  const subjectDiff = new Map(); // `${subjectKey}::${difficulty}`
  const topicDiff = new Map(); // `${subjectKey}::${topicKey}::${difficulty}`
  const overallDiff = new Map(); // difficulty
  const difficultySeen = new Set();
  let withoutDifficulty = 0;

  for (const { a } of orderAttempts(attempts)) {
    const subjectKey = a.subjectId || a.subjectName || "";
    const wholeAttempt = new Map();
    const perSubjectDiff = new Map();
    const perTopicDiff = new Map();
    const perOverallDiff = new Map();

    for (const answer of a.answers || []) {
      addTo(wholeAttempt, "all", answer.isCorrect);
      const difficulty = normalizeDifficulty(answer.difficulty);
      if (!difficulty) {
        withoutDifficulty++;
        continue;
      }
      difficultySeen.add(difficulty);
      addTo(perSubjectDiff, `${subjectKey}::${difficulty}`, answer.isCorrect);
      addTo(perOverallDiff, difficulty, answer.isCorrect);
      const tk = topicKey(answer.topic);
      if (tk) addTo(perTopicDiff, `${subjectKey}::${tk}::${difficulty}`, answer.isCorrect);
    }

    pushSessions(subjectSessions, new Map([[subjectKey, wholeAttempt.get("all")]].filter(([, v]) => v)));
    pushSessions(subjectDiff, perSubjectDiff);
    pushSessions(topicDiff, perTopicDiff);
    pushSessions(overallDiff, perOverallDiff);
  }

  const difficultyCells = (lookup) => Object.fromEntries(DIFFICULTIES.map((d) => [d, cellFrom(lookup(d), config.decay)]));

  const subjects = mastery.subjects.map((s) => {
    const subjectKey = s.subjectId || s.subjectName || "";
    const baseline = cellFrom(subjectSessions.get(subjectKey), config.decay);

    const topics = s.topics.map((t) => {
      const byDifficulty = difficultyCells((d) => topicDiff.get(`${subjectKey}::${t.key}::${d}`));
      const errorRate = 1 - t.mastery;

      let diagnosis = null;
      if (t.level === "perlu_latihan" || t.level === "berkembang") diagnosis = diagnose(byDifficulty, config);

      let status;
      if (t.level === "belum_cukup") status = "belum_cukup";
      else if (t.level === "perlu_latihan") status = "lemah";
      else if (t.level === "berkembang" && (t.trend === "turun" || diagnosis === "dasar")) status = "waspada";
      else status = "aman";

      return {
        ...t,
        errors: t.total - t.correct,
        errorRate,
        status,
        diagnosis,
        byDifficulty,
        deltaVsSubject: baseline ? errorRate - baseline.errorRate : null,
      };
    });

    return {
      subjectId: s.subjectId,
      subjectName: s.subjectName,
      baseline,
      byDifficulty: difficultyCells((d) => subjectDiff.get(`${subjectKey}::${d}`)),
      topics,
    };
  });

  const overallByDifficulty = difficultyCells((d) => overallDiff.get(d));

  // Ringkasan: tingkat mana yang paling sering salah, dan apakah polanya janggal
  // (soal mudah lebih sering salah daripada soal sulit).
  const hasDifficultySpread = difficultySeen.size >= 2;
  let insight = null;
  if (hasDifficultySpread) {
    const rated = DIFFICULTIES.filter((d) => overallByDifficulty[d] && overallByDifficulty[d].total >= config.minForInsight);
    if (rated.length >= 1) {
      const top = rated.reduce((best, d) => (overallByDifficulty[d].errorRate > overallByDifficulty[best].errorRate ? d : best), rated[0]);
      const easy = overallByDifficulty.mudah;
      const hard = overallByDifficulty.sulit;
      const inverted =
        Boolean(easy && hard && easy.total >= config.minForInsight && hard.total >= config.minForInsight) &&
        easy.errorRate - hard.errorRate >= config.invertedGap;
      insight = { topDifficulty: top, topErrorRate: overallByDifficulty[top].errorRate, inverted };
    }
  }

  const allTopics = subjects.flatMap((s) => s.topics);
  const weak = allTopics
    .filter((t) => t.status === "lemah" || t.status === "waspada")
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "lemah" ? -1 : 1) || b.errorRate - a.errorRate || b.total - a.total);

  return {
    subjects,
    overall: { byDifficulty: overallByDifficulty },
    weak,
    hasDifficultySpread,
    insight,
    totals: { ...mastery.totals, withoutDifficulty },
  };
}
