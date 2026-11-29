// Hitungan hari kalender menurut zona waktu perangkat. `offsetMin` = menit dari UTC
// (WIB = 420); bisa diberikan eksplisit agar hasilnya deterministik saat diuji.

export const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_LABELS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export function localOffsetMinutes(ms = Date.now()) {
  return -new Date(ms).getTimezoneOffset();
}

// "YYYY-MM-DD" pada zona waktu dengan offset tertentu.
export function dayKey(ms, offsetMin = localOffsetMinutes(ms)) {
  return new Date(ms + offsetMin * 60000).toISOString().slice(0, 10);
}

export function startOfDay(ms, offsetMin = localOffsetMinutes(ms)) {
  const shifted = ms + offsetMin * 60000;
  return Math.floor(shifted / DAY_MS) * DAY_MS - offsetMin * 60000;
}

// Nomor hari (bilangan bulat) dari kunci "YYYY-MM-DD"; hari berurutan selisih 1.
export function dayNumber(key) {
  return Math.round(Date.parse(`${key}T00:00:00Z`) / DAY_MS);
}

export function keyFromDayNumber(n) {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export function weekdayLabel(key) {
  return DAY_LABELS[new Date(`${key}T00:00:00Z`).getUTCDay()];
}
