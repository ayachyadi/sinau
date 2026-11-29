// Penguasaan per topik (topic-level mastery).
//
// Dihitung murni dari riwayat attempt: tiap jawaban di attempt mencatat `topic`
// soalnya (lihat computeResults di scoring.js). Tidak ada penyimpanan terpisah —
// seperti milestone, hasilnya selalu diturunkan dari attempt, jadi mereset
// riwayat otomatis mereset penguasaan.
//
// Cara menghitung, per (mata pelajaran, topik):
//   1. Jawaban dikelompokkan per sesi (attempt). Sesi terbaru berbobot 1, sesi
//      sebelumnya dikali `decay` (0,8) tiap satu sesi ke belakang: 1; 0,8; 0,64; …
//   2. mastery = Σ(bobot × jawaban benar) / Σ(bobot × jumlah jawaban).
//      Jadi nilai yang lama memudar dan perkembangan anak terlihat, tetapi satu
//      sesi buruk tidak menghapus seluruh riwayat.
//   3. Level hanya diberikan kalau ada cukup bukti (≥ `minAnswers` jawaban):
//        ≥ 80%  Menguasai  ·  60–79%  Berkembang  ·  < 60%  Perlu latihan
//      Di bawah itu levelnya "Belum cukup data" (persentase tetap ditampilkan).
//   4. Tren membandingkan sesi terakhir dengan sesi-sesi sebelumnya (butuh ≥ 2 sesi).
//
// Jawaban tanpa topik (soal belum diberi topik, atau attempt lama sebelum fitur
// ini ada) tidak masuk perhitungan; jumlahnya dilaporkan di `totals.withoutTopic`.

export const MASTERY_CONFIG = {
  minAnswers: 5,
  decay: 0.8,
  masteredAt: 0.8,
  developingAt: 0.6,
  trendDelta: 0.2,
};

export const MASTERY_LEVELS = {
  menguasai: { label: "Menguasai", order: 2 },
  berkembang: { label: "Berkembang", order: 1 },
  perlu_latihan: { label: "Perlu latihan", order: 0 },
  belum_cukup: { label: "Belum cukup data", order: 3 },
};

// "Pecahan " dan "pecahan" adalah topik yang sama.
export function topicKey(topic) {
  return String(topic || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function cleanLabel(topic) {
  return String(topic || "").trim().replace(/\s+/g, " ");
}

// Firestore Timestamp, Date, angka ms, atau string ISO -> ms (null kalau tidak ada).
export function toMillis(value) {
  if (!value) return null;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value.toDate === "function") return value.toDate().getTime();
  if (typeof value === "number") return value;
  if (typeof value.seconds === "number") return value.seconds * 1000;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? null : t;
}

export function levelFor(mastery, totalAnswers, config = MASTERY_CONFIG) {
  if (totalAnswers < config.minAnswers) return "belum_cukup";
  if (mastery >= config.masteredAt) return "menguasai";
  if (mastery >= config.developingAt) return "berkembang";
  return "perlu_latihan";
}

// sessions: [{ correct, total }] dari yang TERLAMA ke yang TERBARU.
export function weightedAccuracy(sessions, decay) {
  let num = 0;
  let den = 0;
  const last = sessions.length - 1;
  sessions.forEach((s, i) => {
    const w = decay ** (last - i);
    num += w * s.correct;
    den += w * s.total;
  });
  return den ? num / den : 0;
}

function trendFor(sessions, config) {
  if (sessions.length < 2) return null;
  const latest = sessions[sessions.length - 1];
  if (!latest.total) return null;
  const before = weightedAccuracy(sessions.slice(0, -1), config.decay);
  const delta = latest.correct / latest.total - before;
  if (delta >= config.trendDelta) return "naik";
  if (delta <= -config.trendDelta) return "turun";
  return "tetap";
}

// Terlama -> terbaru. Jika waktu sama/tidak ada, urutan input (terbaru dulu) dibalik.
export function orderAttempts(attempts) {
  return (attempts || [])
    .map((a, i) => ({ a, i, ms: toMillis(a.createdAt) ?? 0 }))
    .sort((x, y) => x.ms - y.ms || y.i - x.i);
}

// attempts: daftar attempt dalam urutan apa pun (biasanya terbaru dulu, seperti
// hasil fetchAttempts). Hanya hasil dari mode yang sudah difilter pemanggil.
export function computeTopicMastery(attempts, overrides = {}) {
  const config = { ...MASTERY_CONFIG, ...overrides };

  const ordered = orderAttempts(attempts);

  const topics = new Map(); // `${subjectKey}::${topicKey}` -> accumulator
  let answersTotal = 0;
  let withoutTopic = 0;

  for (const { a, ms } of ordered) {
    const subjectKey = a.subjectId || a.subjectName || "";
    const perTopic = new Map(); // dalam satu sesi
    for (const answer of a.answers || []) {
      answersTotal++;
      const key = topicKey(answer.topic);
      if (!key) {
        withoutTopic++;
        continue;
      }
      if (!perTopic.has(key)) perTopic.set(key, { correct: 0, total: 0, label: cleanLabel(answer.topic) });
      const s = perTopic.get(key);
      s.total++;
      if (answer.isCorrect) s.correct++;
    }

    for (const [key, s] of perTopic) {
      const id = `${subjectKey}::${key}`;
      if (!topics.has(id)) {
        topics.set(id, { key, subjectId: a.subjectId || null, subjectName: a.subjectName || "", sessions: [], label: s.label, lastAt: null });
      }
      const t = topics.get(id);
      t.sessions.push({ correct: s.correct, total: s.total });
      t.label = s.label; // label dari sesi terbaru (kalau topik diganti ejaannya)
      t.subjectName = a.subjectName || t.subjectName;
      t.lastAt = ms || t.lastAt;
    }
  }

  const bySubject = new Map();
  for (const t of topics.values()) {
    const correct = t.sessions.reduce((n, s) => n + s.correct, 0);
    const total = t.sessions.reduce((n, s) => n + s.total, 0);
    const mastery = weightedAccuracy(t.sessions, config.decay);
    const topic = {
      key: t.key,
      label: t.label,
      subjectId: t.subjectId,
      subjectName: t.subjectName,
      correct,
      total,
      sessions: t.sessions.length,
      accuracy: total ? correct / total : 0,
      mastery,
      level: levelFor(mastery, total, config),
      trend: trendFor(t.sessions, config),
      lastAt: t.lastAt,
    };
    const sk = t.subjectId || t.subjectName;
    if (!bySubject.has(sk)) bySubject.set(sk, { subjectId: t.subjectId, subjectName: t.subjectName, topics: [] });
    bySubject.get(sk).topics.push(topic);
  }

  const subjects = [...bySubject.values()]
    .map((s) => ({ ...s, topics: sortTopics(s.topics) }))
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName, "id"));

  const all = subjects.flatMap((s) => s.topics);
  const levels = { menguasai: 0, berkembang: 0, perlu_latihan: 0, belum_cukup: 0 };
  for (const t of all) levels[t.level]++;

  return {
    subjects,
    levels,
    totals: { answers: answersTotal, withTopic: answersTotal - withoutTopic, withoutTopic, topics: all.length },
  };
}

// Yang paling perlu perhatian dulu: level yang sudah punya penilaian, dari
// mastery terendah; "belum cukup data" di akhir.
export function sortTopics(topics) {
  return [...topics].sort((a, b) => {
    const aKnown = a.level !== "belum_cukup";
    const bKnown = b.level !== "belum_cukup";
    if (aKnown !== bKnown) return aKnown ? -1 : 1;
    return a.mastery - b.mastery || b.total - a.total || a.label.localeCompare(b.label, "id");
  });
}

// Topik terlemah lintas mata pelajaran (default: hanya yang "Perlu latihan").
export function weakestTopics(result, { limit = 3, levels = ["perlu_latihan"] } = {}) {
  return result.subjects
    .flatMap((s) => s.topics)
    .filter((t) => levels.includes(t.level))
    .sort((a, b) => a.mastery - b.mastery || b.total - a.total)
    .slice(0, limit);
}
