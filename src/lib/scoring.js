import { QUESTION_TYPES } from "@/lib/constants";

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[.,!?;:'"()-]/g, "")
    .replace(/\s+/g, " ");
}

// Returns true/false. PG and BS compare option ids; ISIAN does a normalized
// text match against correct_answer (and correct_answer_text as a fallback).
export function isAnswerCorrect(question, userAnswer) {
  if (userAnswer === undefined || userAnswer === null || userAnswer === "") return false;

  if (question.type === QUESTION_TYPES.PG || question.type === QUESTION_TYPES.BS) {
    return userAnswer === question.correct_answer;
  }

  if (question.type === QUESTION_TYPES.ISIAN) {
    const normalizedAnswer = normalize(userAnswer);
    return (
      normalizedAnswer === normalize(question.correct_answer) ||
      normalizedAnswer === normalize(question.correct_answer_text)
    );
  }

  return false;
}

// Builds the full result payload for a finished practice session.
export function computeResults(questions, answersByQuestionId, timeSpentSeconds, durationLimitSeconds) {
  const answers = questions.map((q) => {
    const userAnswer = answersByQuestionId[q.id] ?? "";
    return {
      questionId: q.id,
      type: q.type,
      question: q.question,
      options: q.options || [],
      userAnswer,
      correctAnswer: q.correct_answer,
      correctAnswerText: q.correct_answer_text,
      isCorrect: isAnswerCorrect(q, userAnswer),
    };
  });

  const correctCount = answers.filter((a) => a.isCorrect).length;
  const totalQuestions = questions.length;
  const score = totalQuestions ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    answers,
    correctCount,
    totalQuestions,
    score,
    timeSpentSeconds,
    durationLimitSeconds,
  };
}

// Formats a duration as a clock/stopwatch string: "H:MM:SS" once there's at
// least an hour, otherwise "M:SS" — no "jam"/"menit"/"detik" wording.
export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const paddedSec = String(sec).padStart(2, "0");
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${paddedSec}`;
  }
  return `${m}:${paddedSec}`;
}
