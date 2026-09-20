"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { ADMIN_UID, gradeLabel } from "@/lib/constants";
import { addQuestions, fetchSubject } from "@/lib/questionBank";
import { fileToResizedImage } from "@/lib/image";
import LoadingScreen from "@/components/LoadingScreen";
import BackButton from "@/components/BackButton";
import AIQuestionPreviewItem from "@/components/AIQuestionPreviewItem";

export default function AIGenerateQuestionsPage() {
  const { grade, subjectId } = useParams();
  const router = useRouter();
  const { user, loading } = useAuth();

  const [subject, setSubject] = useState(null);
  const [subjectLoading, setSubjectLoading] = useState(true);

  const [previewUrl, setPreviewUrl] = useState(null);
  const [imageData, setImageData] = useState(null); // { base64, mimeType }
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [generatedQuestions, setGeneratedQuestions] = useState(null); // null = not generated yet
  const [checkedIds, setCheckedIds] = useState({});
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(null);

  useEffect(() => {
    if (!loading && (!user || user.uid !== ADMIN_UID)) {
      router.replace("/dashboard");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (user?.uid !== ADMIN_UID) return;
    (async () => {
      setSubject(await fetchSubject(grade, subjectId));
      setSubjectLoading(false);
    })();
  }, [user, grade, subjectId]);

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setGeneratedQuestions(null);
    setSavedCount(null);
    try {
      const resized = await fileToResizedImage(file);
      setImageData({ base64: resized.base64, mimeType: resized.mimeType });
      setPreviewUrl(resized.previewUrl);
    } catch (err) {
      setError(err.message || "Gagal memproses gambar.");
    }
  }

  async function handleGenerate() {
    if (!imageData) return;
    setGenerating(true);
    setError("");
    setGeneratedQuestions(null);
    try {
      const res = await fetch("/api/generate-questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: imageData.base64,
          mimeType: imageData.mimeType,
          subjectName: subject?.name,
          gradeLabel: gradeLabel(grade),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal membuat soal dari gambar ini.");
        return;
      }
      setGeneratedQuestions(data.questions);
      setCheckedIds(Object.fromEntries(data.questions.map((q) => [q.id, true])));
    } catch (err) {
      setError(err.message || "Terjadi kesalahan jaringan.");
    } finally {
      setGenerating(false);
    }
  }

  function toggleChecked(id) {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleAddToBank() {
    const selected = generatedQuestions.filter((q) => checkedIds[q.id]);
    if (selected.length === 0) return;
    setSaving(true);
    setError("");
    try {
      await addQuestions(grade, subjectId, selected);
      setSavedCount(selected.length);
      setGeneratedQuestions(null);
      setImageData(null);
      setPreviewUrl(null);
    } catch (err) {
      setError(err.message || "Gagal menyimpan soal ke bank soal.");
    } finally {
      setSaving(false);
    }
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

  const selectedCount = generatedQuestions?.filter((q) => checkedIds[q.id]).length || 0;

  return (
    <main className="flex min-h-dvh flex-col gap-5 px-5 py-8">
      <header className="flex flex-col gap-2">
        <BackButton href={`/admin/${grade}/${subjectId}`} />
        <div>
          <h1 className="text-xl font-bold text-brand-800">Buat Soal dengan AI</h1>
          <p className="text-xs text-brand-500">
            {subject.name} · {gradeLabel(grade)}
          </p>
        </div>
      </header>

      {savedCount !== null && (
        <div className="card border-l-4 border-l-brand-500 text-sm text-brand-700">
          {savedCount} soal berhasil ditambahkan ke bank soal. Buka daftar soal untuk meninjau atau mengedit.
        </div>
      )}

      <div className="card flex flex-col gap-3">
        <label className="mb-1 block text-sm font-medium text-brand-800">
          Ambil foto atau unggah gambar materi
        </label>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="text-sm"
        />

        {previewUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt="Pratinjau materi" className="max-h-64 w-full rounded-xl object-contain" />
        )}

        <button className="btn-primary" onClick={handleGenerate} disabled={!imageData || generating}>
          {generating ? "Membuat soal..." : "Buat Soal dengan AI"}
        </button>

        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      {generatedQuestions && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-bold text-brand-700">
            Hasil AI ({selectedCount}/{generatedQuestions.length} dipilih)
          </h2>
          <p className="text-xs text-brand-400">
            Hapus centang soal yang tidak ingin ditambahkan, lalu simpan.
          </p>
          {generatedQuestions.map((q) => (
            <AIQuestionPreviewItem
              key={q.id}
              question={q}
              checked={Boolean(checkedIds[q.id])}
              onToggle={() => toggleChecked(q.id)}
            />
          ))}
          <button className="btn-primary" onClick={handleAddToBank} disabled={saving || selectedCount === 0}>
            {saving ? "Menyimpan..." : `Tambahkan ${selectedCount} Soal ke Bank Soal`}
          </button>
        </section>
      )}
    </main>
  );
}
