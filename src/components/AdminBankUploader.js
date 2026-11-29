"use client";

import { useState } from "react";
import { GRADE_OPTIONS, QUESTION_TYPES } from "@/lib/constants";
import { upsertSubjectWithQuestions } from "@/lib/questionBank";

function validateSubject(subject) {
  if (!subject.id || !subject.name || !Array.isArray(subject.questions)) {
    return "Setiap subject wajib punya id, name, dan questions (array).";
  }
  for (const q of subject.questions) {
    if (!q.id || !q.type || !q.question || q.correct_answer === undefined) {
      return `Soal ${q.id || "(tanpa id)"} tidak lengkap.`;
    }
    if (!Object.values(QUESTION_TYPES).includes(q.type)) {
      return `Tipe soal "${q.type}" pada ${q.id} tidak dikenali (harus PG, BS, atau ISIAN).`;
    }
    if ((q.type === "PG" || q.type === "BS") && (!Array.isArray(q.options) || q.options.length === 0)) {
      return `Soal ${q.id} bertipe ${q.type} wajib punya options.`;
    }
  }
  return null;
}

export default function AdminBankUploader({ onDone }) {
  const [grade, setGrade] = useState(GRADE_OPTIONS[0].value);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatus("Membaca file...");

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);

      // Template accepts either a single subject object or a full bank { subjects: [...] }.
      const subjects = Array.isArray(parsed.subjects)
        ? parsed.subjects
        : parsed.id
        ? [parsed]
        : null;

      if (!subjects) {
        setStatus("Format tidak dikenali. Gunakan template yang disediakan.");
        setBusy(false);
        return;
      }

      for (const subject of subjects) {
        const error = validateSubject(subject);
        if (error) {
          setStatus(`Gagal: ${error}`);
          setBusy(false);
          return;
        }
      }

      for (const subject of subjects) {
        setStatus(`Menyimpan ${subject.name}...`);
        await upsertSubjectWithQuestions(grade, subject);
      }

      setStatus(`Berhasil menyimpan ${subjects.length} mata pelajaran untuk Kelas ${grade}.`);
      onDone?.();
    } catch (err) {
      setStatus(`Gagal memproses file: ${err.message}`);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div className="card flex flex-col gap-3">
      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">Kelas tujuan</label>
        <select className="input-field" value={grade} onChange={(e) => setGrade(e.target.value)}>
          {GRADE_OPTIONS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">Unggah file JSON bank soal</label>
        <input type="file" accept="application/json" onChange={handleFile} disabled={busy} className="text-sm" />
        <p className="mt-1 text-xs text-neutral-500">
          Mengunggah ulang untuk mata pelajaran yang sama akan mengganti seluruh soal lamanya dengan isi
          file ini (bukan menambahkan).
        </p>
      </div>

      {status && <p className="text-sm text-neutral-700">{status}</p>}

      <a
        href="/templates/question-bank-template.json"
        download
        className="text-xs font-semibold text-neutral-400 underline"
      >
        Unduh template JSON
      </a>
    </div>
  );
}
