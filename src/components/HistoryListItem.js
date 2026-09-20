import Link from "next/link";
import { formatDate } from "@/lib/date";

export default function HistoryListItem({ attempt }) {
  return (
    <Link href={`/profile/history/${attempt.id}`} className="card flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate font-semibold text-brand-800">{attempt.subjectName}</p>
        <p className="text-xs text-brand-400">{formatDate(attempt.createdAt)}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-lg font-bold text-brand-700">{attempt.score}</p>
        <p className="text-xs text-brand-400">
          {attempt.correctCount}/{attempt.totalQuestions} benar
        </p>
      </div>
    </Link>
  );
}
