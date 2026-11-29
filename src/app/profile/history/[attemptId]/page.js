"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { getAttempt } from "@/lib/userProfile";
import { formatDate } from "@/lib/date";
import { QUIZ_MODE_CONFIG, modeOf } from "@/lib/quizModes";
import LoadingScreen from "@/components/LoadingScreen";
import BackButton from "@/components/BackButton";
import ScoreSummary from "@/components/ScoreSummary";
import ReviewList from "@/components/ReviewList";

export default function AttemptDetailPage() {
  const { attemptId } = useParams();
  const router = useRouter();
  const { user, loading, isProfileComplete } = useAuth();
  const [attempt, setAttempt] = useState(null);
  const [attemptLoading, setAttemptLoading] = useState(true);

  useEffect(() => {
    if (!loading && (!user || !isProfileComplete)) router.replace("/");
  }, [loading, user, isProfileComplete, router]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setAttempt(await getAttempt(user.uid, attemptId));
      setAttemptLoading(false);
    })();
  }, [user, attemptId]);

  if (loading || !user || !isProfileComplete || attemptLoading) return <LoadingScreen />;

  if (!attempt) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-neutral-600">Riwayat tidak ditemukan.</p>
        <BackButton href="/profile" label="Kembali ke Profil" />
      </main>
    );
  }

  const config = QUIZ_MODE_CONFIG[modeOf(attempt)];

  return (
    <main className="flex min-h-dvh flex-col gap-5 px-5 py-8">
      <BackButton href="/profile" />
      <div className="text-center">
        <h1 className="text-xl font-bold text-brand-800">{attempt.subjectName}</h1>
        <p className="text-xs text-neutral-400">
          {config.label} · {formatDate(attempt.createdAt)}
        </p>
      </div>
      <ScoreSummary result={attempt} />
      <h2 className="text-sm font-bold text-brand-700">{config.showAnswerKey ? "Pembahasan" : "Rincian Jawaban"}</h2>
      <ReviewList answers={attempt.answers || []} showAnswerKey={config.showAnswerKey} />
    </main>
  );
}
