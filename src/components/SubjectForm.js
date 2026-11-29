"use client";

import { useState } from "react";

export default function SubjectForm({ onCreate, onCancel }) {
  const [name, setName] = useState("");
  const [timeMinutes, setTimeMinutes] = useState(20);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Nama mata pelajaran wajib diisi.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onCreate({ name: name.trim(), time_minutes: Number(timeMinutes) || 20 });
    } catch (err) {
      setError(err.message || "Gagal membuat mata pelajaran.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card flex flex-col gap-3">
      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">Nama mata pelajaran</label>
        <input
          className="input-field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Contoh: Matematika"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">Durasi latihan (menit)</label>
        <input
          type="number"
          min={1}
          className="input-field"
          value={timeMinutes}
          onChange={(e) => setTimeMinutes(e.target.value)}
        />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-secondary flex-1" onClick={onCancel} disabled={saving}>
          Batal
        </button>
        <button type="submit" className="btn-primary flex-1" disabled={saving}>
          {saving ? "Menyimpan..." : "Buat"}
        </button>
      </div>
    </form>
  );
}
