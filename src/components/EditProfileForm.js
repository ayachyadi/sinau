"use client";

import { useState } from "react";
import { GRADE_OPTIONS } from "@/lib/constants";
import { saveUserProfile } from "@/lib/userProfile";
import { uploadToCloudinary } from "@/lib/cloudinary";
import Avatar from "@/components/Avatar";

export default function EditProfileForm({ user, profile, onSaved, onCancel }) {
  const [childName, setChildName] = useState(profile.childName || "");
  const [grade, setGrade] = useState(profile.grade || GRADE_OPTIONS[0].value);
  const [photoFile, setPhotoFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(profile.childPhotoURL || null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!childName.trim()) {
      setError("Nama anak wajib diisi.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      let childPhotoURL = profile.childPhotoURL || null;
      if (photoFile) {
        childPhotoURL = await uploadToCloudinary(photoFile);
      }
      await saveUserProfile(user.uid, {
        email: user.email,
        childName: childName.trim(),
        grade,
        childPhotoURL,
      });
      await onSaved();
    } catch (err) {
      setError(err.message || "Gagal menyimpan perubahan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card flex flex-col gap-4">
      <div className="flex flex-col items-center gap-2">
        <Avatar url={previewUrl} name={childName} size={80} />
        <label className="cursor-pointer text-xs font-semibold text-neutral-500 underline">
          Ganti foto
          <input type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
        </label>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-800">Nama anak</label>
        <input className="input-field" value={childName} onChange={(e) => setChildName(e.target.value)} />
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
