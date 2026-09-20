"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import LoadingScreen from "@/components/LoadingScreen";
import GoogleSignInButton from "@/components/GoogleSignInButton";
import EmailAuthForm from "@/components/EmailAuthForm";
import OnboardingForm from "@/components/OnboardingForm";

export default function HomeClient() {
  const router = useRouter();
  const {
    user,
    loading,
    isProfileComplete,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    refreshProfile,
  } = useAuth();

  useEffect(() => {
    if (!loading && user && isProfileComplete) {
      router.replace("/dashboard");
    }
  }, [loading, user, isProfileComplete, router]);

  if (loading) return <LoadingScreen />;

  // Covers Google sign-ins (which don't collect nama anak/kelas up front) and
  // any account that already exists in Firebase Auth without a saved profile
  // yet — e.g. an account created directly from the Firebase Console.
  if (user && !isProfileComplete) {
    return (
      <main className="flex min-h-dvh flex-col justify-center gap-6 px-6 py-10">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-brand-800">Lengkapi Profil</h1>
          <p className="mt-1 text-sm text-brand-500">Satu langkah lagi sebelum mulai belajar.</p>
        </div>
        <OnboardingForm
          user={user}
          onComplete={async () => {
            await refreshProfile();
            router.replace("/dashboard");
          }}
        />
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 py-10 text-center">
      <div>
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-brand-500 text-3xl font-extrabold text-white shadow-lg">
          S
        </div>
        <h1 className="text-3xl font-extrabold text-brand-800">Sinau</h1>
        <p className="mt-2 text-sm text-brand-500">
          Latihan soal harian yang seru untuk anak — Pilihan Ganda, Benar/Salah, dan Isian.
        </p>
      </div>

      <EmailAuthForm
        signInWithEmail={signInWithEmail}
        registerWithEmail={registerWithEmail}
        refreshProfile={refreshProfile}
      />

      <div className="flex w-full items-center gap-3 text-xs text-brand-300">
        <span className="h-px flex-1 bg-brand-100" />
        atau
        <span className="h-px flex-1 bg-brand-100" />
      </div>

      <GoogleSignInButton onClick={signInWithGoogle} />
    </main>
  );
}
