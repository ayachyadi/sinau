"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { GRADE_OPTIONS } from "@/lib/constants";
import { createSubject, deleteSubject, fetchSubjects } from "@/lib/questionBank";
import LoadingScreen from "@/components/LoadingScreen";
import BackButton from "@/components/BackButton";
import AdminBankUploader from "@/components/AdminBankUploader";
import SubjectForm from "@/components/SubjectForm";
import SearchInput from "@/components/SearchInput";

export default function AdminClient() {
  const router = useRouter();
  const { user, loading, canManageBank } = useAuth();
  const [grade, setGrade] = useState(GRADE_OPTIONS[0].value);
  const [subjects, setSubjects] = useState([]);
  const [subjectsLoading, setSubjectsLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!loading && (!user || !canManageBank)) {
      router.replace("/dashboard");
    }
  }, [loading, user, canManageBank, router]);

  async function loadSubjects() {
    setSubjectsLoading(true);
    setSubjects(await fetchSubjects(grade));
    setSubjectsLoading(false);
  }

  useEffect(() => {
    if (user && canManageBank) loadSubjects();
    setSearch("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, canManageBank, grade]);

  async function handleCreate({ name, time_minutes }) {
    await createSubject(grade, { name, time_minutes });
    setShowCreateForm(false);
    await loadSubjects();
  }

  async function handleDelete(subject) {
    if (!confirm(`Hapus mata pelajaran "${subject.name}" beserta semua soalnya?`)) return;
    await deleteSubject(grade, subject.id);
    await loadSubjects();
  }

  if (loading || !user || !canManageBank) return <LoadingScreen />;

  const filteredSubjects = subjects.filter((s) =>
    s.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <main className="flex min-h-dvh flex-col gap-5 px-5 py-8">
      <header className="flex flex-col gap-2">
        <BackButton href="/dashboard" />
        <div>
          <h1 className="text-xl font-bold text-brand-800">Kelola Bank Soal</h1>
          <p className="text-xs text-neutral-500">Tambah, ubah, atau hapus soal per kelas dan mata pelajaran.</p>
        </div>
      </header>

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-brand-50 p-1">
        {GRADE_OPTIONS.map((g) => (
          <button
            key={g.value}
            onClick={() => setGrade(g.value)}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition ${
              grade === g.value ? "bg-white text-brand-700 shadow-sm" : "text-neutral-400"
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>

      <section className="flex flex-col gap-2">
        {subjectsLoading ? (
          <p className="text-sm text-neutral-500">Memuat...</p>
        ) : (
          <>
            {subjects.length === 0 ? (
              <p className="card text-sm text-neutral-500">Belum ada mata pelajaran untuk kelas ini.</p>
            ) : (
              <>
                <SearchInput value={search} onChange={setSearch} placeholder="Cari mata pelajaran..." />
                {filteredSubjects.length === 0 && (
                  <p className="card text-sm text-neutral-500">Tidak ada mata pelajaran yang cocok.</p>
                )}
                {filteredSubjects.map((s) => (
                  <div key={s.id} className="card flex items-center justify-between gap-3">
                    <Link href={`/admin/${grade}/${s.id}`} className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-neutral-800">{s.name}</p>
                      <p className="text-xs text-neutral-500">
                        {s.question_count || s.questions?.length || 0} soal · {s.time_minutes || 20} menit
                      </p>
                    </Link>
                    <div className="flex shrink-0 gap-3 text-xs font-semibold">
                      <Link href={`/admin/${grade}/${s.id}`} className="text-brand-600 underline">
                        Kelola
                      </Link>
                      <button onClick={() => handleDelete(s)} className="text-red-500 underline">
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )}
          </>
        )}

        {showCreateForm ? (
          <SubjectForm onCreate={handleCreate} onCancel={() => setShowCreateForm(false)} />
        ) : (
          <button className="btn-secondary" onClick={() => setShowCreateForm(true)}>
            + Tambah Mata Pelajaran
          </button>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <button
          className="text-left text-xs font-semibold text-neutral-400 underline"
          onClick={() => setShowImport((v) => !v)}
        >
          {showImport ? "Sembunyikan impor massal (JSON)" : "Impor massal lewat file JSON"}
        </button>
        {showImport && <AdminBankUploader onDone={loadSubjects} />}
      </section>
    </main>
  );
}
