"use client";

import { useState } from "react";
import { GRADE_OPTIONS } from "@/lib/constants";
import { saveUserProfile } from "@/lib/userProfile";
import { uploadToCloudinary } from "@/lib/cloudinary";

export default function OnboardingForm({ user, onComplete }) {
  const [childName, setChildName] = useState("");
  const [grade, setGrade] = useState(GRADE_OPTIONS[0].value);
  const [photoFile, setPhotoFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (!childName.trim()) {
      setError("Nama anak wajib diisi.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      let childPhotoURL = null;
      if (photoFile) {
        // Optional: foto profil anak, diunggah ke Cloudinary (preset unsigned).
        childPhotoURL = await uploadToCloudinary(photoFile);
      }
      await saveUserProfile(user.uid, {
        email: user.email,
        childName: childName.trim(),
        grade,
        childPhotoURL,
      });
      onComplete();
    } catch (err) {
      setError(err.message || "Gagal menyimpan data. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full flex-col gap-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">Nama anak</label>
        <input
          className="input-field"
          value={childName}
          onChange={(e) => setChildName(e.target.value)}
          placeholder="Contoh: Aisyah"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">Kelas</label>
        <select className="input-field" value={grade} onChange={(e) => setGrade(e.target.value)}>
          {GRADE_OPTIONS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">
          Foto profil anak <span className="text-neutral-400">(opsional)</span>
        </label>
        <input
          type="file"
          accept="image/*"
          className="w-full text-sm"
          onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button type="submit" className="btn-primary" disabled={saving}>
        {saving ? "Menyimpan..." : "Mulai Belajar"}
      </button>
    </form>
  );
}
