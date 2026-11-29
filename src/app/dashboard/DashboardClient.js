"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { fetchAttempts, saveDailyGoal } from "@/lib/userProfile";
import { gradeLabel } from "@/lib/constants";
import LoadingScreen from "@/components/LoadingScreen";
import GamificationHero from "@/components/GamificationHero";
import AchievementsPreview from "@/components/AchievementsPreview";
import NextPracticeCard from "@/components/NextPracticeCard";
import { getQueuedAttempts } from "@/lib/attemptQueue";
import { computeWrongQuestions, mergeAttempts } from "@/lib/wrongQuestions";
import { computeRecommendations } from "@/lib/recommendations";
import { computeGamification } from "@/lib/gamification";
import { applyGoalChange, normalizeGoalHistory } from "@/lib/dailyGoal";
import { dayKey, dayNumber, keyFromDayNumber } from "@/lib/dayUtils";
import { fetchSubjects } from "@/lib/questionBank";
import TopNavbar from "@/components/TopNavbar";
import BottomNav from "@/components/BottomNav";

// Beranda anak: fokus pada PROGRES (level & XP, streak, target harian, pencapaian) dan
// langkah berikutnya — bukan analitik. Rata-rata nilai, tren, dan penguasaan per topik ada
// di halaman Analytics.
export default function DashboardClient() {
  const router = useRouter();
  const { user, profile, loading, canManageBank, isProfileComplete, logOut } = useAuth();
  const [attempts, setAttempts] = useState([]); // Firestore + antrean di perangkat
  const [subjects, setSubjects] = useState([]);
  const [goalHistory, setGoalHistory] = useState([]);
  const [goalError, setGoalError] = useState("");
  const [dataLoading, setDataLoading] = useState(true);

  useEffect(() => {
    if (!loading && (!user || !isProfileComplete)) {
      router.replace("/");
    }
  }, [loading, user, isProfileComplete, router]);

  useEffect(() => {
    if (!user || !profile) return;
    setGoalHistory(normalizeGoalHistory(profile.dailyGoal && profile.dailyGoal.history));
    (async () => {
      const fetched = await fetchAttempts(user.uid);
      // Sesi yang baru selesai tapi belum tersinkron ke Firestore ikut dihitung.
      setAttempts(mergeAttempts(fetched, await getQueuedAttempts(user.uid)));
      // Daftar mata pelajaran bersifat opsional (untuk mata pelajaran yang belum pernah dicoba
      // dan pencapaian "Jelajah Semua Mapel"); tanpa itu semuanya tetap berjalan dari riwayat.
      try {
        setSubjects(await fetchSubjects(profile.grade));
      } catch {
        // offline
      }
      setDataLoading(false);
    })();
  }, [user, profile]);

  const gamification = useMemo(() => computeGamification({ attempts, goalHistory, subjectsCount: subjects.length }), [attempts, goalHistory, subjects]);
  const recommendations = useMemo(() => computeRecommendations({ attempts, subjects }).recommendations, [attempts, subjects]);
  const wrongTotal = useMemo(() => computeWrongQuestions(attempts).total, [attempts]);

  // Target baru berlaku mulai hari ini kalau target hari ini belum tercapai, kalau sudah
  // tercapai mulai besok (lihat dailyGoal.js).
  async function handleGoalChange(target) {
    const today = dayKey(Date.now());
    const tomorrow = keyFromDayNumber(dayNumber(today) + 1);
    const previous = goalHistory;
    const next = applyGoalChange(previous, target, today, tomorrow, gamification.dailyGoal.reached);
    setGoalHistory(next);
    setGoalError("");
    try {
      await saveDailyGoal(user.uid, next);
    } catch {
      setGoalHistory(previous);
      setGoalError("Gagal menyimpan target. Coba lagi.");
    }
  }

  if (loading || !user || !isProfileComplete) return <LoadingScreen />;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopNavbar canManageBank={canManageBank} onLogout={logOut} />

      <main className="flex flex-1 flex-col gap-6 px-5 py-6 pb-24">
        <div>
          <p className="text-xs text-neutral-400">Selamat belajar,</p>
          <h1 className="text-xl font-bold text-brand-800">{profile.childName}</h1>
          <p className="text-xs text-neutral-400">{gradeLabel(profile.grade)}</p>
        </div>

        {dataLoading ? (
          <LoadingScreen label="Memuat data..." />
        ) : (
          <>
            <GamificationHero gamification={gamification} goalHistory={goalHistory} todayKey={dayKey(Date.now())} onGoalChange={handleGoalChange} goalError={goalError} />
            <NextPracticeCard recommendations={recommendations} variant="child" />
            <div className="flex flex-col gap-2">
              <Link href="/belajar?mode=practice" className="btn-primary">
                Mulai Latihan
              </Link>
              <Link href="/belajar?mode=assessment" className="btn-secondary">
                Mulai Asesmen
              </Link>
              {wrongTotal > 0 && (
                <Link href="/review" className="btn-secondary">
                  Ulang Soal Salah ({wrongTotal})
                </Link>
              )}
            </div>
            <AchievementsPreview gamification={gamification} />
          </>
        )}
      </main>

      <BottomNav active="home" profile={profile} />
    </div>
  );
}
