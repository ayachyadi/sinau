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
    progress: (attempts) => (attempts.some((a) => a.score === 100) ? 1 : 0),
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
    progress: (attempts, subjectsCount) => {
      if (!subjectsCount) return 0;
      const distinct = new Set(attempts.map((a) => a.subjectId)).size;
      return distinct >= subjectsCount ? 1 : 0;
    },
  },
];

export function computeMilestones(attempts, subjectsCount = 0) {
  return MILESTONE_DEFS.map((def) => {
    const progressValue = def.progress(attempts, subjectsCount);
    return {
      ...def,
      progressValue,
      achieved: progressValue >= def.target,
    };
  });
}
