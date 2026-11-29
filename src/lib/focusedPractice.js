// Latihan Topik: sesi latihan yang hanya berisi soal dari SATU topik, dengan
// campuran tingkat kesulitan yang menyesuaikan diagnosis (errorAnalysis.js).
// Dibuka lewat /practice/<mapel>?topic=<nama topik>&focus=<dasar|lanjutan|campuran>;
// rekomendasi latihan (recommendations.js) yang menyusun tautannya.
//
// Fokus:
//   dasar     — konsep dasar belum kuat (salah di soal mudah): 60% mudah, 40% sedang.
//   lanjutan  — soal mudah sudah aman, salah di tingkat lanjut: 20% mudah, 40% sedang, 40% sulit.
//   campuran  — pola belum jelas / penyegaran: sepertiga masing-masing.
//
// Soal yang sebelumnya dijawab salah (dan belum dibenarkan) diutamakan di dalam
// tiap tingkat kesulitan. Urutan tampil: mudah -> sedang -> sulit (pemanasan dulu).

import { topicKey } from "@/lib/topicMastery";
import { DIFFICULTIES, normalizeDifficulty } from "@/lib/errorAnalysis";

export const FOCUS_MODES = ["dasar", "lanjutan", "campuran"];

// Soal per sesi latihan topik (lebih pendek dari sesi biasa yang 15 soal).
export const FOCUS_SESSION_SIZE = 10;

export const FOCUS_LABELS = {
  dasar: "mulai dari soal dasar",
  lanjutan: "lebih banyak soal sedang dan sulit",
  campuran: "campuran semua tingkat kesulitan",
};

export const FOCUS_MIX = {
  dasar: { mudah: 0.6, sedang: 0.4, sulit: 0 },
  lanjutan: { mudah: 0.2, sedang: 0.4, sulit: 0.4 },
  campuran: { mudah: 1 / 3, sedang: 1 / 3, sulit: 1 / 3 },
};

// Urutan tingkat yang dipakai untuk membagi sisa kuota dan mengisi kekurangan
// (yang paling sesuai dengan fokus dulu).
const PREFERENCE = {
  dasar: ["mudah", "sedang", "sulit"],
  lanjutan: ["sulit", "sedang", "mudah"],
  campuran: ["sedang", "mudah", "sulit"],
};

export function normalizeFocus(value) {
  return FOCUS_MODES.includes(value) ? value : "campuran";
}

// Soal Aktif pada topik tersebut (nama topik dicocokkan tanpa membedakan huruf besar/kecil dan spasi).
export function topicQuestions(questions, topic) {
  const key = topicKey(topic);
  if (!key) return [];
  return (questions || []).filter((q) => (!q.status || q.status === "published") && topicKey(q.topic) === key);
}

function shuffled(list, rng) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Membagi `n` soal ke tiga tingkat menurut `mix` (metode sisa terbesar, jadi jumlahnya selalu pas n).
function quotas(n, mix, preference) {
  const raw = Object.fromEntries(DIFFICULTIES.map((d) => [d, mix[d] * n]));
  const out = Object.fromEntries(DIFFICULTIES.map((d) => [d, Math.floor(raw[d] + 1e-9)]));
  let left = n - DIFFICULTIES.reduce((sum, d) => sum + out[d], 0);
  const byRemainder = [...DIFFICULTIES].sort((a, b) => raw[b] - out[b] - (raw[a] - out[a]) || preference.indexOf(a) - preference.indexOf(b));
  for (const d of byRemainder) {
    if (left <= 0) break;
    if (mix[d] > 0) {
      out[d]++;
      left--;
    }
  }
  return out;
}

// pool: soal dari topikTersebut (lihat topicQuestions). wrongIds: id soal yang masih "salah".
export function buildFocusedSet(pool, { focus = "campuran", size = FOCUS_SESSION_SIZE, wrongIds = new Set(), rng = Math.random } = {}) {
  const mode = normalizeFocus(focus);
  const n = Math.min(size, pool.length);
  if (n <= 0) return [];

  const buckets = Object.fromEntries(DIFFICULTIES.map((d) => [d, []]));
  for (const q of pool) buckets[normalizeDifficulty(q.difficulty) || "sedang"].push(q);

  // Di dalam tiap tingkat: yang masih salah dulu, sisanya menyusul; masing-masing diacak.
  const ordered = Object.fromEntries(
    DIFFICULTIES.map((d) => [d, [...shuffled(buckets[d].filter((q) => wrongIds.has(q.id)), rng), ...shuffled(buckets[d].filter((q) => !wrongIds.has(q.id)), rng)]])
  );

  const preference = PREFERENCE[mode];
  const want = quotas(n, FOCUS_MIX[mode], preference);
  const chosen = Object.fromEntries(DIFFICULTIES.map((d) => [d, ordered[d].slice(0, want[d])]));

  // Kekurangan (tingkat itu kehabisan soal) ditutup dari tingkat yang paling sesuai dengan fokus.
  let missing = n - DIFFICULTIES.reduce((sum, d) => sum + chosen[d].length, 0);
  for (const d of preference) {
    if (missing <= 0) break;
    const extra = ordered[d].slice(chosen[d].length, chosen[d].length + missing);
    chosen[d] = [...chosen[d], ...extra];
    missing -= extra.length;
  }

  // Tampil dari mudah ke sulit; urutan di dalam tiap tingkat diacak.
  return DIFFICULTIES.flatMap((d) => shuffled(chosen[d], rng));
}
