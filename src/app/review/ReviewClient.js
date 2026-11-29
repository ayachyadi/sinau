"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { loadAttemptsWithQueue } from "@/lib/loadAttempts";
import { computeWrongQuestions } from "@/lib/wrongQuestions";
import { QUIZ_MODE_CONFIG } from "@/lib/quizModes";
import LoadingScreen from "@/components/LoadingScreen";
import TopNavbar from "@/components/TopNavbar";
import BottomNav from "@/components/BottomNav";

// "Ulang Soal Salah": which subjects still have questions to repeat, with a
// button to start a review session for each (/review/[subjectId]).
export default function ReviewClient() {
  const router = useRouter();
  const { user, profile, canManageBank, loading, isProfileComplete, logOut } = useAuth();
  const [wrong, setWrong] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && (!user || !isProfileComplete)) router.replace("/");
  }, [loading, user, isProfileComplete, router]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        setWrong(computeWrongQuestions(await loadAttemptsWithQueue(user.uid)));
      } catch {
        setError("Tidak bisa memuat riwayat. Periksa koneksi internet lalu coba lagi.");
        setWrong({ subjects: [], total: 0 });
      }
    })();
  }, [user]);

  if (loading || !user || !isProfileComplete) return <LoadingScreen />;

  const config = QUIZ_MODE_CONFIG.review;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopNavbar canManageBank={canManageBank} onLogout={logOut} />

      <main className="flex flex-1 flex-col gap-4 px-5 py-6 pb-24">
        <div>
          <h1 className="text-xl font-bold text-brand-800">Ulang Soal Salah</h1>
          <p className="mt-1 text-xs text-neutral-500">{config.description}</p>
        </div>

        {wrong === null ? (
          <LoadingScreen label="Memuat data..." />
        ) : error ? (
          <p className="card text-sm text-red-600">{error}</p>
        ) : wrong.total === 0 ? (
          <p className="card text-sm text-neutral-500">
            Tidak ada soal salah yang perlu diulang. Kerja bagus! Soal yang salah saat latihan atau asesmen akan muncul di sini.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-neutral-600">{wrong.total} soal perlu diulang.</p>
            {wrong.subjects.map((s) => (
              <div key={s.subjectId} className="card flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-neutral-800">{s.subjectName}</p>
                    <p className="text-xs text-neutral-500">{s.questions.length} soal perlu diulang</p>
                  </div>
                  <Link href={`${config.route}/${s.subjectId}`} className="shrink-0 rounded-full bg-brand-500 px-4 py-1.5 text-xs font-semibold text-white">
                    {config.cardCta}
                  </Link>
                </div>
                {s.topics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {s.topics.map((t) => (
                      <span key={t.label} className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                        {t.label} · {t.count}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      <BottomNav active="belajar" profile={profile} />
    </div>
  );
}
