"use client";

import { fetchAttempts } from "@/lib/userProfile";
import { getQueuedAttempts } from "@/lib/attemptQueue";
import { mergeAttempts } from "@/lib/wrongQuestions";

// Riwayat attempt dari Firestore DITAMBAH attempt yang masih antre di perangkat
// (belum tersinkron). Dipakai "Ulang Soal Salah" supaya sesi yang baru saja selesai
// langsung terhitung walau belum sempat terkirim ke Firestore.
export async function loadAttemptsWithQueue(uid) {
  const [fetched, queued] = await Promise.all([fetchAttempts(uid), getQueuedAttempts(uid)]);
  return mergeAttempts(fetched, queued);
}
