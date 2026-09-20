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

// Account allowed to add/update the question bank from the Admin page.
export const ADMIN_UID = process.env.NEXT_PUBLIC_ADMIN_UID || "";

export function gradeLabel(value) {
  return GRADE_OPTIONS.find((g) => g.value === value)?.label || `Kelas ${value}`;
}
