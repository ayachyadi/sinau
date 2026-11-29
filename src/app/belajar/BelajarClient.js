"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { fetchSubjects } from "@/lib/questionBank";
import { gradeLabel } from "@/lib/constants";
import { QUIZ_MODE_CONFIG, normalizeMode } from "@/lib/quizModes";
import LoadingScreen from "@/components/LoadingScreen";
import SubjectCard from "@/components/SubjectCard";
import SearchInput from "@/components/SearchInput";
import ModeTabs from "@/components/ModeTabs";
import TopNavbar from "@/components/TopNavbar";
import BottomNav from "@/components/BottomNav";

export default function BelajarClient() {
  const router = useRouter();
  const { user, profile, canManageBank, loading, isProfileComplete, logOut } = useAuth();
  const [subjects, setSubjects] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [search, setSearch] = useState("");
  // The Home buttons link here with ?mode=practice|assessment; the tabs below
  // still let the user switch afterwards.
  const searchParams = useSearchParams();
  const [mode, setMode] = useState(normalizeMode(searchParams.get("mode")) === "assessment" ? "assessment" : "practice");

  useEffect(() => {
    if (!loading && (!user || !isProfileComplete)) {
      router.replace("/");
    }
  }, [loading, user, isProfileComplete, router]);

  useEffect(() => {
    if (!user || !profile?.grade) return;
    (async () => {
      setSubjects(await fetchSubjects(profile.grade));
      setDataLoading(false);
    })();
  }, [user, profile]);

  if (loading || !user || !isProfileComplete) return <LoadingScreen />;

  const filteredSubjects = subjects.filter((s) =>
    s.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <TopNavbar canManageBank={canManageBank} onLogout={logOut} />

      <main className="flex flex-1 flex-col gap-4 px-5 py-6 pb-24">
        <h1 className="text-xl font-bold text-brand-800">Pilih Mata Pelajaran</h1>

        <div className="flex flex-col gap-2">
          <ModeTabs value={mode} onChange={setMode} />
          <p className="text-xs text-neutral-500">{QUIZ_MODE_CONFIG[mode].description}</p>
        </div>

        {dataLoading ? (
          <LoadingScreen label="Memuat data..." />
        ) : subjects.length === 0 ? (
          <p className="card text-sm text-neutral-500">
            Bank soal untuk {gradeLabel(profile.grade)} belum tersedia. Hubungi admin untuk menambahkannya.
          </p>
        ) : (
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="Cari mata pelajaran..." />
            {filteredSubjects.length === 0 ? (
              <p className="card text-sm text-neutral-500">Tidak ada mata pelajaran yang cocok.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {filteredSubjects.map((s) => (
                  <SubjectCard key={s.id} subject={s} mode={mode} />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      <BottomNav active="belajar" profile={profile} />
    </div>
  );
}
