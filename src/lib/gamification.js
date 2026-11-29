// Gamifikasi: XP & level, streak, target harian, dan pencapaian (badge).
//
// SEMUANYA diturunkan dari riwayat attempt dalam satu kali jalan kronologis — tidak ada
// penyimpanan XP/streak/badge terpisah yang bisa tidak sinkron. Yang disimpan hanya
// riwayat target harian (dailyGoal.js). Konsekuensinya:
//   - mereset riwayat otomatis mereset XP, streak, dan pencapaian;
//   - tiap hadiah bisa ditelusuri ke sesi yang mendapatkannya (`perAttempt`), jadi layar
//     hasil sesi bisa menampilkan "+XP", target tercapai, level naik, dan badge baru;
//   - mengubah rumus (XP_CONFIG) menghitung ulang semuanya secara konsisten.
//
// Rancangan XP (mendorong belajar, bukan mengulang-ulang untuk "farming"):
//   - tiap sesi selesai: 10 XP (maks. 5 sesi/hari yang dihitung);
//   - tiap jawaban benar: 2 XP (maks. 60 jawaban/hari yang dihitung);
//   - nilai ≥ 80: +10, nilai 100: +20 (hanya sesi ≥ 8 soal, bukan sesi Ulang);
//   - soal yang dulu salah lalu dijawab benar: +3 (maks. 10/hari);
//   - target harian tercapai: +20, ditambah bonus streak 2 × min(streak, 10);
//   - tiap pencapaian baru: +25.
// Batas harian itulah yang mencegah XP tak terbatas dari mengerjakan soal yang sama berkali-kali.
//
// Streak = hari berturut-turut dengan minimal satu sesi (mode apa pun). Streak masih
// "hidup" kalau hari ini belum belajar tetapi kemarin sudah.

import { MASTERY_CONFIG, levelFor, orderAttempts, toMillis, topicKey, weightedAccuracy } from "@/lib/topicMastery";
import { modeOf } from "@/lib/quizModes";
import { goalForDay } from "@/lib/dailyGoal";
import { dayKey, dayNumber, keyFromDayNumber, localOffsetMinutes, weekdayLabel } from "@/lib/dayUtils";

export const XP_CONFIG = {
  perSession: 10,
  maxSessionsPerDay: 5,
  perCorrect: 2,
  maxCorrectPerDay: 60,
  bonusPerfect: 20,
  bonusGood: 10,
  goodScore: 80,
  minQuestionsForBonus: 8,
  perMistakeFixed: 3,
  maxFixedPerDay: 10,
  dailyGoal: 20,
  streakPerDay: 2,
  streakCap: 10,
  perAchievement: 25,
};

export const LEVEL_TITLES = ["Pemula", "Penjelajah", "Pelajar Rajin", "Bintang Kelas", "Pejuang Ilmu", "Juara", "Cendekia", "Master", "Grandmaster", "Legenda"];

// XP kumulatif untuk MENCAPAI level L: 0, 100, 300, 600, 1000, 1500, …
export const xpForLevel = (level) => 50 * level * (level - 1);

export function levelInfo(xp) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const start = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return {
    level,
    title: LEVEL_TITLES[Math.min(level, LEVEL_TITLES.length) - 1],
    levelStartXp: start,
    nextLevelXp: next,
    xpIntoLevel: xp - start,
    xpNeeded: next - start,
    ratio: (xp - start) / (next - start),
  };
}

// ----------------------------------------------------------------------------
// Katalog pencapaian. `progress(state)` dan `target` menentukan kapan terbuka.
// Pencapaian yang sudah terbuka tetap terbuka (nilai rata-rata yang turun lagi tidak mencabutnya).
// Id lama dari milestones.js dipertahankan.
// ----------------------------------------------------------------------------
export const CATEGORIES = ["Konsisten", "Belajar", "Jago", "Jelajah", "Level"];

export const ACHIEVEMENTS = [
  // --- Konsisten ---
  { id: "streak_3", category: "Konsisten", emoji: "🔥", title: "Api Pertama", description: "Belajar 3 hari berturut-turut.", target: 3, progress: (s) => s.longestStreak },
  { id: "streak_7", category: "Konsisten", emoji: "🔥", title: "Seminggu Penuh", description: "Belajar 7 hari berturut-turut.", target: 7, progress: (s) => s.longestStreak },
  { id: "streak_14", category: "Konsisten", emoji: "⚡", title: "Dua Minggu Rajin", description: "Belajar 14 hari berturut-turut.", target: 14, progress: (s) => s.longestStreak },
  { id: "streak_30", category: "Konsisten", emoji: "🌟", title: "Sebulan Rajin", description: "Belajar 30 hari berturut-turut.", target: 30, progress: (s) => s.longestStreak },
  { id: "goal_1", category: "Konsisten", emoji: "🎯", title: "Target Tercapai", description: "Capai target harian untuk pertama kali.", target: 1, progress: (s) => s.goalDays },
  { id: "goal_7", category: "Konsisten", emoji: "🏹", title: "Tujuh Target", description: "Capai target harian di 7 hari berbeda.", target: 7, progress: (s) => s.goalDays },
  // --- Belajar ---
  { id: "first_practice", category: "Belajar", emoji: "📝", title: "Latihan Pertama", description: "Menyelesaikan latihan pertama.", target: 1, progress: (s) => s.practiceSessions },
  { id: "five_practices", category: "Belajar", emoji: "📚", title: "5 Latihan Selesai", description: "Menyelesaikan 5 latihan.", target: 5, progress: (s) => s.practiceSessions },
  { id: "ten_practices", category: "Belajar", emoji: "🏆", title: "10 Latihan Selesai", description: "Menyelesaikan 10 latihan.", target: 10, progress: (s) => s.practiceSessions },
  { id: "twenty_practices", category: "Belajar", emoji: "🌟", title: "20 Latihan Selesai", description: "Menyelesaikan 20 latihan.", target: 20, progress: (s) => s.practiceSessions },
  { id: "correct_100", category: "Belajar", emoji: "✅", title: "100 Jawaban Benar", description: "Menjawab 100 soal dengan benar.", target: 100, progress: (s) => s.correctTotal },
  { id: "correct_500", category: "Belajar", emoji: "✅", title: "500 Jawaban Benar", description: "Menjawab 500 soal dengan benar.", target: 500, progress: (s) => s.correctTotal },
  { id: "correct_1000", category: "Belajar", emoji: "💎", title: "1000 Jawaban Benar", description: "Menjawab 1000 soal dengan benar.", target: 1000, progress: (s) => s.correctTotal },
  // --- Jago ---
  { id: "perfect_score", category: "Jago", emoji: "💯", title: "Nilai Sempurna", description: "Nilai 100 pada sesi dengan minimal 10 soal.", target: 1, progress: (s) => s.perfectSessions },
  { id: "high_average", category: "Jago", emoji: "✨", title: "Rata-rata Cemerlang", description: "Rata-rata nilai 90+ dari minimal 3 latihan.", target: 1, progress: (s) => (s.practiceSessions >= 3 && s.practiceScoreSum / s.practiceSessions >= 90 ? 1 : 0) },
  { id: "first_assessment", category: "Jago", emoji: "🎓", title: "Asesmen Pertama", description: "Menyelesaikan asesmen pertama.", target: 1, progress: (s) => s.assessments },
  { id: "assessment_80", category: "Jago", emoji: "🏅", title: "Asesmen 80+", description: "Nilai 80 atau lebih pada sebuah asesmen.", target: 1, progress: (s) => s.assessment80 },
  { id: "review_first", category: "Jago", emoji: "♻️", title: "Ulang Soal Pertama", description: "Menyelesaikan satu sesi Ulang Soal Salah.", target: 1, progress: (s) => s.reviews },
  { id: "fixer_10", category: "Jago", emoji: "🔧", title: "Pemburu Kesalahan", description: "Membenarkan 10 soal yang dulu salah.", target: 10, progress: (s) => s.fixedTotal },
  { id: "fixer_50", category: "Jago", emoji: "🛠️", title: "Perbaikan Hebat", description: "Membenarkan 50 soal yang dulu salah.", target: 50, progress: (s) => s.fixedTotal },
  { id: "topic_session", category: "Jago", emoji: "🧩", title: "Latihan Topik Pertama", description: "Menyelesaikan satu Latihan Topik.", target: 1, progress: (s) => s.focusSessions },
  { id: "topic_master_1", category: "Jago", emoji: "🧠", title: "Penguasa Topik", description: "Menguasai satu topik.", target: 1, progress: (s) => s.topicsMastered },
  { id: "topic_master_5", category: "Jago", emoji: "🧠", title: "Lima Topik Dikuasai", description: "Menguasai 5 topik.", target: 5, progress: (s) => s.topicsMastered },
  { id: "subject_master", category: "Jago", emoji: "👑", title: "Raja Mata Pelajaran", description: "Menguasai semua topik di satu mata pelajaran.", target: 1, progress: (s) => s.subjectsMastered },
  // --- Jelajah ---
  { id: "all_subjects", category: "Jelajah", emoji: "🗺️", title: "Jelajah Semua Mapel", description: "Mencoba setiap mata pelajaran.", targetOf: (s) => Math.max(s.subjectsCount, 1), progress: (s) => (s.subjectsCount ? s.subjectsTried : 0) },
  // --- Level ---
  { id: "level_3", category: "Level", emoji: "⭐", title: "Level 3", description: "Mencapai level 3.", target: 3, progress: (s) => s.level },
  { id: "level_5", category: "Level", emoji: "🌠", title: "Level 5", description: "Mencapai level 5.", target: 5, progress: (s) => s.level },
  { id: "level_10", category: "Level", emoji: "🚀", title: "Level 10", description: "Mencapai level 10.", target: 10, progress: (s) => s.level },
];

const targetOf = (def, state) => (def.targetOf ? def.targetOf(state) : def.target);

const questionKey = (a, answer) => `${a.subjectId || a.subjectName || ""}::${answer.questionId}`;

// Pelacak penguasaan topik secara bertahap: tiap sesi hanya menghitung ulang topik yang
// disentuhnya (biaya total linear), dengan rumus yang sama persis dengan computeTopicMastery
// (bobot sesi, minimal jawaban, ambang level). Hanya sesi Latihan/Asesmen yang dimasukkan.
export function createMasteryTracker() {
  const topics = new Map(); // `${subject}::${topik}` -> { subject, sessions, total, level }
  const subjects = new Map(); // subject -> Set(id topik)
  return {
    add(attempt) {
      const subject = attempt.subjectId || attempt.subjectName || "";
      const perTopic = new Map();
      for (const answer of attempt.answers || []) {
        const key = topicKey(answer.topic);
        if (!key) continue;
        if (!perTopic.has(key)) perTopic.set(key, { correct: 0, total: 0 });
        const c = perTopic.get(key);
        c.total++;
        if (answer.isCorrect) c.correct++;
      }
      for (const [key, counts] of perTopic) {
        const id = `${subject}::${key}`;
        if (!topics.has(id)) topics.set(id, { subject, sessions: [], total: 0, level: "belum_cukup" });
        const t = topics.get(id);
        t.sessions.push(counts);
        t.total += counts.total;
        t.level = levelFor(weightedAccuracy(t.sessions, MASTERY_CONFIG.decay), t.total);
        if (!subjects.has(subject)) subjects.set(subject, new Set());
        subjects.get(subject).add(id);
      }
    },
    stats() {
      let topicsMastered = 0;
      for (const t of topics.values()) if (t.level === "menguasai") topicsMastered++;
      let subjectsMastered = 0;
      for (const ids of subjects.values()) {
        if (ids.size >= 2 && [...ids].every((id) => topics.get(id).level === "menguasai")) subjectsMastered++;
      }
      return { topicsMastered, subjectsMastered };
    },
  };
}

// attempts: SEMUA attempt (Latihan, Asesmen, Ulang), urutan apa pun.
// goalHistory: profile.dailyGoal.history. subjectsCount: jumlah mata pelajaran.
export function computeGamification({ attempts = [], goalHistory = [], subjectsCount = 0, now = Date.now(), offsetMin = localOffsetMinutes(now), config: overrides = {} } = {}) {
  const cfg = { ...XP_CONFIG, ...overrides };

  const dated = attempts.filter((a) => toMillis(a.createdAt) !== null);
  const ordered = orderAttempts(dated).map((x) => x.a);

  const days = new Map(); // dayKey -> { sessionsAwarded, correctAwarded, fixedAwarded, questions, sessions, goalReached }
  const questionPending = new Map(); // `${subject}::${questionId}` -> true bila masih salah
  const unlocked = new Map(); // id -> { unlockedAt, attemptId }
  const perAttempt = new Map();
  const breakdown = { session: 0, correct: 0, score: 0, fixed: 0, goal: 0, streak: 0, achievement: 0 };
  const mastery = createMasteryTracker();
  const subjectsTried = new Set();

  const state = {
    practiceSessions: 0, practiceScoreSum: 0, assessments: 0, assessment80: 0, reviews: 0, focusSessions: 0,
    correctTotal: 0, fixedTotal: 0, goalDays: 0, perfectSessions: 0,
    longestStreak: 0, streak: 0, subjectsTried: 0, subjectsCount,
    level: 1, topicsMastered: 0, subjectsMastered: 0,
  };
  let xpTotal = 0;
  let lastDayNum = null;

  ordered.forEach((a, index) => {
    const ms = toMillis(a.createdAt);
    const key = dayKey(ms, offsetMin);
    const num = dayNumber(key);
    const mode = modeOf(a);
    const parts = [];
    const add = (id, label, xp, category) => {
      if (xp > 0) {
        parts.push({ id, label, xp });
        breakdown[category] += xp;
      }
    };

    if (!days.has(key)) {
      days.set(key, { sessionsAwarded: 0, correctAwarded: 0, fixedAwarded: 0, questions: 0, sessions: 0, goalReached: false });
      state.streak = lastDayNum !== null && num === lastDayNum + 1 ? state.streak + 1 : 1;
      state.longestStreak = Math.max(state.longestStreak, state.streak);
    }
    lastDayNum = Math.max(lastDayNum ?? num, num);
    const day = days.get(key);
    day.sessions++;

    const answers = Array.isArray(a.answers) ? a.answers : null;
    const questionsN = answers ? answers.length : Number(a.totalQuestions) || 0;
    const correctN = answers ? answers.filter((x) => x.isCorrect).length : Number(a.correctCount) || 0;
    const score = Number(a.score) || 0;

    // sesi selesai
    if (day.sessionsAwarded < cfg.maxSessionsPerDay) {
      day.sessionsAwarded++;
      add("session", "Sesi selesai", cfg.perSession, "session");
    }
    // jawaban benar (dibatasi per hari)
    const correctPaid = Math.max(0, Math.min(correctN, cfg.maxCorrectPerDay - day.correctAwarded));
    day.correctAwarded += correctPaid;
    add("correct", `${correctPaid} jawaban benar`, correctPaid * cfg.perCorrect, "correct");
    // bonus nilai
    if (mode !== "review" && questionsN >= cfg.minQuestionsForBonus) {
      if (score >= 100) add("score", "Nilai sempurna", cfg.bonusPerfect, "score");
      else if (score >= cfg.goodScore) add("score", "Nilai bagus", cfg.bonusGood, "score");
    }
    // soal yang dulu salah, kini benar
    let fixed = 0;
    if (answers) {
      for (const answer of answers) {
        if (!answer.questionId) continue;
        const qk = questionKey(a, answer);
        if (answer.isCorrect) {
          if (questionPending.get(qk)) {
            fixed++;
            questionPending.set(qk, false);
          }
        } else {
          questionPending.set(qk, true);
        }
      }
    }
    state.fixedTotal += fixed;
    const fixedPaid = Math.max(0, Math.min(fixed, cfg.maxFixedPerDay - day.fixedAwarded));
    day.fixedAwarded += fixedPaid;
    add("fixed", `${fixedPaid} soal salah dibenarkan`, fixedPaid * cfg.perMistakeFixed, "fixed");

    // target harian
    day.questions += questionsN;
    let goalReached = false;
    if (!day.goalReached && day.questions >= goalForDay(goalHistory, key)) {
      day.goalReached = true;
      goalReached = true;
      state.goalDays++;
      add("goal", "Target harian tercapai", cfg.dailyGoal, "goal");
      if (state.streak >= 2) add("streak", `Bonus streak ${state.streak} hari`, cfg.streakPerDay * Math.min(state.streak, cfg.streakCap), "streak");
    }

    // penghitung pencapaian
    state.correctTotal += correctN;
    if (mode === "practice") {
      state.practiceSessions++;
      state.practiceScoreSum += score;
      if (a.focus) state.focusSessions++;
    } else if (mode === "assessment") {
      state.assessments++;
      if (score >= cfg.goodScore) state.assessment80++;
    } else {
      state.reviews++;
    }
    if (mode !== "review") {
      if (score >= 100 && questionsN >= 10) state.perfectSessions++;
      if (a.subjectId) subjectsTried.add(a.subjectId);
      mastery.add(a);
    }
    state.subjectsTried = subjectsTried.size;

    // pencapaian, dalam dua putaran: XP dari pencapaian bisa menaikkan level sehingga
    // membuka pencapaian level.
    const attemptBadges = [];
    const xpBefore = xpTotal;
    Object.assign(state, mastery.stats());
    for (let pass = 0; pass < 2; pass++) {
      const running = xpTotal + parts.reduce((n, p) => n + p.xp, 0);
      state.level = levelInfo(running).level;
      let any = false;
      for (const def of ACHIEVEMENTS) {
        if (unlocked.has(def.id)) continue;
        if (def.progress(state) >= targetOf(def, state)) {
          unlocked.set(def.id, { unlockedAt: ms, attemptId: a.id ?? null });
          attemptBadges.push(def.id);
          add(`achievement:${def.id}`, `Pencapaian: ${def.title}`, cfg.perAchievement, "achievement");
          any = true;
        }
      }
      if (!any) break;
    }

    const xp = parts.reduce((n, p) => n + p.xp, 0);
    xpTotal += xp;
    perAttempt.set(a.id ?? `#${index}`, {
      xp,
      parts,
      goalReached,
      streak: state.streak,
      dayQuestions: day.questions,
      achievements: attemptBadges,
      levelBefore: levelInfo(xpBefore).level,
      levelAfter: levelInfo(xpTotal).level,
    });
  });

  // ---- keadaan sekarang ----
  const todayKey = dayKey(now, offsetMin);
  const todayNum = dayNumber(todayKey);
  const today = days.get(todayKey);
  const activeToday = Boolean(today);
  const alive = lastDayNum !== null && (lastDayNum === todayNum || lastDayNum === todayNum - 1);
  const streak = { current: alive ? state.streak : 0, longest: state.longestStreak, activeToday, atRisk: alive && !activeToday && state.streak > 0 };

  const target = goalForDay(goalHistory, todayKey);
  const questionsToday = today ? today.questions : 0;
  const week = Array.from({ length: 7 }, (_, i) => {
    const k = keyFromDayNumber(todayNum - (6 - i));
    const d = days.get(k);
    return { key: k, label: weekdayLabel(k), active: Boolean(d), questions: d ? d.questions : 0, goalReached: Boolean(d && d.goalReached), isToday: k === todayKey };
  });

  state.level = levelInfo(xpTotal).level;
  const achievements = ACHIEVEMENTS.map((def) => {
    const t = targetOf(def, state);
    const u = unlocked.get(def.id);
    const progress = u ? t : Math.min(def.progress(state), t);
    return { id: def.id, category: def.category, emoji: def.emoji, title: def.title, description: def.description, target: t, progress, ratio: t ? progress / t : 0, unlocked: Boolean(u), unlockedAt: u ? u.unlockedAt : null };
  });
  const locked = achievements.filter((x) => !x.unlocked);
  const nextAchievement = locked.length ? locked.reduce((best, x) => (x.ratio > best.ratio ? x : best), locked[0]) : null;
  const recentAchievements = achievements.filter((x) => x.unlocked).sort((a, b) => b.unlockedAt - a.unlockedAt).slice(0, 3);

  return {
    xp: { total: xpTotal, ...levelInfo(xpTotal), breakdown },
    streak,
    dailyGoal: { target, questions: questionsToday, sessions: today ? today.sessions : 0, reached: questionsToday >= target, remaining: Math.max(0, target - questionsToday), ratio: Math.min(1, questionsToday / target), week },
    achievements,
    unlockedCount: achievements.length - locked.length,
    totalCount: achievements.length,
    nextAchievement,
    recentAchievements,
    perAttempt,
  };
}

// Apa yang diperoleh SATU sesi: membandingkan hasil sebelum dan sesudah sesi itu masuk riwayat.
// Mengembalikan null kalau sesi itu tidak ditemukan di `attempts`.
export function rewardsForAttempt({ attempts, attemptId, goalHistory = [], subjectsCount = 0, now = Date.now(), offsetMin }) {
  const after = computeGamification({ attempts, goalHistory, subjectsCount, now, offsetMin });
  const entry = after.perAttempt.get(attemptId);
  if (!entry) return null;
  return {
    xp: entry.xp,
    parts: entry.parts,
    goalReached: entry.goalReached,
    streak: entry.streak,
    dayQuestions: entry.dayQuestions,
    leveledUp: entry.levelAfter > entry.levelBefore,
    level: levelInfo(after.xp.total),
    levelAfter: entry.levelAfter,
    achievements: entry.achievements.map((id) => after.achievements.find((x) => x.id === id)).filter(Boolean),
    totalXp: after.xp.total,
    dailyGoal: after.dailyGoal,
  };
}
