import { QUESTION_TYPES } from "@/lib/constants";

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[.,!?;:'"()-]/g, "")
    .replace(/\s+/g, ""); // squash ALL whitespace so e.g. "di sayangi" matches "disayangi"
}

// Classic edit distance — used to tolerate small typos in ISIAN answers
// (missing/extra/swapped letters), which is common when kids type answers.
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

// Typo tolerance scales with word length: very short words get no slack
// (one wrong letter often means a different word entirely — "aku" vs "aki"),
// longer words can absorb one or two character slips.
function isCloseEnough(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const maxLen = Math.max(a.length, b.length);
  const distance = levenshtein(a, b);
  if (maxLen <= 4) return false;
  if (maxLen <= 7) return distance <= 1;
  return distance <= 2;
}

// Returns true/false. PG and BS compare option ids; ISIAN does a normalized,
// typo-tolerant match against every accepted answer. `correct_answer` and
// `correct_answer_text` may each hold a comma-separated list of accepted
// alternatives (e.g. "telepon, ponsel, hp") so admins can cover synonyms.
export function isAnswerCorrect(question, userAnswer) {
  if (userAnswer === undefined || userAnswer === null || userAnswer === "") return false;

  if (question.type === QUESTION_TYPES.PG || question.type === QUESTION_TYPES.BS) {
    return userAnswer === question.correct_answer;
  }

  if (question.type === QUESTION_TYPES.ISIAN) {
    const normalizedAnswer = normalize(userAnswer);
    const accepted = `${question.correct_answer || ""},${question.correct_answer_text || ""}`
      .split(",")
      .map((s) => normalize(s))
      .filter(Boolean);
    return accepted.some((acc) => isCloseEnough(normalizedAnswer, acc));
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
      // Snapshot of the question's topic at the time of the attempt, so topic
      // mastery (topicMastery.js) can be computed from attempts alone.
      topic: q.topic || "",
      // Same idea for the question's difficulty ("mudah" | "sedang" | "sulit"), used by
      // the error analysis (errorAnalysis.js).
      difficulty: q.difficulty || "",
      question: q.question,
      imageUrl: q.imageUrl || null,
      options: q.options || [],
      userAnswer,
      correctAnswer: q.correct_answer,
      correctAnswerText: q.correct_answer_text,
      isCorrect: isAnswerCorrect(q, userAnswer),
      aiVerified: false, // set true later if the AI second-opinion layer upgrades this to correct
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

// Applies AI second-opinion upgrades to an already-computed result — only
// ever flips wrong -> correct, never the reverse (see verifyAnswers.js: the
// AI layer only reviews answers layer 1 already marked wrong, as a chance to
// rescue reasonable-but-unlisted phrasings, never to second-guess an answer
// that was already accepted). Recomputes correctCount/score to match.
export function applyAiUpgrades(result, upgradedQuestionIds) {
  if (!upgradedQuestionIds || upgradedQuestionIds.size === 0) return result;
  const answers = result.answers.map((a) =>
    upgradedQuestionIds.has(a.questionId) && !a.isCorrect
      ? { ...a, isCorrect: true, aiVerified: true }
      : a
  );
  const correctCount = answers.filter((a) => a.isCorrect).length;
  const score = result.totalQuestions ? Math.round((correctCount / result.totalQuestions) * 100) : 0;
  return { ...result, answers, correctCount, score };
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
