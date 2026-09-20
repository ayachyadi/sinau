"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { fetchSubject, generateQuizSet } from "@/lib/questionBank";
import { QUESTIONS_PER_SESSION } from "@/lib/constants";
import { computeResults } from "@/lib/scoring";
import { saveAttempt } from "@/lib/userProfile";
import LoadingScreen from "@/components/LoadingScreen";
import QuestionCard from "@/components/QuestionCard";
import Timer from "@/components/Timer";
import ScoreSummary from "@/components/ScoreSummary";
import ReviewList from "@/components/ReviewList";
import BackButton from "@/components/BackButton";

const STAGES = { INTRO: "intro", RUNNING: "running", FINISHED: "finished" };

export default function PracticePage() {
  const { subjectId } = useParams();
  const router = useRouter();
  const { user, profile, loading, isProfileComplete } = useAuth();

  const [subject, setSubject] = useState(null);
  const [subjectLoading, setSubjectLoading] = useState(true);
  const [stage, setStage] = useState(STAGES.INTRO);
  const [quizSet, setQuizSet] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [startedAt, setStartedAt] = useState(null);
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading && (!user || !isProfileComplete)) router.replace("/");
  }, [loading, user, isProfileComplete, router]);

  useEffect(() => {
    if (!profile?.grade || !subjectId) return;
    (async () => {
      const s = await fetchSubject(profile.grade, subjectId);
      setSubject(s);
      setSubjectLoading(false);
    })();
  }, [profile, subjectId]);

  function handleStart() {
    const set = generateQuizSet(subject.questions);
    setQuizSet(set);
    setAnswers({});
    setCurrentIndex(0);
    setStartedAt(Date.now());
    setStage(STAGES.RUNNING);
  }

  async function handleFinish() {
    if (saving) return;
    setSaving(true);
    const durationLimitSeconds = (subject.time_minutes || 20) * 60;
    const timeSpentSeconds = Math.min(
      durationLimitSeconds,
      Math.round((Date.now() - startedAt) / 1000)
    );
    const computed = computeResults(quizSet, answers, timeSpentSeconds, durationLimitSeconds);
    setResult(computed);
    setStage(STAGES.FINISHED);

    try {
      await saveAttempt(user.uid, {
        subjectId: subject.id,
        subjectName: subject.name,
        score: computed.score,
        correctCount: computed.correctCount,
        totalQuestions: computed.totalQuestions,
        timeSpentSeconds: computed.timeSpentSeconds,
        durationLimitSeconds: computed.durationLimitSeconds,
        answers: computed.answers,
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading || !user || !isProfileComplete || subjectLoading) return <LoadingScreen />;

  if (!subject) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-brand-600">Mata pelajaran tidak ditemukan.</p>
        <BackButton href="/dashboard" label="Kembali ke Dashboard" />
      </main>
    );
  }

  if (stage === STAGES.INTRO) {
    const sessionSize = Math.min(QUESTIONS_PER_SESSION, subject.questions?.length || 0);
    return (
      <main className="flex min-h-dvh flex-col gap-6 px-6 py-6">
        <BackButton href="/dashboard" />
        <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <div>
            <h1 className="text-2xl font-bold text-brand-800">{subject.name}</h1>
            <p className="mt-2 text-sm text-brand-500">
              {sessionSize} soal acak · waktu {subject.time_minutes || 20} menit
            </p>
          </div>
          <button className="btn-primary w-full" onClick={handleStart} disabled={sessionSize === 0}>
            {sessionSize === 0 ? "Belum ada soal" : "Mulai Latihan"}
          </button>
        </div>
      </main>
    );
  }

  if (stage === STAGES.RUNNING) {
    const question = quizSet[currentIndex];
    const isLast = currentIndex === quizSet.length - 1;

    return (
      <main className="flex min-h-dvh flex-col gap-5 px-5 py-6">
        <header className="flex items-center justify-between">
          <BackButton
            label={subject.name}
            onClick={() => {
              if (confirm("Keluar sekarang? Progres latihan ini akan hilang.")) {
                router.replace("/dashboard");
              }
            }}
          />
          <Timer durationSeconds={(subject.time_minutes || 20) * 60} onExpire={handleFinish} />
        </header>

        <QuestionCard
          question={question}
          index={currentIndex}
          total={quizSet.length}
          value={answers[question.id]}
          onChange={(val) => setAnswers((prev) => ({ ...prev, [question.id]: val }))}
        />

        <div className="mt-auto flex gap-3">
          <button
            className="btn-secondary flex-1"
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            disabled={currentIndex === 0}
          >
            Sebelumnya
          </button>
          {isLast ? (
            <button className="btn-primary flex-1" onClick={handleFinish} disabled={saving}>
              {saving ? "Menyimpan..." : "Selesai"}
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

  return (
    <main className="flex min-h-dvh flex-col gap-5 px-5 py-8">
      <BackButton href="/dashboard" />
      <h1 className="text-center text-xl font-bold text-brand-800">Hasil Latihan</h1>
      <ScoreSummary result={result} />
      <h2 className="text-sm font-bold text-brand-700">Pembahasan</h2>
      <ReviewList answers={result.answers} />
      <button className="btn-primary" onClick={() => router.replace("/dashboard")}>
        Kembali ke Dashboard
      </button>
    </main>
  );
}
