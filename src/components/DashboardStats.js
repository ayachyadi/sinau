import { formatDuration } from "@/lib/scoring";
import ScoreDonut from "@/components/ScoreDonut";
import ScoreTrendChart from "@/components/ScoreTrendChart";

export default function DashboardStats({ attempts, unit = "latihan" }) {
  const hasAttempts = attempts.length > 0;
  const averageScore = hasAttempts
    ? Math.round(attempts.reduce((sum, a) => sum + (a.score || 0), 0) / attempts.length)
    : null;
  const totalTimeSeconds = attempts.reduce((sum, a) => sum + (a.timeSpentSeconds || 0), 0);
  const lastScore = hasAttempts ? attempts[0].score : null;

  // `attempts` comes in newest-first; the trend chart wants oldest-first.
  const chronological = [...attempts].reverse();

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        <ScoreDonut score={averageScore} label="Rata-rata nilai" />
        <ScoreDonut score={lastScore} label="Nilai terakhir" />
        <div className="card flex flex-col items-center justify-center gap-1 py-3 text-center">
          <span className="text-lg font-extrabold text-neutral-800">
            {formatDuration(totalTimeSeconds)}
          </span>
          <span className="text-xs text-neutral-500">Total waktu</span>
        </div>
      </div>

      <ScoreTrendChart attempts={chronological} unit={unit} />
    </div>
  );
}
