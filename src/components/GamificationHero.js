import { GOAL_OPTIONS } from "@/lib/dailyGoal";

const pct = (n) => Math.round(n * 100);

function Bar({ ratio, label, tone = "bg-brand-500" }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-neutral-100" role="progressbar" aria-valuenow={pct(ratio)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${pct(Math.min(1, Math.max(0, ratio)))}%` }} />
    </div>
  );
}

function DayDot({ day }) {
  const style = day.goalReached ? "bg-green-500 text-white" : day.active ? "bg-brand-100 text-brand-700" : "bg-neutral-100 text-neutral-300";
  return (
    <div className="flex flex-col items-center gap-1" data-testid={`day-${day.key}`}>
      <div className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${style} ${day.isToday ? "ring-2 ring-brand-500 ring-offset-1" : ""}`} aria-label={`${day.label}: ${day.goalReached ? "target tercapai" : day.active ? "belajar" : "belum belajar"}`}>
        {day.goalReached ? "✓" : day.active ? "•" : ""}
      </div>
      <span className={`text-[10px] ${day.isToday ? "font-bold text-brand-700" : "text-neutral-400"}`}>{day.label}</span>
    </div>
  );
}

// Progres belajar anak: level & XP, streak, target harian, dan aktivitas pekan ini.
// Sengaja tidak menampilkan angka analitik (rata-rata nilai, persentase salah, grafik tren).
//   gamification: hasil computeGamification
//   goalHistory/todayKey: untuk menampilkan target yang dijadwalkan mulai besok
//   onGoalChange(target): dipanggil saat anak memilih target lain
export default function GamificationHero({ gamification, goalHistory = [], todayKey, onGoalChange, goalSaving = false, goalError = "" }) {
  const { xp, streak, dailyGoal } = gamification;
  const pending = (goalHistory || []).find((e) => todayKey && e.from > todayKey);

  let streakText;
  if (streak.current === 0) streakText = "Belajar hari ini untuk memulai streak!";
  else if (streak.atRisk) streakText = `Belajar hari ini untuk menjaga streak ${streak.current} hari.`;
  else streakText = streak.current >= 3 ? "Hebat, pertahankan!" : "Bagus! Lanjut besok.";

  return (
    <section className="flex flex-col gap-3" aria-label="Progres belajar">
      <div className="card flex items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full bg-brand-500 text-white" aria-label={`Level ${xp.level}`}>
          <span className="text-[10px] font-semibold uppercase">Level</span>
          <span className="text-2xl font-extrabold leading-none">{xp.level}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-brand-800">{xp.title}</p>
          <div className="mt-1">
            <Bar ratio={xp.ratio} label="Progres menuju level berikutnya" />
          </div>
          <p className="mt-1 text-[11px] text-neutral-500">
            {xp.xpIntoLevel} / {xp.xpNeeded} XP ke Level {xp.level + 1} · total {xp.total} XP
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="card flex flex-col gap-1" data-testid="streak-card">
          <p className="text-3xl font-extrabold text-neutral-800">
            <span aria-hidden="true">🔥</span> {streak.current}
          </p>
          <p className="text-xs font-semibold text-neutral-600">hari berturut-turut</p>
          <p className="text-[11px] text-neutral-500">{streakText}</p>
          {streak.longest > streak.current && <p className="text-[11px] text-neutral-400">Terpanjang: {streak.longest} hari</p>}
        </div>

        <div className="card flex flex-col gap-1" data-testid="goal-card">
          <p className="text-3xl font-extrabold text-neutral-800">
            <span aria-hidden="true">🎯</span> {dailyGoal.questions}
            <span className="text-base font-bold text-neutral-400">/{dailyGoal.target}</span>
          </p>
          <p className="text-xs font-semibold text-neutral-600">soal hari ini</p>
          <Bar ratio={dailyGoal.ratio} label="Target harian" tone={dailyGoal.reached ? "bg-green-500" : "bg-brand-500"} />
          <p className="text-[11px] text-neutral-500">{dailyGoal.reached ? "Target tercapai! 🎉" : `Kurang ${dailyGoal.remaining} soal lagi.`}</p>
        </div>
      </div>

      <div className="card flex flex-col gap-3">
        <div className="flex justify-between" aria-label="Aktivitas 7 hari terakhir">
          {dailyGoal.week.map((d) => (
            <DayDot key={d.key} day={d} />
          ))}
        </div>
        {onGoalChange && (
          <div className="flex flex-col gap-1.5 border-t border-brand-100 pt-3">
            <p className="text-xs font-semibold text-neutral-600">Target harian</p>
            <div className="flex gap-2" role="radiogroup" aria-label="Target harian">
              {GOAL_OPTIONS.map((o) => {
                const active = o.target === dailyGoal.target;
                return (
                  <button
                    key={o.target}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={goalSaving}
                    onClick={() => !active && onGoalChange(o.target)}
                    className={`flex-1 rounded-xl border px-2 py-1.5 text-center text-xs font-semibold transition disabled:opacity-50 ${active ? "border-brand-500 bg-brand-500 text-white" : "border-brand-100 bg-white text-neutral-600"}`}
                  >
                    {o.label}
                    <span className="block text-[10px] font-normal opacity-80">{o.target} soal</span>
                  </button>
                );
              })}
            </div>
            {pending && <p className="text-[11px] text-neutral-500">Target hari ini sudah tercapai, jadi {pending.target} soal berlaku mulai besok.</p>}
            {goalError && <p className="text-[11px] text-red-600">{goalError}</p>}
          </div>
        )}
      </div>
    </section>
  );
}
