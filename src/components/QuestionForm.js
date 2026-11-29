"use client";

import { auditContentChanged } from "@/lib/questionAudit.mjs";
import { useState } from "react";
import {
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  DIFFICULTY_LEVELS,
  DEFAULT_DIFFICULTY,
  QUESTION_STATUSES,
  DEFAULT_QUESTION_STATUS,
  QUESTION_SOURCE_LABELS,
  QUESTION_QA_CHECKLIST,
  DEFAULT_QUESTION_QA,
} from "@/lib/constants";
import { newQuestionId } from "@/lib/questionBank";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { serverTimestamp } from "firebase/firestore";
import { useAuth } from "@/hooks/useAuth";

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];

function defaultOptionsFor(type) {
  if (type === QUESTION_TYPES.BS) {
    return [
      { id: "A", text: "Benar" },
      { id: "B", text: "Salah" },
    ];
  }
  if (type === QUESTION_TYPES.PG) {
    return [
      { id: "A", text: "" },
      { id: "B", text: "" },
    ];
  }
  return [];
}

// `topicSuggestions`: topics already used in this subject, offered while typing so
// the same topic is spelled the same way everywhere (mastery is grouped by topic).
export default function QuestionForm({ initialQuestion, onSave, onCancel, topicSuggestions = [] }) {
  const isEdit = Boolean(initialQuestion);
  const [type, setType] = useState(initialQuestion?.type || QUESTION_TYPES.PG);
  const [questionText, setQuestionText] = useState(initialQuestion?.question || "");
  const [options, setOptions] = useState(initialQuestion?.options?.length ? initialQuestion.options : defaultOptionsFor(initialQuestion?.type || QUESTION_TYPES.PG));
  const [correctAnswer, setCorrectAnswer] = useState(initialQuestion?.correct_answer || "");
  const [correctAnswerText, setCorrectAnswerText] = useState(initialQuestion?.correct_answer_text || "");
  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState(initialQuestion?.imageUrl || null);
  const [imageRemoved, setImageRemoved] = useState(false);
  const [topic, setTopic] = useState(initialQuestion?.topic || "");
  const [difficulty, setDifficulty] = useState(initialQuestion?.difficulty || DEFAULT_DIFFICULTY);
  const [status, setStatus] = useState(initialQuestion?.status || DEFAULT_QUESTION_STATUS);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const { user } = useAuth();
  const [qaChecks, setQaChecks] = useState(initialQuestion?.qa?.checks || {});
  const [qaNotes, setQaNotes] = useState(initialQuestion?.qa?.notes || "");

  function handleTypeChange(nextType) {
    setType(nextType);
    setOptions(defaultOptionsFor(nextType));
    setCorrectAnswer("");
  }

  function updateOptionText(id, text) {
    setOptions((prev) => prev.map((o) => (o.id === id ? { ...o, text } : o)));
  }

  function addOption() {
    const nextLetter = OPTION_LETTERS.find((l) => !options.some((o) => o.id === l));
    if (!nextLetter) return;
    setOptions((prev) => [...prev, { id: nextLetter, text: "" }]);
  }

  function removeOption(id) {
    setOptions((prev) => prev.filter((o) => o.id !== id));
    if (correctAnswer === id) setCorrectAnswer("");
  }

  const qaPassed = QUESTION_QA_CHECKLIST.every((item) => qaChecks[item.id] === true);

  function toggleQaCheck(id) {
    setQaChecks((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleImageChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
    setImageRemoved(false);
  }

  function handleRemoveImage() {
    setImageFile(null);
    setImagePreviewUrl(null);
    setImageRemoved(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!questionText.trim()) {
      setError("Teks soal wajib diisi.");
      return;
    }

    let payload;
    if (type === QUESTION_TYPES.PG || type === QUESTION_TYPES.BS) {
      if (options.some((o) => !o.text.trim())) {
        setError("Semua pilihan jawaban wajib diisi.");
        return;
      }
      if (!correctAnswer) {
        setError("Pilih jawaban yang benar.");
        return;
      }
      const correctOption = options.find((o) => o.id === correctAnswer);
      payload = {
        id: initialQuestion?.id || newQuestionId(),
        type,
        question: questionText.trim(),
        options,
        correct_answer: correctAnswer,
        correct_answer_text: correctOption?.text || "",
      };
    } else {
      if (!correctAnswerText.trim()) {
        setError("Jawaban benar wajib diisi.");
        return;
      }
      payload = {
        id: initialQuestion?.id || newQuestionId(),
        type,
        question: questionText.trim(),
        options: [],
        correct_answer: correctAnswerText.trim(),
        correct_answer_text: correctAnswerText.trim(),
      };
    }

    payload.topic = topic.trim();
    payload.difficulty = difficulty;
    payload.status = status;

    if ((status === "reviewed" || status === "published") && !qaPassed) {
      setError("Semua checklist QA harus dicentang sebelum soal ditandai Direview atau Aktif.");
      return;
    }

    payload.qa = {
      ...(initialQuestion?.qa || DEFAULT_QUESTION_QA),
      status: qaPassed ? "approved" : "needs_review",
      checks: qaChecks,
      notes: qaNotes.trim(),
      reviewedBy: qaPassed ? user?.uid || null : null,
      reviewedAt: qaPassed ? serverTimestamp() : null,
      reviewMethod: "manual",
    };

    setSaving(true);
    try {
      let imageUrl = initialQuestion?.imageUrl || null;
      if (imageFile) {
        imageUrl = await uploadToCloudinary(imageFile);
      } else if (imageRemoved) {
        imageUrl = null;
      }
      payload.imageUrl = imageUrl;

      // An audit result describes the question as it was audited; if the
      // question itself changed, the result no longer applies.
      if (initialQuestion?.audit && auditContentChanged(initialQuestion, payload)) {
        payload.audit = null;
      }

      await onSave(payload);
    } catch (err) {
      setError(err.message || "Gagal menyimpan soal.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card flex flex-col gap-3">
      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">Tipe soal</label>
        <select
          className="input-field"
          value={type}
          onChange={(e) => handleTypeChange(e.target.value)}
          disabled={isEdit}
        >
          {Object.values(QUESTION_TYPES).map((t) => (
            <option key={t} value={t}>
              {QUESTION_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        {isEdit && <p className="mt-1 text-xs text-neutral-400">Tipe soal tidak bisa diubah setelah dibuat.</p>}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">Teks soal</label>
        <textarea
          className="input-field"
          rows={3}
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
          placeholder="Tulis pertanyaan di sini"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">
          Gambar soal <span className="text-neutral-400">(opsional)</span>
        </label>
        {imagePreviewUrl && (
          <div className="mb-2 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imagePreviewUrl}
              alt="Pratinjau gambar soal"
              className="h-20 w-20 rounded-lg object-cover"
            />
            <button
              type="button"
              onClick={handleRemoveImage}
              className="text-xs font-semibold text-red-500 underline"
            >
              Hapus gambar
            </button>
          </div>
        )}
        <input type="file" accept="image/*" onChange={handleImageChange} className="text-sm" />
      </div>

      {(type === QUESTION_TYPES.PG || type === QUESTION_TYPES.BS) && (
        <div className="flex flex-col gap-2">
          <label className="block text-sm font-medium text-neutral-800">Pilihan jawaban</label>
          {options.map((opt) => (
            <div key={opt.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCorrectAnswer(opt.id)}
                title="Tandai sebagai jawaban benar"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                  correctAnswer === opt.id
                    ? "border-brand-500 bg-brand-500 text-white"
                    : "border-brand-200 text-neutral-400"
                }`}
              >
                {opt.id}
              </button>
              <input
                className="input-field flex-1"
                value={opt.text}
                onChange={(e) => updateOptionText(opt.id, e.target.value)}
                placeholder={`Teks pilihan ${opt.id}`}
                disabled={type === QUESTION_TYPES.BS}
              />
              {type === QUESTION_TYPES.PG && options.length > 2 && (
                <button
                  type="button"
                  onClick={() => removeOption(opt.id)}
                  className="text-xs font-semibold text-red-500"
                >
                  Hapus
                </button>
              )}
            </div>
          ))}
          {type === QUESTION_TYPES.PG && options.length < OPTION_LETTERS.length && (
            <button type="button" onClick={addOption} className="text-xs font-semibold text-neutral-500 underline">
              + Tambah pilihan
            </button>
          )}
          <p className="text-xs text-neutral-400">Tap lingkaran huruf untuk menandai jawaban benar.</p>
        </div>
      )}

      {type === QUESTION_TYPES.ISIAN && (
        <div>
          <label className="mb-1 block text-sm font-medium text-neutral-800">Jawaban benar</label>
          <input
            className="input-field"
            value={correctAnswerText}
            onChange={(e) => setCorrectAnswerText(e.target.value)}
            placeholder="Contoh: telepon, ponsel, hp"
          />
          <p className="mt-1 text-xs text-neutral-400">
            Bisa isi lebih dari satu jawaban yang diterima, pisahkan dengan koma (misal variasi kata atau
            singkatan). Penilaian juga otomatis toleran terhadap perbedaan spasi dan salah ketik ringan.
          </p>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-col gap-3 border-t border-brand-100 pt-3">
        <div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-neutral-800">Question Quality Checklist</h3>
              <p className="mt-1 text-xs text-neutral-400">Periksa soal sebelum ditandai Direview atau Aktif.</p>
            </div>
            <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${qaPassed ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
              {qaPassed ? "QA Lulus" : "Perlu Review"}
            </span>
          </div>

          {[
            ["clarity", "Kejelasan"],
            ["ambiguity", "Ambiguitas"],
            ["difficulty", "Kesulitan"],
            ["validity", "Validitas"],
          ].map(([group, label]) => (
            <div key={group} className="mt-3 rounded-xl bg-neutral-50 p-3">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-neutral-500">{label}</p>
              <div className="flex flex-col gap-2">
                {QUESTION_QA_CHECKLIST.filter((item) => item.group === group).map((item) => (
                  <label key={item.id} className="flex cursor-pointer items-start gap-2 text-xs text-neutral-700">
                    <input
                      type="checkbox"
                      checked={qaChecks[item.id] === true}
                      onChange={() => toggleQaCheck(item.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-brand-500"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}

          {initialQuestion?.qa?.reviewMethod === "ai" && initialQuestion.qa.aiSummary && (
            <p className="mt-3 rounded-xl bg-neutral-50 p-3 text-xs text-neutral-600">
              <span className="font-semibold">Terakhir dicek AI:</span> {initialQuestion.qa.aiSummary}
            </p>
          )}

          <div className="mt-3">
            <label className="mb-1 block text-xs font-semibold text-neutral-700">Catatan QA <span className="font-normal text-neutral-400">(opsional)</span></label>
            <textarea
              className="input-field"
              rows={2}
              value={qaNotes}
              onChange={(e) => setQaNotes(e.target.value)}
              placeholder="Catatan perbaikan atau alasan review..."
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-brand-100 pt-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-neutral-800">
            Topik/Sub-bab <span className="text-neutral-400">(dipakai untuk penguasaan per topik)</span>
          </label>
          <input
            className="input-field"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Contoh: Penjumlahan"
            list="topic-suggestions"
          />
          <datalist id="topic-suggestions">
            {topicSuggestions.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>

        <div className="flex gap-3">
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-neutral-800">Tingkat kesulitan</label>
            <select className="input-field" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              {DIFFICULTY_LEVELS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-neutral-800">Status</label>
            <select className="input-field" value={status} onChange={(e) => setStatus(e.target.value)}>
              {QUESTION_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isEdit && initialQuestion?.source && (
          <p className="text-xs text-neutral-400">
            Sumber: {QUESTION_SOURCE_LABELS[initialQuestion.source] || initialQuestion.source}
          </p>
        )}
      </div>

      <div className="flex gap-2">
        <button type="button" className="btn-secondary flex-1" onClick={onCancel} disabled={saving}>
          Batal
        </button>
        <button type="submit" className="btn-primary flex-1" disabled={saving}>
          {saving ? "Menyimpan..." : "Simpan"}
        </button>
      </div>
    </form>
  );
}
