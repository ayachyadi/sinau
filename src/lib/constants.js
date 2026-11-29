export const GRADE_OPTIONS = [
  { value: "1", label: "Kelas 1" },
  { value: "2", label: "Kelas 2" },
  { value: "3", label: "Kelas 3" },
  { value: "4", label: "Kelas 4" },
  { value: "5", label: "Kelas 5" },
  { value: "6", label: "Kelas 6" },
];

export const QUESTION_TYPES = {
  PG: "PG", // Pilihan Ganda (multiple choice)
  BS: "BS", // Benar / Salah (true or false)
  ISIAN: "ISIAN", // Esai / Isian singkat (short answer)
};

export const QUESTION_TYPE_LABELS = {
  PG: "Pilihan Ganda",
  BS: "Benar / Salah",
  ISIAN: "Isian Singkat",
};

// Number of questions drawn per practice session (per subject).
export const QUESTIONS_PER_SESSION = 15;

// Question metadata (see src/lib/questionBank.js for the full schema).
export const DIFFICULTY_LEVELS = [
  { value: "mudah", label: "Mudah" },
  { value: "sedang", label: "Sedang" },
  { value: "sulit", label: "Sulit" },
];

export const DEFAULT_DIFFICULTY = "sedang";

// Review workflow: Draft -> Reviewed -> Published, plus Archived as an
// off-ramp from anywhere. Only "published" questions are ever drawn into a
// real quiz (see generateQuizSet in questionBank.js) — "reviewed" is a
// deliberate checkpoint, not a synonym for published, so a question that's
// been looked over still needs an explicit publish step before kids see it.
export const QUESTION_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "reviewed", label: "Direview" },
  { value: "published", label: "Aktif" },
  { value: "archived", label: "Arsip" },
];

export const DEFAULT_QUESTION_STATUS = "published";

// AI-generated questions default to Draft rather than Published — they still
// need a human to review them (via the workflow above) before they can ever
// reach a real quiz, no matter how confident the model was.
export const DEFAULT_AI_QUESTION_STATUS = "draft";

// Question Quality Assurance (QA) checklist. A question should pass every
// item before it can move to "Direview" or "Aktif".
export const QUESTION_QA_CHECKLIST = [
  { id: "clarity_wording", group: "clarity", label: "Wording soal jelas dan mudah dipahami" },
  { id: "clarity_language", group: "clarity", label: "Bahasa sesuai dengan tingkat kelas" },
  { id: "clarity_typo", group: "clarity", label: "Tidak ada typo atau kesalahan penulisan yang mengganggu" },
  { id: "ambiguity_single_answer", group: "ambiguity", label: "Hanya ada satu jawaban yang paling benar" },
  { id: "ambiguity_no_double", group: "ambiguity", label: "Tidak ada pilihan yang sama-sama dapat dianggap benar" },
  { id: "ambiguity_wording", group: "ambiguity", label: "Tidak ada wording atau asumsi yang ambigu" },
  { id: "difficulty_grade", group: "difficulty", label: "Tingkat kesulitan sesuai dengan kelas" },
  { id: "difficulty_reasonable", group: "difficulty", label: "Waktu dan tingkat penalaran pengerjaan masuk akal" },
  { id: "validity_fact", group: "validity", label: "Materi dan jawaban benar secara faktual" },
  { id: "validity_explanation", group: "validity", label: "Jawaban/penjelasan yang diberikan sudah diverifikasi" },
];

export const DEFAULT_QUESTION_QA = {
  status: "needs_review",
  checks: {},
  notes: "",
  reviewedBy: null,
  reviewedAt: null,
};

// The forward step in the review workflow for a given status, or null if
// there isn't one (published's forward step is "archive", handled
// separately since it's a different kind of action, not a review checkpoint).
export const NEXT_STATUS = {
  draft: "reviewed",
  reviewed: "published",
};

export const NEXT_STATUS_LABEL = {
  draft: "Tandai Direview",
  reviewed: "Publish",
};

// Where a question came from — set automatically by whichever flow creates
// it, not something the admin picks by hand.
export const QUESTION_SOURCES = {
  MANUAL: "manual",
  AI: "ai",
  IMPORT: "import",
  SEED: "seed",
  MIGRATED: "migrated",
};

export const QUESTION_SOURCE_LABELS = {
  manual: "Manual",
  ai: "AI",
  import: "Impor JSON",
  seed: "Seed awal",
  migrated: "Migrasi",
};

export function difficultyLabel(value) {
  return DIFFICULTY_LEVELS.find((d) => d.value === value)?.label || value || "-";
}

export function statusLabel(value) {
  return QUESTION_STATUSES.find((s) => s.value === value)?.label || value || "-";
}

export function gradeLabel(value) {
  return GRADE_OPTIONS.find((g) => g.value === value)?.label || `Kelas ${value}`;
}
