import { QUESTIONS_PER_SESSION } from "@/lib/constants";

// The three ways a child can work through a subject's questions.
//
//  - practice:   relaxed. Can quit any time (progress is discarded), can start
//                over, and sees the full answer key + explanation afterwards.
//  - assessment: a proper test. The clock keeps running even if the app is
//                closed, answers are handed in once, a session can't be
//                restarted to re-draw questions, and the answer key is NOT
//                shown afterwards (only which answers were right/wrong).
//  - review:     "Ulang Soal Salah". Only the questions the child got wrong
//                before (see wrongQuestions.js). Untimed, answer key shown
//                afterwards. Saved as its own kind of attempt and kept OUT of
//                the Latihan/Asesmen averages, milestones and topic mastery, so
//                a short session of hard questions can't skew them.
//
// Every behavioural difference lives in this one table so it can be tuned
// without touching the quiz screen itself.
export const QUIZ_MODES = {
  PRACTICE: "practice",
  ASSESSMENT: "assessment",
  REVIEW: "review",
};

export const QUIZ_MODE_CONFIG = {
  practice: {
    label: "Latihan",
    unit: "latihan",
    route: "/practice",
    description: "Santai: boleh keluar kapan saja dan ada pembahasan lengkap setelah selesai.",
    cardCta: "Mulai",
    startLabel: "Mulai Latihan",
    resultTitle: "Hasil Latihan",
    questionCount: QUESTIONS_PER_SESSION,
    allowRestart: true, // "Mulai Ulang" next to "Lanjutkan" on an unfinished session
    exitDiscardsProgress: true, // leaving mid-session throws the session away
    submitExpiredSession: false, // an expired saved session is simply dropped
    confirmSubmit: false, // no "are you sure?" before finishing
    showNavigator: false, // numbered question picker
    showAnswerKey: true, // show correct answers in the review
    timed: true, // countdown timer in the header
    showBadge: false, // mode badge next to the timer
  },
  assessment: {
    label: "Asesmen",
    unit: "asesmen",
    route: "/assessment",
    description:
      "Ujian: waktu terus berjalan sampai selesai, jawaban dikumpulkan sekali, dan kunci jawaban tidak ditampilkan.",
    cardCta: "Mulai Asesmen",
    startLabel: "Mulai Asesmen",
    resultTitle: "Hasil Asesmen",
    questionCount: QUESTIONS_PER_SESSION,
    allowRestart: false,
    exitDiscardsProgress: false, // leaving keeps the clock and the answers
    submitExpiredSession: true, // time ran out while away -> grade what was answered
    confirmSubmit: true,
    showNavigator: true,
    showAnswerKey: false,
    timed: true,
    showBadge: true,
  },
  review: {
    label: "Ulang Soal",
    unit: "ulang soal",
    route: "/review",
    description: "Ulangi soal-soal yang sebelumnya salah sampai benar. Tanpa batas waktu.",
    cardCta: "Ulang",
    startLabel: "Mulai Ulang Soal Salah",
    resultTitle: "Hasil Ulang Soal Salah",
    questionCount: QUESTIONS_PER_SESSION,
    allowRestart: true, // "Mulai Ulang" re-draws from the current list of wrong questions
    exitDiscardsProgress: false, // leaving keeps the answers; nothing is lost by coming back
    submitExpiredSession: false,
    confirmSubmit: false,
    showNavigator: false,
    showAnswerKey: true,
    timed: false, // no countdown: this is for learning, not for beating a clock
    showBadge: true,
  },
};

// A review session has no countdown, but a saved session still needs an expiry
// so a forgotten one doesn't linger forever (see QuizSession's resume logic).
export const REVIEW_SESSION_LIMIT_SECONDS = 24 * 60 * 60;

// Attempts saved before modes existed have no `mode` field — they were all
// practice sessions.
export function normalizeMode(value) {
  if (value === QUIZ_MODES.ASSESSMENT) return QUIZ_MODES.ASSESSMENT;
  if (value === QUIZ_MODES.REVIEW) return QUIZ_MODES.REVIEW;
  return QUIZ_MODES.PRACTICE;
}

export function modeOf(attempt) {
  return normalizeMode(attempt?.mode);
}

export function filterAttemptsByMode(attempts, mode) {
  if (!mode || mode === "all") return attempts;
  return attempts.filter((a) => modeOf(a) === mode);
}

// Key under which an unfinished session is stored locally (see
// quizProgressStore.js). Practice keeps the original key (just the subject
// id) so sessions started before this change still resume; assessment gets its
// own, so a practice and an assessment for the same subject never overwrite
// each other; review likewise. A `scope` (Latihan Topik: "topic:<nama topik>")
// gets a key of its own too, so a topic session never replaces a regular practice
// session in progress for the same subject.
export function progressKeyFor(mode, subjectId, scope = "") {
  if (scope) return `${mode}:${scope}:${subjectId}`;
  if (mode === QUIZ_MODES.ASSESSMENT) return `assessment:${subjectId}`;
  if (mode === QUIZ_MODES.REVIEW) return `review:${subjectId}`;
  return subjectId;
}
