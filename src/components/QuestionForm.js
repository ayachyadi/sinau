"use client";

import { useState } from "react";
import { QUESTION_TYPES, QUESTION_TYPE_LABELS } from "@/lib/constants";
import { newQuestionId } from "@/lib/questionBank";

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

export default function QuestionForm({ initialQuestion, onSave, onCancel }) {
  const isEdit = Boolean(initialQuestion);
  const [type, setType] = useState(initialQuestion?.type || QUESTION_TYPES.PG);
  const [questionText, setQuestionText] = useState(initialQuestion?.question || "");
  const [options, setOptions] = useState(initialQuestion?.options?.length ? initialQuestion.options : defaultOptionsFor(initialQuestion?.type || QUESTION_TYPES.PG));
  const [correctAnswer, setCorrectAnswer] = useState(initialQuestion?.correct_answer || "");
  const [correctAnswerText, setCorrectAnswerText] = useState(initialQuestion?.correct_answer_text || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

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

    setSaving(true);
    try {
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
        <label className="mb-1 block text-sm font-medium text-brand-800">Tipe soal</label>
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
        {isEdit && <p className="mt-1 text-xs text-brand-400">Tipe soal tidak bisa diubah setelah dibuat.</p>}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-brand-800">Teks soal</label>
        <textarea
          className="input-field"
          rows={3}
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
          placeholder="Tulis pertanyaan di sini"
        />
      </div>

      {(type === QUESTION_TYPES.PG || type === QUESTION_TYPES.BS) && (
        <div className="flex flex-col gap-2">
          <label className="block text-sm font-medium text-brand-800">Pilihan jawaban</label>
          {options.map((opt) => (
            <div key={opt.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCorrectAnswer(opt.id)}
                title="Tandai sebagai jawaban benar"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                  correctAnswer === opt.id
                    ? "border-brand-500 bg-brand-500 text-white"
                    : "border-brand-200 text-brand-400"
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
            <button type="button" onClick={addOption} className="text-xs font-semibold text-brand-500 underline">
              + Tambah pilihan
            </button>
          )}
          <p className="text-xs text-brand-400">Tap lingkaran huruf untuk menandai jawaban benar.</p>
        </div>
      )}

      {type === QUESTION_TYPES.ISIAN && (
        <div>
          <label className="mb-1 block text-sm font-medium text-brand-800">Jawaban benar</label>
          <input
            className="input-field"
            value={correctAnswerText}
            onChange={(e) => setCorrectAnswerText(e.target.value)}
            placeholder="Jawaban yang dianggap benar"
          />
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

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
