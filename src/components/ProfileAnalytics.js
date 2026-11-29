import { formatDuration } from "@/lib/scoring";
import ScoreDonut from "@/components/ScoreDonut";
import ScoreTrendChart from "@/components/ScoreTrendChart";
import SubjectBreakdownList from "@/components/SubjectBreakdownList";

function computeSubjectBreakdown(attempts) {
  const map = {};
  for (const a of attempts) {
    const key = a.subjectId || a.subjectName;
    if (!map[key]) {
      map[key] = { subjectName: a.subjectName, count: 0, totalScore: 0, best: 0 };
    }
    map[key].count += 1;
    map[key].totalScore += a.score || 0;
    map[key].best = Math.max(map[key].best, a.score || 0);
  }
  return Object.values(map)
    .map((s) => ({ ...s, average: Math.round(s.totalScore / s.count) }))
    .sort((a, b) => b.count - a.count);
}

export default function ProfileAnalytics({ attempts, unit = "latihan" }) {
  const hasAttempts = attempts.length > 0;
  const averageScore = hasAttempts
    ? Math.round(attempts.reduce((sum, a) => sum + (a.score || 0), 0) / attempts.length)
    : null;
  const lastScore = hasAttempts ? attempts[0].score : null;
  const highestScore = hasAttempts ? Math.max(...attempts.map((a) => a.score || 0)) : null;
  const lowestScore = hasAttempts ? Math.min(...attempts.map((a) => a.score || 0)) : null;
  const totalTimeSeconds = attempts.reduce((sum, a) => sum + (a.timeSpentSeconds || 0), 0);
  const averageTimeSeconds = hasAttempts ? totalTimeSeconds / attempts.length : 0;

  // `attempts` comes in newest-first; the trend chart wants oldest-first.
  const chronological = [...attempts].reverse();
  const breakdown = computeSubjectBreakdown(attempts);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        <ScoreDonut score={averageScore} label="Rata-rata nilai" />
        <ScoreDonut score={lastScore} label="Nilai terakhir" />
        <div className="card flex flex-col items-center justify-center gap-1 py-3 text-center">
          <span className="text-lg font-extrabold text-ink">{formatDuration(totalTimeSeconds)}</span>
          <span className="text-xs text-neutral-600">Total waktu</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between rounded-xl2 bg-spark px-4 py-3">
          <span className="text-sm font-semibold text-ink">Nilai Tertinggi</span>
          <span className="flex items-center gap-1 text-xl font-extrabold text-ink">
            <span aria-hidden="true">↑</span>
            {hasAttempts ? highestScore : "-"}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl2 bg-brand-100 px-4 py-3">
          <span className="text-sm font-semibold text-ink">Nilai Terendah</span>
          <span className="flex items-center gap-1 text-xl font-extrabold text-ink">
            <span aria-hidden="true">↓</span>
            {hasAttempts ? lowestScore : "-"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="card flex flex-col items-center justify-center gap-1 py-3 text-center">
          <span className="text-lg font-extrabold text-ink">{attempts.length}</span>
          <span className="text-xs text-neutral-600">Total {unit}</span>
        </div>
        <div className="card flex flex-col items-center justify-center gap-1 py-3 text-center">
          <span className="text-lg font-extrabold text-ink">{formatDuration(averageTimeSeconds)}</span>
          <span className="text-xs text-neutral-600">Rata-rata waktu/{unit}</span>
        </div>
      </div>

      <ScoreTrendChart attempts={chronological} limit={20} unit={unit} />

      <div>
        <h3 className="mb-2 text-sm font-bold text-brand-700">Per Mata Pelajaran</h3>
        <SubjectBreakdownList breakdown={breakdown} unit={unit} />
      </div>
    </div>
  );
}
