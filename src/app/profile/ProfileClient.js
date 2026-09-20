"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { fetchAttempts } from "@/lib/userProfile";
import { fetchSubjects } from "@/lib/questionBank";
import { gradeLabel } from "@/lib/constants";
import { computeMilestones } from "@/lib/milestones";
import LoadingScreen from "@/components/LoadingScreen";
import BackButton from "@/components/BackButton";
import Avatar from "@/components/Avatar";
import EditProfileForm from "@/components/EditProfileForm";
import MilestoneBadge from "@/components/MilestoneBadge";
import HistoryListItem from "@/components/HistoryListItem";
import ProfileAnalytics from "@/components/ProfileAnalytics";

export default function ProfileClient() {
  const router = useRouter();
  const { user, profile, loading, isProfileComplete, refreshProfile } = useAuth();
  const [attempts, setAttempts] = useState([]);
  const [subjectsCount, setSubjectsCount] = useState(0);
  const [dataLoading, setDataLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!loading && (!user || !isProfileComplete)) router.replace("/");
  }, [loading, user, isProfileComplete, router]);

  useEffect(() => {
    if (!user || !profile?.grade) return;
    (async () => {
      const [a, s] = await Promise.all([fetchAttempts(user.uid), fetchSubjects(profile.grade)]);
      setAttempts(a);
      setSubjectsCount(s.length);
      setDataLoading(false);
    })();
  }, [user, profile]);

  if (loading || !user || !isProfileComplete) return <LoadingScreen />;

  const milestones = computeMilestones(attempts, subjectsCount);

  return (
    <main className="flex min-h-dvh flex-col gap-6 px-5 py-8">
      <BackButton href="/dashboard" />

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
          <p className="text-lg font-bold text-brand-800">{profile.childName}</p>
          <p className="text-xs text-brand-500">
            {gradeLabel(profile.grade)} · {user.email}
          </p>
          <button className="btn-secondary mt-2" onClick={() => setEditing(true)}>
            Ubah Profil
          </button>
        </div>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-brand-700">Analitik Belajar</h2>
        {dataLoading ? (
          <p className="text-sm text-brand-500">Memuat...</p>
        ) : (
          <ProfileAnalytics attempts={attempts} />
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-brand-700">Milestone</h2>
        <div className="grid grid-cols-2 gap-2">
          {milestones.map((m) => (
            <MilestoneBadge key={m.id} milestone={m} />
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-brand-700">Riwayat Latihan</h2>
        {dataLoading ? (
          <p className="text-sm text-brand-500">Memuat...</p>
        ) : attempts.length === 0 ? (
          <p className="card text-sm text-brand-500">Belum ada riwayat latihan.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {attempts.map((a) => (
              <HistoryListItem key={a.id} attempt={a} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
