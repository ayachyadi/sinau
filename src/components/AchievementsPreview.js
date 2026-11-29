import Link from "next/link";

const pct = (n) => Math.round(n * 100);

// Ringkasan pencapaian di Beranda: yang paling dekat untuk diraih, dan yang terbaru.
export default function AchievementsPreview({ gamification }) {
  const { nextAchievement, recentAchievements, unlockedCount, totalCount } = gamification;

  return (
    <section className="flex flex-col gap-2" aria-label="Pencapaian">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-brand-700">
          Pencapaian <span className="font-normal text-neutral-400">{unlockedCount}/{totalCount}</span>
        </h2>
        <Link href="/profile#pencapaian" className="text-xs font-semibold text-brand-600">
          Lihat semua
        </Link>
      </div>

      {nextAchievement ? (
        <div className="card flex items-center gap-3" data-testid="next-achievement">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-2xl grayscale" aria-hidden="true">
            {nextAchievement.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">Berikutnya</p>
            <p className="truncate text-sm font-bold text-neutral-800">{nextAchievement.title}</p>
            <p className="truncate text-[11px] text-neutral-500">{nextAchievement.description}</p>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100" role="progressbar" aria-valuenow={pct(nextAchievement.ratio)} aria-valuemin={0} aria-valuemax={100} aria-label={`Progres ${nextAchievement.title}`}>
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct(nextAchievement.ratio)}%` }} />
              </div>
              <span className="text-[11px] font-semibold text-neutral-600">
                {nextAchievement.progress}/{nextAchievement.target}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <p className="card text-sm text-neutral-600">Semua pencapaian sudah diraih. Luar biasa! 🏆</p>
      )}

      {recentAchievements.length > 0 && (
        <div className="flex flex-wrap gap-2" data-testid="recent-achievements">
          {recentAchievements.map((a) => (
            <span key={a.id} className="flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              <span aria-hidden="true">{a.emoji}</span>
              {a.title}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
