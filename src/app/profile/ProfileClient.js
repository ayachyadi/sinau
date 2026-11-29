"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { fetchAttempts, deleteAllAttempts } from "@/lib/userProfile";
import { fetchSubjects } from "@/lib/questionBank";
import { gradeLabel } from "@/lib/constants";
import { computeGamification } from "@/lib/gamification";
import { getQueuedAttempts, removeQueuedAttempt } from "@/lib/attemptQueue";
import { mergeAttempts } from "@/lib/wrongQuestions";
import { filterAttemptsByMode } from "@/lib/quizModes";
import LoadingScreen from "@/components/LoadingScreen";
import Avatar from "@/components/Avatar";
import EditProfileForm from "@/components/EditProfileForm";
import AchievementGrid from "@/components/AchievementGrid";
import ModeTabs from "@/components/ModeTabs";
import HistoryListItem from "@/components/HistoryListItem";
import TopNavbar from "@/components/TopNavbar";
import BottomNav from "@/components/BottomNav";

export default function ProfileClient() {
  const router = useRouter();
  const { user, profile, canManageBank, loading, isProfileComplete, refreshProfile, logOut } = useAuth();
  const [attempts, setAttempts] = useState([]);
  const [subjectsCount, setSubjectsCount] = useState(0);
  const [queued, setQueued] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [historyFilter, setHistoryFilter] = useState("all");

  useEffect(() => {
    if (!loading && (!user || !isProfileComplete)) router.replace("/");
  }, [loading, user, isProfileComplete, router]);

  useEffect(() => {
    if (!user || !profile?.grade) return;
    (async () => {
      const [a, s, q] = await Promise.all([fetchAttempts(user.uid), fetchSubjects(profile.grade), getQueuedAttempts(user.uid)]);
      setAttempts(a);
      setSubjectsCount(s.length);
      setQueued(q);
      setDataLoading(false);
    })();
  }, [user, profile]);

  // "Lihat semua" on the dashboard links to /profile#pencapaian; the grid only exists once the data has loaded.
  useEffect(() => {
    if (!dataLoading && typeof window !== "undefined" && window.location.hash === "#pencapaian") {
      document.getElementById("pencapaian")?.scrollIntoView({ block: "start" });
    }
  }, [dataLoading]);

  if (loading || !user || !isProfileComplete) return <LoadingScreen />;

  // XP, streak and achievements are derived from the whole history (including sessions still queued on this device).
  const gamification = computeGamification({ attempts: mergeAttempts(attempts, queued), goalHistory: profile?.dailyGoal?.history, subjectsCount });
  const visibleAttempts = filterAttemptsByMode(attempts, historyFilter);

  async function handleResetHistory() {
    const confirmed = confirm(
      "Yakin ingin mereset riwayat dan pencapaian?\n\nSemua riwayat latihan & asesmen, XP, streak, dan pencapaian akan terhapus permanen dan tidak bisa dikembalikan. Nama, kelas, dan foto profil tidak akan terpengaruh."
    );
    if (!confirmed) return;

    setResetting(true);
    try {
      await deleteAllAttempts(user.uid);
      // Sessions still queued on this device would otherwise keep counting (and be uploaded again).
      for (const item of queued) await removeQueuedAttempt(item.localId);
      setAttempts([]);
      setQueued([]);
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopNavbar canManageBank={canManageBank} onLogout={logOut} />

      <main className="flex flex-1 flex-col gap-6 px-5 py-6 pb-24">
        {editing ? (
          <EditProfileForm
            user={user}
            profile={profile}
            onSaved={async () => {
              await refreshProfile();
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <div className="card flex flex-col items-center gap-2 text-center">
            <Avatar url={profile.childPhotoURL} name={profile.childName} size={80} />
            <p className="text-lg font-bold text-neutral-800">{profile.childName}</p>
            <p className="text-xs text-neutral-500">
              {gradeLabel(profile.grade)} · {user.email}
            </p>
            <button className="btn-secondary mt-2" onClick={() => setEditing(true)}>
              Ubah Profil
            </button>
          </div>
        )}

        <AchievementGrid gamification={gamification} />

        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-bold text-brand-700">Riwayat</h2>
          <ModeTabs value={historyFilter} onChange={setHistoryFilter} includeAll includeReview />
          {dataLoading ? (
            <p className="text-sm text-neutral-500">Memuat...</p>
          ) : visibleAttempts.length === 0 ? (
            <p className="card text-sm text-neutral-500">
              {attempts.length === 0 ? "Belum ada riwayat." : "Belum ada riwayat untuk kategori ini."}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {visibleAttempts.map((a) => (
                <HistoryListItem key={a.id} attempt={a} />
              ))}
            </div>
          )}
        </section>

        {!dataLoading && attempts.length > 0 && (
          <section className="flex flex-col gap-2 rounded-xl2 border border-red-200 bg-red-50 p-4">
            <h2 className="text-sm font-bold text-red-600">Reset Riwayat & Pencapaian</h2>
            <p className="text-xs text-neutral-600">
              Menghapus semua riwayat latihan dan asesmen, dan mengembalikan XP, streak, dan pencapaian ke awal. Tindakan ini
              permanen dan tidak bisa dibatalkan. Profil (nama, kelas, foto) tidak terpengaruh.
            </p>
            <button
              onClick={handleResetHistory}
              disabled={resetting}
              className="self-start rounded-xl2 border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition active:scale-[0.98] disabled:opacity-50"
            >
              {resetting ? "Mereset..." : "Reset Riwayat & Pencapaian"}
            </button>
          </section>
        )}
      </main>

      <BottomNav active="profile" profile={profile} />
    </div>
  );
}
