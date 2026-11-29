"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { gradeLabel, QUESTION_STATUSES } from "@/lib/constants";
import { addQuestion, deleteQuestion, fetchSubject, updateQuestion } from "@/lib/questionBank";
import { buildAiQa, requestAiQaCheck } from "@/lib/aiQaCheck";
import { serverTimestamp } from "firebase/firestore";
import Link from "next/link";
import LoadingScreen from "@/components/LoadingScreen";
import BackButton from "@/components/BackButton";
import QuestionForm from "@/components/QuestionForm";
import QuestionListItem from "@/components/QuestionListItem";
import QuestionAuditPanel from "@/components/QuestionAuditPanel";
import SearchInput from "@/components/SearchInput";

export default function AdminSubjectPage() {
  const { grade, subjectId } = useParams();
  const router = useRouter();
  const { user, loading, canManageBank } = useAuth();

  const [subject, setSubject] = useState(null);
  const [subjectLoading, setSubjectLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [qaCheckingIds, setQaCheckingIds] = useState({});
  const [qaErrors, setQaErrors] = useState({});
  const [showAudit, setShowAudit] = useState(false);

  useEffect(() => {
    if (!loading && (!user || !canManageBank)) {
      router.replace("/dashboard");
    }
  }, [loading, user, canManageBank, router]);

  async function loadSubject() {
    setSubjectLoading(true);
    setSubject(await fetchSubject(grade, subjectId));
    setSubjectLoading(false);
  }

  useEffect(() => {
    if (user && canManageBank) loadSubject();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, canManageBank, grade, subjectId]);

  async function handleAdd(question) {
    await addQuestion(grade, subjectId, subject.name, question);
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

  async function handleStatusChange(question, nextStatus) {
    // A published question is what students actually get, so don't let a
    // question the audit flagged as clearly ambiguous go live by accident.
    if (nextStatus === "published" && ["kritis", "tinggi"].includes(question.audit?.severity)) {
      const ok = confirm(
        "Audit AI menandai soal ini ambigu / punya lebih dari satu jawaban benar. Tetap jadikan Aktif?\n\nBuka \"Audit Ambiguitas (AI)\" untuk melihat temuannya."
      );
      if (!ok) return;
    }
    await updateQuestion(grade, subjectId, question.id, { status: nextStatus });
    await loadSubject();
  }

  // An audit result was saved for one question — show it in the list without
  // reloading the whole subject (keeps scroll position).
  function handleAuditSaved(questionId, audit) {
    setSubject((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === questionId ? { ...q, audit } : q)),
    }));
  }

  // "Edit soal" from the audit results: clear the filters so the question is
  // actually in the list, open its form, and scroll to it.
  function handleEditFromAudit(question) {
    setSearch("");
    setStatusFilter("all");
    setShowAddForm(false);
    setEditingQuestionId(question.id);
    setTimeout(() => document.getElementById(`q-${question.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }

  // Runs the AI QA review for one question and saves the outcome on it. Only
  // the list item is updated afterwards (no full reload), so the page keeps
  // its scroll position and the other questions stay untouched.
  async function handleAiQaCheck(question) {
    if (question.qa?.status === "approved" || qaCheckingIds[question.id]) return;

    setQaCheckingIds((prev) => ({ ...prev, [question.id]: true }));
    setQaErrors((prev) => ({ ...prev, [question.id]: "" }));
    try {
      const result = await requestAiQaCheck({
        user,
        question,
        subjectName: subject.name,
        gradeLabel: gradeLabel(grade),
      });
      await updateQuestion(grade, subjectId, question.id, {
        qa: buildAiQa(question.qa, result, { uid: user.uid, timestamp: serverTimestamp() }),
      });
      const localQa = buildAiQa(question.qa, result, { uid: user.uid, timestamp: new Date() });
      setSubject((prev) => ({
        ...prev,
        questions: prev.questions.map((q) => (q.id === question.id ? { ...q, qa: localQa } : q)),
      }));
    } catch (err) {
      setQaErrors((prev) => ({ ...prev, [question.id]: err.message || "Gagal mengecek QA dengan AI." }));
    } finally {
      setQaCheckingIds((prev) => ({ ...prev, [question.id]: false }));
    }
  }

  if (loading || !user || !canManageBank || subjectLoading) return <LoadingScreen />;

  if (!subject) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-neutral-600">Mata pelajaran tidak ditemukan.</p>
        <BackButton href="/admin" label="Kembali ke Kelola Bank Soal" />
      </main>
    );
  }

  const questions = subject.questions || [];
  const topicSuggestions = [...new Set(questions.map((q) => (q.topic || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id"));
  const withoutTopicCount = questions.filter((q) => !(q.topic || "").trim()).length;
  const filteredQuestions = questions
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => q.question.toLowerCase().includes(search.trim().toLowerCase()))
    .filter(({ q }) => statusFilter === "all" || (q.status || "published") === statusFilter);

  return (
    <main className="flex min-h-dvh flex-col gap-5 px-5 py-8">
      <header className="flex flex-col gap-2">
        <BackButton href="/admin" label="Kembali" />
        <div>
          <h1 className="text-xl font-bold text-brand-800">{subject.name}</h1>
          <p className="text-xs text-neutral-500">
            {gradeLabel(grade)} · {questions.length} soal · {subject.time_minutes || 20} menit
          </p>
          {withoutTopicCount > 0 && (
            <p className="mt-1 text-xs text-amber-700">
              {withoutTopicCount} soal belum punya topik — jawabannya tidak ikut dihitung dalam penguasaan per topik.
            </p>
          )}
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

        {!showAddForm && questions.length > 0 && !showAudit && (
          <button className="btn-secondary flex items-center justify-center gap-2" onClick={() => setShowAudit(true)}>
            🔍 Audit Ambiguitas Soal (AI)
          </button>
        )}

        {showAudit && (
          <QuestionAuditPanel
            grade={grade}
            subjectId={subjectId}
            subject={subject}
            user={user}
            onAuditSaved={handleAuditSaved}
            onEditQuestion={handleEditFromAudit}
            onClose={() => setShowAudit(false)}
          />
        )}

        {questions.length === 0 && (
          <p className="card text-sm text-neutral-500">Belum ada soal. Tambahkan soal pertama di bawah.</p>
        )}

        {questions.length > 0 && (
          <div className="flex gap-2">
            <div className="flex-1">
              <SearchInput value={search} onChange={setSearch} placeholder="Cari soal..." />
            </div>
            <select
              className="input-field w-auto"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Semua status</option>
              {QUESTION_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {questions.length > 0 && filteredQuestions.length === 0 && (
          <p className="card text-sm text-neutral-500">Tidak ada soal yang cocok dengan pencarian.</p>
        )}

        {filteredQuestions.map(({ q, i }) => (
          <div key={q.id} id={`q-${q.id}`} className="scroll-mt-4">
            {editingQuestionId === q.id ? (
              <QuestionForm
                initialQuestion={q}
                onSave={handleUpdate}
                onCancel={() => setEditingQuestionId(null)}
                topicSuggestions={topicSuggestions}
              />
            ) : (
              <QuestionListItem
                question={q}
                index={i}
                onEdit={() => setEditingQuestionId(q.id)}
                onDelete={() => handleDelete(q)}
                onStatusChange={(nextStatus) => handleStatusChange(q, nextStatus)}
                onAiQaCheck={() => handleAiQaCheck(q)}
                qaChecking={Boolean(qaCheckingIds[q.id])}
                qaError={qaErrors[q.id] || ""}
              />
            )}
          </div>
        ))}

        {showAddForm ? (
          <QuestionForm onSave={handleAdd} onCancel={() => setShowAddForm(false)} topicSuggestions={topicSuggestions} />
        ) : (
          <button className="btn-primary" onClick={() => setShowAddForm(true)}>
            + Tambah Soal
          </button>
        )}
      </section>
    </main>
  );
}
