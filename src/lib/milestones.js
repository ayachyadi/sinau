import { modeOf } from "@/lib/quizModes";

export const MILESTONE_DEFS = [
  {
    id: "first_practice",
    title: "Latihan Pertama",
    emoji: "🎯",
    description: "Menyelesaikan latihan soal pertama.",
    target: 1,
    progress: (attempts) => attempts.length,
  },
  {
    id: "five_practices",
    title: "5 Latihan Selesai",
    emoji: "📚",
    description: "Menyelesaikan 5 latihan soal.",
    target: 5,
    progress: (attempts) => attempts.length,
  },
  {
    id: "ten_practices",
    title: "10 Latihan Selesai",
    emoji: "🏆",
    description: "Menyelesaikan 10 latihan soal.",
    target: 10,
    progress: (attempts) => attempts.length,
  },
  {
    id: "twenty_practices",
    title: "20 Latihan Selesai",
    emoji: "🌟",
    description: "Menyelesaikan 20 latihan soal.",
    target: 20,
    progress: (attempts) => attempts.length,
  },
  {
    id: "perfect_score",
    title: "Nilai Sempurna",
    emoji: "💯",
    description: "Meraih nilai 100 dalam satu latihan.",
    target: 1,
    // Latihan Topik (a short, single-topic session) doesn't count: it is much easier to ace.
    progress: (attempts) => (attempts.some((a) => a.score === 100 && !a.focus) ? 1 : 0),
  },
  {
    id: "high_average",
    title: "Rata-rata Cemerlang",
    emoji: "✨",
    description: "Rata-rata nilai 90+ dari minimal 3 latihan.",
    target: 1,
    progress: (attempts) => {
      if (attempts.length < 3) return 0;
      const avg = attempts.reduce((sum, a) => sum + (a.score || 0), 0) / attempts.length;
      return avg >= 90 ? 1 : 0;
    },
  },
  {
    id: "all_subjects",
    title: "Jelajah Semua Mapel",
    emoji: "🗺️",
    description: "Mencoba semua mata pelajaran yang tersedia.",
    target: 1,
    // Counts every kind of session, so trying a subject only as an assessment
    // still counts as having tried it.
    progress: (attempts, subjectsCount, { all }) => {
      if (!subjectsCount) return 0;
      const distinct = new Set(all.map((a) => a.subjectId)).size;
      return distinct >= subjectsCount ? 1 : 0;
    },
  },
  {
    id: "first_assessment",
    title: "Asesmen Pertama",
    emoji: "🎓",
    description: "Menyelesaikan asesmen pertama.",
    target: 1,
    progress: (attempts, subjectsCount, { assessments }) => assessments.length,
  },
];

// The "latihan" milestones are computed from practice sessions only (attempts
// saved before modes existed have no `mode` and count as practice); assessments
// have their own. `progress(practiceAttempts, subjectsCount, { all, assessments })`.
export function computeMilestones(attempts, subjectsCount = 0) {
  const practice = attempts.filter((a) => modeOf(a) === "practice");
  const assessments = attempts.filter((a) => modeOf(a) === "assessment");
  // "Ulang Soal Salah" sessions only revisit questions already attempted, so they
  // don't count toward any milestone.
  const counted = attempts.filter((a) => modeOf(a) !== "review");
  return MILESTONE_DEFS.map((def) => {
    const progressValue = def.progress(practice, subjectsCount, { all: counted, assessments });
    return {
      ...def,
      progressValue,
      achieved: progressValue >= def.target,
    };
  });
}
