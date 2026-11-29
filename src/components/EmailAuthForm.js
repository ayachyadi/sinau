"use client";

import { useState } from "react";
import { GRADE_OPTIONS } from "@/lib/constants";
import { saveUserProfile } from "@/lib/userProfile";

export default function EmailAuthForm({ signInWithEmail, registerWithEmail, refreshProfile }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [childName, setChildName] = useState("");
  const [grade, setGrade] = useState(GRADE_OPTIONS[0].value);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function friendlyError(err) {
    const code = err?.code || "";
    if (code.includes("email-already-in-use")) return "Email ini sudah terdaftar. Coba menu Masuk.";
    if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found"))
      return "Email atau kata sandi salah.";
    if (code.includes("weak-password")) return "Kata sandi minimal 6 karakter.";
    if (code.includes("invalid-email")) return "Format email tidak valid.";
    return err?.message || "Terjadi kesalahan. Coba lagi.";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (mode === "register" && !childName.trim()) {
      setError("Nama anak wajib diisi.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "register") {
        const user = await registerWithEmail(email.trim(), password);
        await saveUserProfile(user.uid, {
          email: user.email,
          childName: childName.trim(),
          grade,
        });
        await refreshProfile();
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full">
      <div className="mb-4 flex rounded-xl bg-brand-50 p-1 text-sm font-semibold">
        <button
          type="button"
          className={`flex-1 rounded-lg py-2 transition ${mode === "login" ? "bg-white text-brand-700 shadow-sm" : "text-neutral-400"}`}
          onClick={() => setMode("login")}
        >
          Masuk
        </button>
        <button
          type="button"
          className={`flex-1 rounded-lg py-2 transition ${mode === "register" ? "bg-white text-brand-700 shadow-sm" : "text-neutral-400"}`}
          onClick={() => setMode("register")}
        >
          Daftar
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 text-left">
        <div>
          <label className="mb-1 block text-sm font-medium text-neutral-800">Email</label>
          <input
            type="email"
            className="input-field"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-neutral-800">Kata sandi</label>
          <input
            type="password"
            className="input-field"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimal 6 karakter"
            minLength={6}
            required
          />
        </div>

        {mode === "register" && (
          <>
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
          </>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button type="submit" className="btn-primary mt-1" disabled={busy}>
          {busy ? "Memproses..." : mode === "register" ? "Daftar & Mulai" : "Masuk"}
        </button>
      </form>
    </div>
  );
}
