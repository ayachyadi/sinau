// Hadiah satu sesi di layar hasil: XP yang didapat dan dari mana, target harian, streak,
// level naik, dan pencapaian baru. `rewards` dari rewardsForAttempt; null = belum siap.
export default function SessionRewards({ rewards, loading = false }) {
  if (loading) return <p className="text-center text-xs text-neutral-400">Menghitung XP…</p>;
  if (!rewards) return null;

  const lines = rewards.parts.filter((p) => !p.id.startsWith("achievement:"));
  const { level } = rewards;

  return (
    <section className="card flex flex-col gap-3" aria-label="Hadiah sesi" data-testid="session-rewards">
      <div className="text-center">
        <p className="text-4xl font-extrabold text-brand-600">+{rewards.xp} XP</p>
        <p className="text-xs text-neutral-500">
          Level {level.level} · {level.title} · {rewards.totalXp} XP
        </p>
      </div>

      {rewards.leveledUp && (
        <p className="rounded-xl bg-amber-50 p-2 text-center text-sm font-bold text-amber-800" role="status">
          ⭐ Naik ke Level {rewards.levelAfter}!
        </p>
      )}

      {lines.length > 0 && (
        <ul className="flex flex-col gap-1 text-xs text-neutral-700">
          {lines.map((p) => (
            <li key={p.id} className="flex justify-between">
              <span>{p.label}</span>
              <span className="font-semibold text-brand-700">+{p.xp}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap justify-center gap-2 text-xs font-semibold">
        {rewards.goalReached ? (
          <span className="rounded-full bg-green-100 px-3 py-1 text-green-700">🎯 Target harian tercapai!</span>
        ) : (
          <span className="rounded-full bg-neutral-100 px-3 py-1 text-neutral-600">
            🎯 {rewards.dailyGoal.questions}/{rewards.dailyGoal.target} soal hari ini
          </span>
        )}
        {rewards.streak >= 1 && <span className="rounded-full bg-orange-100 px-3 py-1 text-orange-700">🔥 Streak {rewards.streak} hari</span>}
      </div>

      {rewards.achievements.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-brand-100 pt-3">
          <p className="text-xs font-bold text-neutral-700">Pencapaian baru!</p>
          {rewards.achievements.map((a) => (
            <div key={a.id} className="flex items-center gap-2 rounded-xl bg-brand-50 p-2">
              <span className="text-2xl" aria-hidden="true">
                {a.emoji}
              </span>
              <div>
                <p className="text-sm font-bold text-brand-800">{a.title}</p>
                <p className="text-[11px] text-neutral-500">{a.description}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
