// Rekomendasi latihan berikutnya.
//
// Memilih SESI konkret untuk dikerjakan selanjutnya, bukan sekadar mengarahkan ke
// mata pelajaran. Murni dan deterministik (tanpa penyimpanan): semuanya diturunkan
// dari riwayat attempt, daftar soal salah, dan daftar mata pelajaran.
//
// Kandidat (dari yang paling mendesak):
//   topic (lemah/waspada)  Latihan Topik pada topik yang lemah. Fokusnya mengikuti
//                          diagnosis pola kesalahan: salah di soal mudah -> mulai dari
//                          dasar; soal mudah aman tetapi salah di tingkat lanjut ->
//                          perbanyak soal sedang/sulit; selain itu -> campuran.
//   review                 Ulang Soal Salah, kalau soal yang menunggu cukup banyak.
//   assessment             Asesmen, kalau seluruh topik sebuah mata pelajaran sudah
//                          dikuasai dan tidak ada soal salah tertunda.
//   subject (baru)         Mata pelajaran yang belum pernah dicoba.
//   topic (belum cukup)    Topik yang baru sedikit dijawab, supaya bisa dinilai.
//   topic (penyegaran)     Topik yang sudah dikuasai tetapi lama tidak dilatih.
//   subject (cadangan)     Kalau tidak ada yang lain: mata pelajaran yang paling lama
//                          tidak dikerjakan.
//
// Supaya tidak monoton, topik yang baru saja dilatih (beberapa jam terakhir) diberi
// penalti sehingga rekomendasi lain naik, dan satu mata pelajaran tidak memenuhi
// seluruh daftar. Sesi Ulang Soal Salah tidak dihitung sebagai bukti penguasaan,
// sama seperti di Analytics.

import { computeErrorAnalysis, DIFFICULTY_LABELS } from "@/lib/errorAnalysis";
import { computeWrongQuestions } from "@/lib/wrongQuestions";
import { MASTERY_CONFIG, toMillis } from "@/lib/topicMastery";
import { modeOf } from "@/lib/quizModes";

export const RECO_CONFIG = {
  limit: 3, // jumlah rekomendasi yang ditampilkan
  perSubjectMax: 2, // maksimal rekomendasi untuk satu mata pelajaran
  cooldownHours: 6, // topik yang dilatih dalam rentang ini diturunkan prioritasnya
  cooldownPenalty: 40,
  staleDays: 7, // topik yang dikuasai dianggap perlu disegarkan setelah sekian hari
  assessmentGapDays: 14, // jarak minimal sejak asesmen terakhir untuk menyarankan asesmen lagi
  assessmentReadyShare: 0.7, // porsi topik "Menguasai" yang dibutuhkan untuk menyarankan asesmen
  minPendingWrong: 3, // soal salah tertunda minimal agar sesi ulang disarankan
  scores: { lemah: 100, waspada: 70, review: 60, ready: 55, newSubject: 50, evidence: 45, stale: 35, fallback: 20 },
};

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const pct = (n) => Math.round(n * 100);

const FOCUS_FROM_DIAGNOSIS = { dasar: "dasar", lanjutan: "lanjutan" };

function topicHref(subjectId, label, focus) {
  return `/practice/${subjectId}?topic=${encodeURIComponent(label)}&focus=${focus}`;
}

// Versi ramah anak (tanpa persentase kesalahan); dipakai Beranda anak.
function kidTopicReason(t, focus) {
  if (t.status === "waspada") return `Topik ${t.label} perlu dijaga biar tidak lupa.`;
  if (focus === "dasar") return `Yuk perkuat topik ${t.label}! Mulai dari soal-soal dasar.`;
  if (focus === "lanjutan") return `Yuk perkuat topik ${t.label}! Siap untuk tantangan yang lebih seru.`;
  return `Yuk perkuat topik ${t.label}! Latihan campur supaya makin jago.`;
}

function weakTopicReason(t, focus) {
  const base = `${t.label} (${t.subjectName}): ${pct(t.errorRate)}% salah.`;
  if (focus === "dasar") return `${base} Salah bahkan di soal mudah, jadi latihannya dimulai dari soal dasar.`;
  if (focus === "lanjutan") return `${base} Soal mudah sudah aman, jadi latihannya menambah porsi soal ${DIFFICULTY_LABELS.sedang.toLowerCase()} dan ${DIFFICULTY_LABELS.sulit.toLowerCase()}.`;
  if (t.status === "waspada" && t.trend === "turun") return `${base} Nilainya sedang menurun; latihan singkat untuk menahannya.`;
  return `${base} Latihan campuran dari semua tingkat kesulitan.`;
}

// attempts: SEMUA attempt (Latihan, Asesmen, Ulang), ditambah yang masih antre di perangkat.
// subjects: [{ id, name, question_count }] (opsional; untuk mata pelajaran yang belum pernah dicoba).
export function computeRecommendations({ attempts = [], subjects = [], now = Date.now(), config: overrides = {} } = {}) {
  const config = { ...RECO_CONFIG, ...overrides, scores: { ...RECO_CONFIG.scores, ...(overrides.scores || {}) } };
  const S = config.scores;

  // Bukti penguasaan: Latihan + Asesmen (bukan sesi Ulang Soal Salah).
  const evidence = attempts.filter((a) => modeOf(a) !== "review");
  const analysis = computeErrorAnalysis(evidence);
  const wrong = computeWrongQuestions(attempts);

  const lastBySubject = new Map(); // subjectId -> ms terakhir dikerjakan (semua mode)
  const lastAssessment = new Map(); // subjectId -> ms asesmen terakhir
  const practicedSubjects = new Set();
  for (const a of attempts) {
    const id = a.subjectId;
    if (!id) continue;
    const ms = toMillis(a.createdAt) ?? 0;
    lastBySubject.set(id, Math.max(lastBySubject.get(id) ?? 0, ms));
    if (modeOf(a) === "assessment") lastAssessment.set(id, Math.max(lastAssessment.get(id) ?? 0, ms));
    if (modeOf(a) !== "review") practicedSubjects.add(id);
  }

  const candidates = [];
  const add = (c) => candidates.push({ ...c, score: Math.round(c.score * 10) / 10 });

  // --- topik ---
  for (const subject of analysis.subjects) {
    if (!subject.subjectId) continue;
    for (const t of subject.topics) {
      const recentlyPracticed = t.lastAt !== null && now - t.lastAt < config.cooldownHours * HOUR_MS;
      const cooldown = recentlyPracticed ? config.cooldownPenalty : 0;

      if (t.status === "lemah" || t.status === "waspada") {
        const focus = FOCUS_FROM_DIAGNOSIS[t.diagnosis] || "campuran";
        const base = t.status === "lemah" ? S.lemah : S.waspada;
        add({
          id: `topic:${subject.subjectId}:${t.key}`,
          type: "topic",
          reasonCode: t.status,
          subjectId: subject.subjectId,
          subjectName: subject.subjectName,
          topic: t.label,
          focus,
          score: base + t.errorRate * 30 + (t.trend === "turun" ? 10 : 0) - cooldown,
          title: `Latihan Topik: ${t.label}`,
          reason: weakTopicReason(t, focus),
          kidReason: kidTopicReason(t, focus),
          cta: "Mulai Latihan Topik",
          href: topicHref(subject.subjectId, t.label, focus),
        });
      } else if (t.status === "belum_cukup" && t.total > 0) {
        add({
          id: `topic:${subject.subjectId}:${t.key}`,
          type: "topic",
          reasonCode: "evidence",
          subjectId: subject.subjectId,
          subjectName: subject.subjectName,
          topic: t.label,
          focus: "campuran",
          score: S.evidence - cooldown,
          title: `Latihan Topik: ${t.label}`,
          reason: `${t.label} (${t.subjectName}) baru ${t.total} jawaban; butuh minimal ${MASTERY_CONFIG.minAnswers} jawaban supaya bisa dinilai.`,
          kidReason: `Latih topik ${t.label} sedikit lagi ya!`,
          cta: "Mulai Latihan Topik",
          href: topicHref(subject.subjectId, t.label, "campuran"),
        });
      } else if (t.level === "menguasai" && t.lastAt !== null && now - t.lastAt >= config.staleDays * DAY_MS) {
        const days = Math.floor((now - t.lastAt) / DAY_MS);
        add({
          id: `topic:${subject.subjectId}:${t.key}`,
          type: "topic",
          reasonCode: "stale",
          subjectId: subject.subjectId,
          subjectName: subject.subjectName,
          topic: t.label,
          focus: "campuran",
          score: S.stale + Math.min(days - config.staleDays, 23) * 0.5,
          title: `Segarkan: ${t.label}`,
          reason: `${t.label} (${t.subjectName}) sudah dikuasai, tetapi sudah ${days} hari tidak dilatih. Segarkan ingatannya.`,
          kidReason: `Segarkan ingatanmu tentang ${t.label}.`,
          cta: "Mulai Latihan Topik",
          href: topicHref(subject.subjectId, t.label, "campuran"),
        });
      }
    }

    // --- asesmen siap diambil ---
    const rated = subject.topics.filter((t) => t.level !== "belum_cukup");
    const mastered = rated.filter((t) => t.level === "menguasai").length;
    const anyWeak = subject.topics.some((t) => t.status === "lemah" || t.status === "waspada");
    const pending = wrong.subjects.find((s) => s.subjectId === subject.subjectId)?.questions.length || 0;
    const lastAs = lastAssessment.get(subject.subjectId);
    if (
      rated.length >= 2 &&
      !anyWeak &&
      pending === 0 &&
      mastered / rated.length >= config.assessmentReadyShare &&
      (lastAs === undefined || now - lastAs >= config.assessmentGapDays * DAY_MS)
    ) {
      add({
        id: `assessment:${subject.subjectId}`,
        type: "assessment",
        reasonCode: "ready",
        subjectId: subject.subjectId,
        subjectName: subject.subjectName,
        score: S.ready,
        title: `Asesmen ${subject.subjectName}`,
        reason: `Topik ${subject.subjectName} sudah dikuasai dan tidak ada soal salah yang tertunda. Saatnya menguji dengan Asesmen.`,
        kidReason: `Kamu sudah siap menguji kemampuanmu di ${subject.subjectName}!`,
        cta: "Mulai Asesmen",
        href: `/assessment/${subject.subjectId}`,
      });
    }
  }

  // --- ulang soal salah ---
  for (const s of wrong.subjects) {
    if (!s.subjectId || s.questions.length < config.minPendingWrong) continue;
    add({
      id: `review:${s.subjectId}`,
      type: "review",
      reasonCode: "pending",
      subjectId: s.subjectId,
      subjectName: s.subjectName,
      score: S.review + Math.min(s.questions.length, 12) * 2,
      title: `Ulang ${s.questions.length} Soal Salah · ${s.subjectName}`,
      reason: `${s.questions.length} soal ${s.subjectName} pernah salah dan belum dijawab benar. Ulangi sampai benar.`,
      kidReason: `Ada ${s.questions.length} soal yang bisa kamu ulang sampai benar.`,
      cta: "Mulai Ulang Soal",
      href: `/review/${s.subjectId}`,
    });
  }

  // --- mata pelajaran yang belum pernah dicoba ---
  for (const subject of subjects) {
    if (!subject.id || practicedSubjects.has(subject.id) || !(subject.question_count > 0)) continue;
    add({
      id: `subject:${subject.id}`,
      type: "subject",
      reasonCode: "new",
      subjectId: subject.id,
      subjectName: subject.name,
      score: S.newSubject,
      title: `Coba ${subject.name}`,
      reason: `Belum pernah latihan ${subject.name}. Mulai dengan satu sesi untuk mengetahui kemampuanmu.`,
      kidReason: `Yuk kenalan dengan ${subject.name}!`,
      cta: "Mulai Latihan",
      href: `/practice/${subject.id}`,
    });
  }

  // --- cadangan: mata pelajaran yang paling lama tidak dikerjakan ---
  if (candidates.length === 0) {
    const usable = subjects.filter((s) => s.id && s.question_count > 0);
    const oldest = [...usable].sort((a, b) => (lastBySubject.get(a.id) ?? 0) - (lastBySubject.get(b.id) ?? 0))[0];
    if (oldest) {
      const last = lastBySubject.get(oldest.id);
      const days = last ? Math.max(0, Math.floor((now - last) / DAY_MS)) : null;
      add({
        id: `subject:${oldest.id}`,
        type: "subject",
        reasonCode: "fallback",
        subjectId: oldest.id,
        subjectName: oldest.name,
        score: S.fallback,
        title: `Latihan ${oldest.name}`,
        reason: days === null ? `Mulai latihan ${oldest.name}.` : `Terakhir latihan ${oldest.name} ${days} hari lalu. Jaga kebiasaan belajarmu.`,
        kidReason: `Jaga kebiasaan belajarmu dengan ${oldest.name}.`,
        cta: "Mulai Latihan",
        href: `/practice/${oldest.id}`,
      });
    }
  }

  // Urutkan, lalu pilih dengan batas per mata pelajaran supaya daftar bervariasi.
  const TYPE_ORDER = { topic: 0, review: 1, assessment: 2, subject: 3 };
  candidates.sort((a, b) => b.score - a.score || TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.id.localeCompare(b.id));

  const picked = [];
  const perSubject = new Map();
  const seen = new Set();
  for (const c of candidates) {
    if (picked.length >= config.limit) break;
    if (seen.has(c.id)) continue;
    if ((perSubject.get(c.subjectId) || 0) >= config.perSubjectMax) continue;
    seen.add(c.id);
    perSubject.set(c.subjectId, (perSubject.get(c.subjectId) || 0) + 1);
    picked.push(c);
  }

  return { recommendations: picked, primary: picked[0] || null, pendingWrong: wrong.total };
}
