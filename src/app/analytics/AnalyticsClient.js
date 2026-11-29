"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { fetchAttempts } from "@/lib/userProfile";
import { QUIZ_MODE_CONFIG, filterAttemptsByMode } from "@/lib/quizModes";
import LoadingScreen from "@/components/LoadingScreen";
import ProfileAnalytics from "@/components/ProfileAnalytics";
import TopicMasterySection from "@/components/TopicMasterySection";
import WeakTopicAnalysis from "@/components/WeakTopicAnalysis";
import ModeTabs from "@/components/ModeTabs";
import TopNavbar from "@/components/TopNavbar";
import BottomNav from "@/components/BottomNav";

export default function AnalyticsClient() {
  const router = useRouter();
  const { user, profile, canManageBank, loading, isProfileComplete, logOut } = useAuth();
  const [attempts, setAttempts] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [mode, setMode] = useState("practice");

  useEffect(() => {
    if (!loading && (!user || !isProfileComplete)) {
      router.replace("/");
    }
  }, [loading, user, isProfileComplete, router]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setAttempts(await fetchAttempts(user.uid));
      setDataLoading(false);
    })();
  }, [user]);

  if (loading || !user || !isProfileComplete) return <LoadingScreen />;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopNavbar canManageBank={canManageBank} onLogout={logOut} />

      <main className="flex flex-1 flex-col gap-4 px-5 py-6 pb-24">
        <h1 className="text-xl font-bold text-brand-800">Analitik Belajar</h1>
        <ModeTabs value={mode} onChange={setMode} />

        {dataLoading ? (
          <LoadingScreen label="Memuat data..." />
        ) : (
          <>
            <ProfileAnalytics attempts={filterAttemptsByMode(attempts, mode)} unit={QUIZ_MODE_CONFIG[mode].unit} />
            <WeakTopicAnalysis attempts={filterAttemptsByMode(attempts, mode)} mode={mode} />
            <TopicMasterySection attempts={filterAttemptsByMode(attempts, mode)} mode={mode} />
          </>
        )}
      </main>

      <BottomNav active="analytics" profile={profile} />
    </div>
  );
}
