"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { ADMIN_UID, gradeLabel } from "@/lib/constants";
import { addQuestion, deleteQuestion, fetchSubject, updateQuestion } from "@/lib/questionBank";
import Link from "next/link";
import LoadingScreen from "@/components/LoadingScreen";
import BackButton from "@/components/BackButton";
import QuestionForm from "@/components/QuestionForm";
import QuestionListItem from "@/components/QuestionListItem";

export default function AdminSubjectPage() {
  const { grade, subjectId } = useParams();
  const router = useRouter();
  const { user, loading } = useAuth();

  const [subject, setSubject] = useState(null);
  const [subjectLoading, setSubjectLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState(null);

  useEffect(() => {
    if (!loading && (!user || user.uid !== ADMIN_UID)) {
      router.replace("/dashboard");
    }
  }, [loading, user, router]);

  async function loadSubject() {
    setSubjectLoading(true);
    setSubject(await fetchSubject(grade, subjectId));
    setSubjectLoading(false);
  }

  useEffect(() => {
    if (user?.uid === ADMIN_UID) loadSubject();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, grade, subjectId]);

  async function handleAdd(question) {
    await addQuestion(grade, subjectId, question);
    setShowAddForm(false);
    await loadSubject();
  }

  async function handleUpdate(question) {
    await updateQuestion(grade, subjectId, editingQuestionId, question);
    setEditingQuestionId(null);
    await loadSubject();
  }

  async function handleDelete(question) {
    if (!confirm(`Hapus soal ini?`)) return;
    await deleteQuestion(grade, subjectId, question.id);
    await loadSubject();
  }

  if (loading || !user || user.uid !== ADMIN_UID || subjectLoading) return <LoadingScreen />;

  if (!subject) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-brand-600">Mata pelajaran tidak ditemukan.</p>
        <BackButton href="/admin" label="Kembali ke Kelola Bank Soal" />
      </main>
    );
  }

  const questions = subject.questions || [];

  return (
    <main className="flex min-h-dvh flex-col gap-5 px-5 py-8">
      <header className="flex flex-col gap-2">
        <BackButton href="/admin" label="Kembali" />
        <div>
          <h1 className="text-xl font-bold text-brand-800">{subject.name}</h1>
          <p className="text-xs text-brand-500">
            {gradeLabel(grade)} · {questions.length} soal · {subject.time_minutes || 20} menit
          </p>
        </div>
      </header>

      <section className="flex flex-col gap-2">
        {showAddForm ? null : (
          <Link
            href={`/admin/${grade}/${subjectId}/ai-generate`}
            className="btn-secondary flex items-center justify-center gap-2"
          >
            ✨ Buat Soal dengan AI (dari Foto)
          </Link>
        )}

        {questions.length === 0 && (
          <p className="card text-sm text-brand-500">Belum ada soal. Tambahkan soal pertama di bawah.</p>
        )}

        {questions.map((q, i) =>
          editingQuestionId === q.id ? (
            <QuestionForm
              key={q.id}
              initialQuestion={q}
              onSave={handleUpdate}
              onCancel={() => setEditingQuestionId(null)}
            />
          ) : (
            <QuestionListItem
              key={q.id}
              question={q}
              index={i}
              onEdit={() => setEditingQuestionId(q.id)}
              onDelete={() => handleDelete(q)}
            />
          )
        )}

        {showAddForm ? (
          <QuestionForm onSave={handleAdd} onCancel={() => setShowAddForm(false)} />
        ) : (
          <button className="btn-primary" onClick={() => setShowAddForm(true)}>
            + Tambah Soal
          </button>
        )}
      </section>
    </main>
  );
}
