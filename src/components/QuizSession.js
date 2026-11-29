"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { fetchSubjectMeta, fetchSubjectQuestions, fetchSubjects, generateQuizSet } from "@/lib/questionBank";
import { rewardsForAttempt } from "@/lib/gamification";
import SessionRewards from "@/components/SessionRewards";
import { computeResults, applyAiUpgrades, formatDuration } from "@/lib/scoring";
import { saveAttempt } from "@/lib/userProfile";
import { saveQuizProgress, loadQuizProgress, clearQuizProgress } from "@/lib/quizProgressStore";
import { enqueueAttempt, removeQueuedAttempt } from "@/lib/attemptQueue";
import { verifyAnswersWithAI } from "@/lib/verifyAnswers";
import { generateId } from "@/lib/id";
import { QUIZ_MODE_CONFIG, REVIEW_SESSION_LIMIT_SECONDS, progressKeyFor } from "@/lib/quizModes";
import { loadAttemptsWithQueue } from "@/lib/loadAttempts";
import { buildReviewSet, computeWrongQuestions, pendingForSubject } from "@/lib/wrongQuestions";
import { FOCUS_LABELS, FOCUS_SESSION_SIZE, buildFocusedSet, normalizeFocus, topicQuestions } from "@/lib/focusedPractice";
import { topicKey } from "@/lib/topicMastery";
import LoadingScreen from "@/components/LoadingScreen";
import QuestionCard from "@/components/QuestionCard";
import Timer from "@/components/Timer";
import ScoreSummary from "@/components/ScoreSummary";
import ReviewList from "@/components/ReviewList";
import BackButton from "@/components/BackButton";

const STAGES = { INTRO: "intro", RUNNING: "running", FINISHED: "finished" };

function hasAnswer(value) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

// One quiz screen shared by all modes — `mode` ("practice" | "assessment" |
// "review") picks the rules from QUIZ_MODE_CONFIG (src/lib/quizModes.js).
// Everything that is the same in all of them (timer, offline-safe saving,
// grading, AI second opinion) lives here once. The only thing that differs in
// "review" (Ulang Soal Salah) is WHERE the questions come from: the ones the
// child got wrong before (src/lib/wrongQuestions.js) instead of a random draw.
export default function QuizSession({ mode }) {
  const config = QUIZ_MODE_CONFIG[mode];
  const { subjectId } = useParams();
  const router = useRouter();
  const { user, profile, loading, isProfileComplete } = useAuth();
  // Latihan Topik: /practice/<mapel>?topic=<nama topik>&focus=<dasar|lanjutan|campuran>
  // (opened from a recommendation). Only meaningful for practice.
  const searchParams = useSearchParams();
  const focusTopic = mode === "practice" ? (searchParams.get("topic") || "").trim() : "";
  const focus = focusTopic ? { topic: focusTopic, mode: normalizeFocus(searchParams.get("focus")) } : null;
  const progressKey = progressKeyFor(mode, subjectId, focus ? `topic:${topicKey(focus.topic)}` : "");

  // Subject metadata (name/time_minutes/question_count) — only fetched when
  // there's no local saved session to resume, so resuming an already-started
  // quiz never depends on the network at all.
  const [subjectMeta, setSubjectMeta] = useState(null);
  const [savedProgress, setSavedProgress] = useState(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [startError, setStartError] = useState("");
  const [startingFresh, setStartingFresh] = useState(false);
  // review mode only: the questions still on the "wrong" list for this subject
  // (null until loaded), and a counter that re-runs the initial load.
  const [reviewPool, setReviewPool] = useState(null);
  const [initKey, setInitKey] = useState(0);
  // Latihan Topik only: this topic's questions in the bank (null until loaded).
  const [focusPool, setFocusPool] = useState(null);
  // What this session earned (XP, daily goal, streak, level, new achievements). `finishedAttemptId`
  // is only set once the attempt is safely queued, so it is always present in the history we read.
  const [finishedAttemptId, setFinishedAttemptId] = useState(null);
  const [rewards, setRewards] = useState(null);
  const [rewardsLoading, setRewardsLoading] = useState(false);

  const [stage, setStage] = useState(STAGES.INTRO);
  const [quizSet, setQuizSet] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [startedAt, setStartedAt] = useState(null);
  const [timerDuration, setTimerDuration] = useState(null); // countdown target (may be < full duration on resume)
  const [fullDurationSeconds, setFullDurationSeconds] = useState(null); // original session length, for scoring
  const [result, setResult] = useState(null);
  const [finishedName, setFinishedName] = useState("");
  const [saving, setSaving] = useState(false);
  const [aiCheckStatus, setAiCheckStatus] = useState("idle"); // "idle" | "checking" | "done"
  const [aiUpgradeCount, setAiUpgradeCount] = useState(0);
  const touchStartX = useRef(null);

  // The timer calls onExpire from the render it was mounted in, so reading
  // `answers` directly inside the finish handler would grade the answers as
  // they were when the quiz started. Finishing reads from this ref instead,
  // which always holds the latest values.
  const latest = useRef({});
  latest.current = { quizSet, answers, startedAt, fullDurationSeconds, subjectMeta, savedProgress, reviewSubjectName: reviewPool?.subjectName };
  const finishingRef = useRef(false);

  useEffect(() => {
    if (!loading && (!user || !isProfileComplete)) router.replace("/");
  }, [loading, user, isProfileComplete, router]);

  // Resolve what to show for this subject: resume a saved session (fully
  // local, no network) if one exists and hasn't expired, otherwise fetch just
  // the subject's metadata (a single small doc) for the fresh-start screen.
  useEffect(() => {
    if (!user || !profile?.grade || !subjectId) return;

    finishingRef.current = false;
    setSubjectMeta(null);
    setSavedProgress(null);
    setReviewPool(null);
    setFocusPool(null);
    setNotFound(false);
    setStartError("");
    setLoadingInitial(true);
    setStage(STAGES.INTRO);
    setQuizSet([]);
    setAnswers({});
    setCurrentIndex(0);
    setStartedAt(null);
    setTimerDuration(null);
    setFullDurationSeconds(null);
    setResult(null);
    setFinishedName("");
    setAiCheckStatus("idle");
    setAiUpgradeCount(0);
    setFinishedAttemptId(null);
    setRewards(null);
    setRewardsLoading(false);

    (async () => {
      const saved = await loadQuizProgress(user.uid, progressKey);
      if (saved && Array.isArray(saved.quizSet) && saved.quizSet.length > 0) {
        const elapsed = Math.floor((Date.now() - saved.startedAt) / 1000);
        const limit = saved.durationLimitSeconds || 0;
        const remaining = limit - elapsed;
        if (remaining > 0) {
          setSavedProgress({ ...saved, remaining });
          setLoadingInitial(false);
          return; // resuming needs nothing further — no Firestore call at all
        }

        if (config.submitExpiredSession) {
          // Time ran out while the app was closed. Grade whatever was
          // answered (as of the moment time ran out) instead of throwing the
          // session away — otherwise walking away would be a free reset.
          finishSession({
            quizSet: saved.quizSet,
            answers: saved.answers || {},
            startedAt: saved.startedAt,
            durationLimitSeconds: limit,
            subjectName: saved.subjectName || "",
            completedAtMs: saved.startedAt + limit * 1000,
          });
          setLoadingInitial(false);
          return;
        }
        await clearQuizProgress(user.uid, progressKey);
      }

      if (mode === "review") {
        // The list of wrong questions comes from the attempt history (including
        // attempts still queued on this device). The subject's own metadata is
        // only needed for its name, so failing to load it isn't fatal here.
        let pool = { subjectId, subjectName: "", questions: [], topics: [] };
        try {
          pool = pendingForSubject(computeWrongQuestions(await loadAttemptsWithQueue(user.uid)), subjectId);
        } catch {
          setStartError("Tidak bisa memuat riwayat soal. Periksa koneksi internet lalu coba lagi.");
        }
        setReviewPool(pool);
        let meta = null;
        try {
          meta = await fetchSubjectMeta(profile.grade, subjectId);
        } catch {
          // fall back to the name stored with the attempts
        }
        setSubjectMeta(meta);
        if (!meta && pool.questions.length === 0 && !pool.subjectName) setNotFound(true);
        setLoadingInitial(false);
        return;
      }

      try {
        const meta = await fetchSubjectMeta(profile.grade, subjectId);
        setSubjectMeta(meta);
        if (!meta) setNotFound(true);
      } catch {
        setNotFound(true);
      }
      if (focus) {
        try {
          setFocusPool(topicQuestions(await fetchSubjectQuestions(profile.grade, subjectId), focus.topic));
        } catch {
          setFocusPool([]);
          setStartError("Tidak bisa memuat soal topik. Periksa koneksi internet lalu coba lagi.");
        }
      }
      setLoadingInitial(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile, subjectId, initKey, focusTopic]);

  // Rewards for the session that was just finished: computed from the whole history (Firestore +
  // this device's queue), so daily caps, streak and achievements are exactly what the dashboard
  // will show. Recomputed when the AI second opinion raises the score. Best effort: if the history
  // can't be read the card is simply not shown.
  useEffect(() => {
    if (stage !== STAGES.FINISHED || !finishedAttemptId || !user) return;
    let cancelled = false;
    setRewardsLoading(true);
    (async () => {
      try {
        const [history, subjectList] = await Promise.all([loadAttemptsWithQueue(user.uid), fetchSubjects(profile.grade).catch(() => [])]);
        if (cancelled) return;
        setRewards(rewardsForAttempt({ attempts: history, attemptId: finishedAttemptId, goalHistory: profile?.dailyGoal?.history, subjectsCount: subjectList.length }));
      } catch {
        if (!cancelled) setRewards(null);
      } finally {
        if (!cancelled) setRewardsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, finishedAttemptId, aiCheckStatus, aiUpgradeCount]);

  // Persist progress on every answer/navigation change while running.
  useEffect(() => {
    if (stage !== STAGES.RUNNING || !user || !subjectId || !startedAt) return;
    saveQuizProgress(user.uid, progressKey, {
      grade: profile?.grade,
      subjectName: subjectMeta?.name || savedProgress?.subjectName,
      mode,
      quizSet,
      answers,
      currentIndex,
      startedAt,
      durationLimitSeconds: fullDurationSeconds,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, currentIndex, stage]);

  function applySavedProgress(saved) {
    setQuizSet(saved.quizSet);
    setAnswers(saved.answers || {});
    setCurrentIndex(saved.currentIndex || 0);
    setStartedAt(saved.startedAt);
    setTimerDuration(saved.remaining);
    setFullDurationSeconds(saved.durationLimitSeconds);
    setStage(STAGES.RUNNING);
  }

  function handleResume() {
    if (!savedProgress) return;
    applySavedProgress(savedProgress);
  }

  // Starting fresh needs the question pool, which does require the network
  // (there's nothing to randomly draw questions from otherwise). Any
  // previously saved session for this subject is discarded first (practice
  // only — an assessment in progress can only be resumed, never restarted).
  //
  // Review draws from the child's own list of wrong questions instead of the
  // whole bank — see buildReviewSet for how the live bank and the answers
  // recorded in past attempts are combined.
  async function handleStart() {
    setStartError("");
    setStartingFresh(true);
    try {
      let set;
      let fullDuration;
      let sessionSubjectName;

      if (mode === "review") {
        const pool = pendingForSubject(computeWrongQuestions(await loadAttemptsWithQueue(user.uid)), subjectId);
        let live = null;
        try {
          live = await fetchSubjectQuestions(profile.grade, subjectId);
        } catch {
          live = null; // offline: fall back to the questions as recorded in the attempts
        }
        set = buildReviewSet(pool.questions, live, { size: config.questionCount }).questions;
        setReviewPool(pool);
        if (set.length === 0) {
          setStartError("Tidak ada soal yang perlu diulang saat ini.");
          return;
        }
        fullDuration = REVIEW_SESSION_LIMIT_SECONDS;
        sessionSubjectName = subjectMeta?.name || pool.subjectName;
      } else {
        let meta = subjectMeta;
        if (!meta) {
          meta = await fetchSubjectMeta(profile.grade, subjectId);
          setSubjectMeta(meta);
        }
        if (!meta) {
          setNotFound(true);
          return;
        }
        const questions = await fetchSubjectQuestions(profile.grade, subjectId);
        sessionSubjectName = meta.name;
        if (focus) {
          // Latihan Topik: only this topic's questions, mixed by difficulty according to the
          // recommendation's focus, with questions still wrong from before taken first.
          const pool = topicQuestions(questions, focus.topic);
          setFocusPool(pool);
          if (pool.length === 0) {
            setStartError("Belum ada soal untuk topik ini.");
            return;
          }
          let wrongIds = new Set();
          try {
            wrongIds = new Set(pendingForSubject(computeWrongQuestions(await loadAttemptsWithQueue(user.uid)), subjectId).questions.map((q) => q.questionId));
          } catch {
            // best effort: without the history the set is simply not biased towards past mistakes
          }
          set = buildFocusedSet(pool, { focus: focus.mode, size: FOCUS_SESSION_SIZE, wrongIds });
          // time is scaled to the shorter session
          fullDuration = Math.max(300, Math.round(((meta.time_minutes || 20) * 60 * set.length) / config.questionCount));
        } else {
          set = generateQuizSet(questions, config.questionCount);
          fullDuration = (meta.time_minutes || 20) * 60;
        }
      }

      const now = Date.now();

      if (savedProgress) {
        await clearQuizProgress(user.uid, progressKey);
        setSavedProgress(null);
      }

      setQuizSet(set);
      setAnswers({});
      setCurrentIndex(0);
      setStartedAt(now);
      setTimerDuration(fullDuration);
      setFullDurationSeconds(fullDuration);
      setStage(STAGES.RUNNING);

      saveQuizProgress(user.uid, progressKey, {
        grade: profile.grade,
        subjectName: sessionSubjectName,
        mode,
        quizSet: set,
        answers: {},
        currentIndex: 0,
        startedAt: now,
        durationLimitSeconds: fullDuration,
      });
    } catch (err) {
      setStartError(
        err?.message?.includes("offline") || !navigator.onLine
          ? "Tidak bisa memuat soal tanpa koneksi internet. Coba lagi setelah tersambung."
          : "Gagal memuat soal. Coba lagi."
      );
    } finally {
      setStartingFresh(false);
    }
  }

  // Finishing NEVER blocks on Firestore or the AI: layer 1 (answer-key)
  // grading is instant and works fully offline, so the result is queued
  // locally and shown immediately. If online, layer 2 (an AI second opinion,
  // ISIAN answers only) then runs in the background and can raise the score
  // after the fact — see verifyAnswers.js. Offline, or if the AI call fails
  // for any reason, the key-based grade simply stands as final.
  //
  // Takes the session explicitly (rather than reading component state) so it
  // can also grade a session that was restored from storage after time ran out.
  async function finishSession({
    quizSet: sessionQuestions,
    answers: sessionAnswers,
    startedAt: sessionStartedAt,
    durationLimitSeconds,
    subjectName,
    completedAtMs = Date.now(),
  }) {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setSaving(true);

    const timeSpentSeconds = Math.max(
      0,
      Math.min(durationLimitSeconds, Math.round((completedAtMs - sessionStartedAt) / 1000))
    );
    const computed = computeResults(sessionQuestions, sessionAnswers, timeSpentSeconds, durationLimitSeconds);
    setResult(computed);
    setFinishedName(subjectName);
    setStage(STAGES.FINISHED);

    const attemptId = generateId("attempt");
    const attemptPayload = {
      mode,
      subjectId,
      subjectName,
      score: computed.score,
      correctCount: computed.correctCount,
      totalQuestions: computed.totalQuestions,
      timeSpentSeconds: computed.timeSpentSeconds,
      durationLimitSeconds: computed.durationLimitSeconds,
      answers: computed.answers,
      // Latihan Topik is still a practice session (it counts toward topic mastery and the
      // error analysis); this just records what it was focused on.
      ...(focus ? { focus: { topic: focus.topic, mode: focus.mode } } : {}),
    };

    await enqueueAttempt(user.uid, attemptId, attemptPayload);
    setFinishedAttemptId(attemptId);
    await clearQuizProgress(user.uid, progressKey);
    setSaving(false);

    // Opportunistic immediate sync — not awaited, doesn't block the UI. Kept
    // as a named promise so the AI-upgrade write below can wait for it to
    // settle first (otherwise a slow initial write could land AFTER the
    // upgraded one and overwrite the corrected score with the stale one).
    const initialSync = saveAttempt(user.uid, attemptId, attemptPayload, completedAtMs)
      .then(() => removeQueuedAttempt(attemptId))
      .catch(() => {
        // Still offline / transient error — stays queued for the next
        // automatic retry, nothing lost.
      });

    // Layer 2: AI second opinion on ISIAN answers layer 1 marked wrong.
    // Only ever upgrades wrong -> correct; never touches answers already
    // accepted. Skipped entirely when offline.
    const wrongIsian = computed.answers.filter((a) => a.type === "ISIAN" && !a.isCorrect);
    const canCheckWithAi = wrongIsian.length > 0 && typeof navigator !== "undefined" && navigator.onLine !== false;
    if (!canCheckWithAi) return;

    setAiCheckStatus("checking");
    const verdicts = await verifyAnswersWithAI(
      wrongIsian.map((a) => ({
        id: a.questionId,
        question: a.question,
        userAnswer: a.userAnswer,
        acceptedAnswer: a.correctAnswerText,
      }))
    );

    const upgradedIds = new Set(verdicts.filter((v) => v.isCorrect).map((v) => v.id));
    if (upgradedIds.size === 0) {
      setAiCheckStatus("done");
      setAiUpgradeCount(0);
      return;
    }

    const upgraded = applyAiUpgrades(computed, upgradedIds);
    setResult(upgraded);
    setAiUpgradeCount(upgradedIds.size);
    setAiCheckStatus("done");

    const upgradedPayload = {
      ...attemptPayload,
      score: upgraded.score,
      correctCount: upgraded.correctCount,
      answers: upgraded.answers,
    };

    await initialSync; // let the initial write fully settle before overwriting it
    try {
      await saveAttempt(user.uid, attemptId, upgradedPayload, completedAtMs);
      await removeQueuedAttempt(attemptId); // upgraded copy landed; no stale queued copy should linger
    } catch {
      // Couldn't reach Firestore for the upgrade write (or the initial write
      // is still pending in the queue) — replace the queued copy so the
      // eventual background sync carries the corrected score, not the stale one.
      await enqueueAttempt(user.uid, attemptId, upgradedPayload);
    }
  }

  // Finish the session that's currently on screen (Selesai/Kumpulkan button,
  // or the timer running out).
  function handleFinish() {
    const s = latest.current;
    return finishSession({
      quizSet: s.quizSet,
      answers: s.answers,
      startedAt: s.startedAt,
      durationLimitSeconds: s.fullDurationSeconds || (s.subjectMeta?.time_minutes || 20) * 60,
      subjectName: s.subjectMeta?.name || s.savedProgress?.subjectName || s.reviewSubjectName || "",
    });
  }

  // Button press: assessments ask for confirmation first (handing in is final).
  function handleSubmitClick() {
    if (config.confirmSubmit) {
      const unanswered = quizSet.filter((q) => !hasAnswer(answers[q.id])).length;
      const message =
        unanswered > 0
          ? `Masih ada ${unanswered} soal yang belum dijawab. Kumpulkan sekarang? Jawaban tidak bisa diubah setelah dikumpulkan.`
          : "Kumpulkan jawaban sekarang? Jawaban tidak bisa diubah setelah dikumpulkan.";
      if (!confirm(message)) return;
    }
    handleFinish();
  }

  function handleExit() {
    if (config.exitDiscardsProgress) {
      if (confirm("Keluar sekarang? Progres latihan ini akan hilang.")) {
        clearQuizProgress(user.uid, progressKey);
        router.replace("/dashboard");
      }
      return;
    }
    if (mode === "review") {
      if (confirm("Keluar dari sesi ulang soal? Jawabanmu tersimpan, kamu bisa melanjutkannya nanti.")) {
        router.replace("/dashboard");
      }
      return;
    }
    // Assessment: leaving keeps the answers, but the clock keeps running.
    if (confirm("Keluar dari asesmen? Waktu tetap berjalan. Kamu bisa melanjutkan selama waktu belum habis.")) {
      router.replace("/dashboard");
    }
  }

  const displayName = subjectMeta?.name || savedProgress?.subjectName || finishedName || reviewPool?.subjectName || "Mata Pelajaran";

  if (loading || !user || !isProfileComplete || loadingInitial) {
    return <LoadingScreen />;
  }

  function handleTouchStart(e) {
    touchStartX.current = e.touches[0].clientX;
  }

  function handleTouchEnd(e) {
    if (touchStartX.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    const SWIPE_THRESHOLD = 50;
    if (deltaX > SWIPE_THRESHOLD) {
      setCurrentIndex((i) => Math.max(0, i - 1));
    } else if (deltaX < -SWIPE_THRESHOLD) {
      setCurrentIndex((i) => Math.min(quizSet.length - 1, i + 1));
    }
    touchStartX.current = null;
  }

  if (notFound && !savedProgress && stage === STAGES.INTRO) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-neutral-600">Mata pelajaran tidak ditemukan.</p>
        <BackButton href="/dashboard" label="Kembali ke Dashboard" />
      </main>
    );
  }

  if (stage === STAGES.INTRO) {
    if (savedProgress) {
      const answeredCount = Object.keys(savedProgress.answers || {}).length;
      const totalCount = savedProgress.quizSet.length;
      return (
        <main className="flex min-h-dvh flex-col gap-6 px-6 py-6">
          <BackButton href="/dashboard" />
          <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{config.label}</p>
              <h1 className="text-2xl font-bold text-brand-800">{displayName}</h1>
              <p className="mt-2 text-sm text-neutral-500">
                {mode === "review"
                  ? `Kamu punya sesi ulang soal yang belum selesai — ${answeredCount} dari ${totalCount} soal terjawab.`
                  : config.allowRestart
                    ? `Kamu punya latihan yang belum selesai — ${answeredCount} dari ${totalCount} soal terjawab.`
                    : `Asesmenmu masih berjalan — ${answeredCount} dari ${totalCount} soal terjawab. Sisa waktu ${formatDuration(savedProgress.remaining)}.`}
              </p>
            </div>
            <div className="flex w-full flex-col gap-3">
              <button className="btn-primary w-full" onClick={handleResume}>
                {mode === "review" ? "Lanjutkan Ulang Soal" : config.allowRestart ? "Lanjutkan Quiz" : "Lanjutkan Asesmen"}
              </button>
              {config.allowRestart && (
                <button className="btn-secondary w-full" onClick={handleStart} disabled={startingFresh}>
                  {startingFresh ? "Memuat..." : "Mulai Ulang"}
                </button>
              )}
            </div>
            {startError && <p className="text-sm text-red-600">{startError}</p>}
          </div>
        </main>
      );
    }

    if (mode === "review") {
      const pending = reviewPool?.questions.length || 0;
      const sessionSize = Math.min(config.questionCount, pending);
      return (
        <main className="flex min-h-dvh flex-col gap-6 px-6 py-6">
          <BackButton href="/dashboard" />
          <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{config.label}</p>
              <h1 className="text-2xl font-bold text-brand-800">{displayName}</h1>
              {pending > 0 ? (
                <>
                  <p className="mt-2 text-sm text-neutral-500">
                    {pending} soal perlu diulang · tanpa batas waktu
                    {pending > sessionSize ? ` · ${sessionSize} soal per sesi` : ""}
                  </p>
                  {reviewPool.topics.length > 0 && (
                    <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                      {reviewPool.topics.map((t) => (
                        <span key={t.label} className="rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-medium text-neutral-600">
                          {t.label} · {t.count}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="mx-auto mt-4 max-w-xs text-xs text-neutral-400">
                    Soal yang kamu jawab benar akan keluar dari daftar ini. Yang masih salah tetap ada sampai benar.
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-neutral-500">
                  {startError ? "" : "Tidak ada soal salah yang perlu diulang di mata pelajaran ini. Kerja bagus! 🎉"}
                </p>
              )}
            </div>
            {pending > 0 && (
              <button className="btn-primary w-full" onClick={handleStart} disabled={startingFresh}>
                {startingFresh ? "Memuat..." : config.startLabel}
              </button>
            )}
            {startError && <p className="text-sm text-red-600">{startError}</p>}
          </div>
        </main>
      );
    }

    if (focus) {
      const poolSize = focusPool?.length ?? 0;
      const sessionSize = Math.min(FOCUS_SESSION_SIZE, poolSize);
      return (
        <main className="flex min-h-dvh flex-col gap-6 px-6 py-6">
          <BackButton href="/dashboard" />
          <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">Latihan Topik</p>
              <h1 className="text-2xl font-bold text-brand-800">{focus.topic}</h1>
              <p className="text-xs text-neutral-400">{displayName}</p>
              {poolSize > 0 ? (
                <>
                  <p className="mt-3 text-sm text-neutral-500">
                    {sessionSize} soal · fokus: {FOCUS_LABELS[focus.mode]}
                  </p>
                  <p className="mx-auto mt-3 max-w-xs text-xs text-neutral-400">
                    Soal yang sebelumnya salah didahulukan, dan soal diurutkan dari yang mudah ke yang sulit.
                  </p>
                </>
              ) : (
                <p className="mt-3 text-sm text-neutral-500">{startError ? "" : "Belum ada soal untuk topik ini."}</p>
              )}
            </div>
            {poolSize > 0 ? (
              <button className="btn-primary w-full" onClick={handleStart} disabled={startingFresh}>
                {startingFresh ? "Memuat..." : "Mulai Latihan Topik"}
              </button>
            ) : (
              <Link href={`/practice/${subjectId}`} className="btn-secondary w-full text-center">
                Latihan Seluruh Mata Pelajaran
              </Link>
            )}
            {startError && <p className="text-sm text-red-600">{startError}</p>}
          </div>
        </main>
      );
    }

    const sessionSize = Math.min(config.questionCount, subjectMeta?.question_count || 0);
    return (
      <main className="flex min-h-dvh flex-col gap-6 px-6 py-6">
        <BackButton href="/dashboard" />
        <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{config.label}</p>
            <h1 className="text-2xl font-bold text-brand-800">{displayName}</h1>
            <p className="mt-2 text-sm text-neutral-500">
              {sessionSize} soal acak · waktu {subjectMeta?.time_minutes || 20} menit
            </p>
            {!config.allowRestart && (
              <ul className="mx-auto mt-4 max-w-xs list-disc space-y-1 pl-5 text-left text-xs text-neutral-500">
                <li>Waktu terus berjalan sampai jawaban dikumpulkan, juga kalau aplikasi ditutup.</li>
                <li>Jawaban tidak bisa diubah setelah dikumpulkan.</li>
                <li>Kunci jawaban tidak ditampilkan setelah selesai.</li>
              </ul>
            )}
          </div>
          <button
            className="btn-primary w-full"
            onClick={handleStart}
            disabled={sessionSize === 0 || startingFresh}
          >
            {startingFresh ? "Memuat..." : sessionSize === 0 ? "Belum ada soal" : config.startLabel}
          </button>
          {startError && <p className="text-sm text-red-600">{startError}</p>}
        </div>
      </main>
    );
  }

  if (stage === STAGES.RUNNING) {
    const question = quizSet[currentIndex];
    const isLast = currentIndex === quizSet.length - 1;

    return (
      <main className="flex min-h-dvh flex-col gap-5 px-5 py-6">
        <header className="flex items-center justify-between gap-2">
          <BackButton label={displayName} onClick={handleExit} />
          <div className="flex items-center gap-2">
            {config.showBadge && (
              <span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                {config.label}
              </span>
            )}
            {config.timed && <Timer durationSeconds={timerDuration} onExpire={handleFinish} />}
          </div>
        </header>

        {config.showNavigator && (
          <div className="flex flex-wrap gap-1.5" aria-label="Daftar soal">
            {quizSet.map((q, i) => {
              const answered = hasAnswer(answers[q.id]);
              const current = i === currentIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(i)}
                  aria-label={`Soal ${i + 1}${answered ? ", sudah dijawab" : ", belum dijawab"}`}
                  className={`h-8 w-8 rounded-lg border text-xs font-semibold ${
                    answered ? "bg-brand-500 text-white" : "bg-white text-neutral-500"
                  } ${current ? "border-brand-500 ring-2 ring-brand-200" : "border-brand-100"}`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
        )}

        <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
          <QuestionCard
            question={question}
            index={currentIndex}
            total={quizSet.length}
            value={answers[question.id]}
            onChange={(val) => setAnswers((prev) => ({ ...prev, [question.id]: val }))}
          />
          <p className="mt-2 text-center text-xs text-neutral-300">← Geser untuk pindah soal →</p>
        </div>

        <div className="mt-auto flex gap-3">
          <button
            className="btn-secondary flex-1"
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            disabled={currentIndex === 0}
          >
            Sebelumnya
          </button>
          {isLast ? (
            <button className="btn-primary flex-1" onClick={handleSubmitClick} disabled={saving}>
              {saving ? "Menyimpan..." : config.confirmSubmit ? "Kumpulkan" : "Selesai"}
            </button>
          ) : (
            <button className="btn-primary flex-1" onClick={() => setCurrentIndex((i) => i + 1)}>
              Berikutnya
            </button>
          )}
        </div>
      </main>
    );
  }

  const wrongNow = result.answers.filter((a) => !a.isCorrect).length;

  return (
    <main className="flex min-h-dvh flex-col gap-5 px-5 py-8">
      <BackButton href="/dashboard" />
      <div className="text-center">
        <h1 className="text-xl font-bold text-brand-800">{focus ? "Hasil Latihan Topik" : config.resultTitle}</h1>
        <p className="text-xs text-neutral-400">{focus ? `${focus.topic} · ${displayName}` : displayName}</p>
      </div>
      <ScoreSummary result={result} />
      <SessionRewards rewards={rewards} loading={rewardsLoading && !rewards} />
      {aiCheckStatus === "checking" && (
        <p className="text-center text-xs text-neutral-500">Memeriksa ulang jawaban isian dengan AI…</p>
      )}
      {aiCheckStatus === "done" && aiUpgradeCount > 0 && (
        <p className="card border-l-4 border-l-brand-500 text-sm text-neutral-800">
          {aiUpgradeCount} jawaban isian dinilai benar setelah diperiksa ulang oleh AI, jadi nilaimu naik.
        </p>
      )}
      {mode === "review" ? (
        <div className="card flex flex-col gap-2 text-sm text-neutral-800">
          <p>
            <span className="font-semibold text-green-600">{result.correctCount} soal</span> sudah benar dan keluar dari daftar ulang.
          </p>
          {wrongNow > 0 ? (
            <>
              <p>
                <span className="font-semibold text-red-500">{wrongNow} soal</span> masih salah dan tetap ada di daftar.
              </p>
              <button className="btn-primary" onClick={() => setInitKey((k) => k + 1)}>
                Ulangi Soal yang Masih Salah
              </button>
            </>
          ) : (
            <p className="text-neutral-500">Semua soal sudah benar. Kerja bagus! 🎉</p>
          )}
        </div>
      ) : (
        wrongNow > 0 && (
          <Link href={`/review/${subjectId}`} className="btn-secondary text-center">
            Ulangi {wrongNow} Soal yang Salah
          </Link>
        )
      )}
      <h2 className="text-sm font-bold text-brand-700">{config.showAnswerKey ? "Pembahasan" : "Rincian Jawaban"}</h2>
      {!config.showAnswerKey && (
        <p className="text-xs text-neutral-500">
          Pada asesmen, yang ditampilkan hanya jawabanmu dan benar/salahnya — kunci jawaban tidak dibuka.
        </p>
      )}
      <ReviewList answers={result.answers} showAnswerKey={config.showAnswerKey} />
      <button className="btn-primary" onClick={() => router.replace("/dashboard")}>
        Kembali ke Dashboard
      </button>
    </main>
  );
}
