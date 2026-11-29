import { formatDuration } from "@/lib/scoring";

export default function ScoreSummary({ result }) {
  return (
    <div className="card flex flex-col items-center gap-2 text-center">
      <p className="text-sm font-medium text-neutral-500">Nilai kamu</p>
      <p className="text-5xl font-extrabold text-brand-600">{result.score}</p>
      <p className="text-sm text-neutral-700">
        Benar {result.correctCount} dari {result.totalQuestions} soal
      </p>
      <p className="text-xs text-neutral-400">
        Waktu pengerjaan: {formatDuration(result.timeSpentSeconds)}
      </p>
    </div>
  );
}
