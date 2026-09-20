"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { fetchAttempts } from "@/lib/userProfile";
import { fetchSubjects } from "@/lib/questionBank";
import { gradeLabel, ADMIN_UID } from "@/lib/constants";
import LoadingScreen from "@/components/LoadingScreen";
import DashboardStats from "@/components/DashboardStats";
import SubjectCard from "@/components/SubjectCard";
import SearchInput from "@/components/SearchInput";
import Avatar from "@/components/Avatar";
import Link from "next/link";

export default function DashboardClient() {
  const router = useRouter();
  const { user, profile, loading, isProfileComplete, logOut } = useAuth();
  const [attempts, setAttempts] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!loading && (!user || !isProfileComplete)) {
      router.replace("/");
    }
  }, [loading, user, isProfileComplete, router]);

  useEffect(() => {
    if (!user || !profile?.grade) return;
    (async () => {
      const [a, s] = await Promise.all([fetchAttempts(user.uid), fetchSubjects(profile.grade)]);
      setAttempts(a);
      setSubjects(s);
      setDataLoading(false);
    })();
  }, [user, profile]);

  if (loading || !user || !isProfileComplete) return <LoadingScreen />;

  const filteredSubjects = subjects.filter((s) =>
    s.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <main className="flex min-h-dvh flex-col gap-6 px-5 py-8">
      <header className="flex items-center justify-between">
        <Link href="/profile" className="flex items-center gap-3">
          <Avatar url={profile.childPhotoURL} name={profile.childName} size={48} />
          <div>
            <p className="text-xs text-brand-400">Selamat belajar,</p>
            <h1 className="text-xl font-bold text-brand-800">{profile.childName}</h1>
            <p className="text-xs text-brand-400">{gradeLabel(profile.grade)}</p>
          </div>
        </Link>
        <button onClick={logOut} className="text-xs font-semibold text-brand-500 underline">
          Keluar
        </button>
      </header>

      {dataLoading ? (
        <LoadingScreen label="Memuat data..." />
      ) : (
        <>
          <DashboardStats attempts={attempts} />

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-bold text-brand-700">Pilih Mata Pelajaran</h2>
            {subjects.length === 0 ? (
              <p className="card text-sm text-brand-500">
                Bank soal untuk {gradeLabel(profile.grade)} belum tersedia. Hubungi admin untuk menambahkannya.
              </p>
            ) : (
              <>
                <SearchInput value={search} onChange={setSearch} placeholder="Cari mata pelajaran..." />
                {filteredSubjects.length === 0 ? (
                  <p className="card text-sm text-brand-500">Tidak ada mata pelajaran yang cocok.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {filteredSubjects.map((s) => (
                      <SubjectCard key={s.id} subject={s} />
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          {user.uid === ADMIN_UID && (
            <Link href="/admin" className="text-center text-xs font-semibold text-brand-400 underline">
              Kelola Bank Soal (Admin)
            </Link>
          )}
        </>
      )}
    </main>
  );
}
