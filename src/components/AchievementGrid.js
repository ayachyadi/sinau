import { CATEGORIES } from "@/lib/gamification";
import { formatDate } from "@/lib/date";

const pct = (n) => Math.round(n * 100);

// Semua pencapaian per kategori: yang terbuka berwarna dengan tanggalnya, yang terkunci
// abu-abu dengan progres.
export default function AchievementGrid({ gamification }) {
  const { achievements, unlockedCount, totalCount, xp } = gamification;

  return (
    <section id="pencapaian" className="flex scroll-mt-4 flex-col gap-3" aria-label="Pencapaian">
      <div>
        <h2 className="text-sm font-bold text-brand-700">
          Pencapaian <span className="font-normal text-neutral-400">{unlockedCount}/{totalCount}</span>
        </h2>
        <p className="text-xs text-neutral-500">
          Level {xp.level} · {xp.title} · {xp.total} XP
        </p>
      </div>

      {CATEGORIES.map((category) => {
        const items = achievements.filter((a) => a.category === category);
        if (items.length === 0) return null;
        return (
          <div key={category} className="flex flex-col gap-2">
            <h3 className="text-xs font-bold text-neutral-600">{category}</h3>
            <div className="grid grid-cols-2 gap-2">
              {items.map((a) => (
                <div key={a.id} data-testid={`achievement-${a.id}`} data-unlocked={a.unlocked} className={`card flex flex-col gap-1 p-3 ${a.unlocked ? "" : "opacity-70"}`}>
                  <div className="flex items-center gap-2">
                    <span className={`text-2xl ${a.unlocked ? "" : "grayscale"}`} aria-hidden="true">
                      {a.emoji}
                    </span>
                    <p className="text-xs font-bold leading-tight text-neutral-800">{a.title}</p>
                  </div>
                  <p className="text-[11px] text-neutral-500">{a.description}</p>
                  {a.unlocked ? (
                    <p className="text-[10px] font-semibold text-green-600">Diraih {formatDate(new Date(a.unlockedAt))}</p>
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100" role="progressbar" aria-valuenow={pct(a.ratio)} aria-valuemin={0} aria-valuemax={100} aria-label={`Progres ${a.title}`}>
                        <div className="h-full rounded-full bg-brand-400" style={{ width: `${pct(a.ratio)}%` }} />
                      </div>
                      <span className="text-[10px] text-neutral-500">
                        {a.progress}/{a.target}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
