// Target harian = jumlah SOAL yang dijawab dalam sehari (semua mode). Satu sesi latihan
// biasa berisi 15 soal, jadi target bawaan (15) pas satu sesi.
//
// Target bisa diganti anak. Supaya XP yang sudah didapat tidak berubah-ubah mengikuti
// target terbaru, yang disimpan adalah RIWAYAT target: [{ from: "YYYY-MM-DD", target }],
// dan setiap hari dinilai dengan target yang berlaku pada hari itu (goalForDay).

export const GOAL_OPTIONS = [
  { target: 10, label: "Santai" },
  { target: 15, label: "Standar" },
  { target: 30, label: "Rajin" },
];

export const DEFAULT_GOAL = 15;

const VALID_TARGETS = GOAL_OPTIONS.map((o) => o.target);
const KEY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_HISTORY = 60;

// Membuang entri rusak dan mengurutkan menurut tanggal berlaku.
export function normalizeGoalHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter((e) => e && KEY.test(String(e.from)) && VALID_TARGETS.includes(Number(e.target)))
    .map((e) => ({ from: String(e.from), target: Number(e.target) }))
    .sort((a, b) => a.from.localeCompare(b.from));
}

// Target yang berlaku pada hari `key` (entri terakhir dengan from <= key).
export function goalForDay(history, key) {
  let target = DEFAULT_GOAL;
  for (const e of normalizeGoalHistory(history)) {
    if (e.from <= key) target = e.target;
    else break;
  }
  return target;
}

// Riwayat baru setelah anak memilih `target`. Berlaku mulai hari ini kalau target hari ini
// belum tercapai; kalau sudah tercapai, mulai besok (supaya XP yang sudah didapat hari ini
// tidak berubah). Entri dengan tanggal berlaku sama diganti.
export function applyGoalChange(history, target, todayKey, tomorrowKey, reachedToday) {
  if (!VALID_TARGETS.includes(Number(target))) throw new Error("Target tidak valid.");
  const from = reachedToday ? tomorrowKey : todayKey;
  const kept = normalizeGoalHistory(history).filter((e) => e.from !== from);
  return [...kept, { from, target: Number(target) }].sort((a, b) => a.from.localeCompare(b.from)).slice(-MAX_HISTORY);
}
