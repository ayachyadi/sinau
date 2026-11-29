import Link from "next/link";
import { formatDate } from "@/lib/date";
import { QUIZ_MODE_CONFIG, modeOf } from "@/lib/quizModes";

export default function HistoryListItem({ attempt }) {
  return (
    <Link href={`/profile/history/${attempt.id}`} className="card flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate font-semibold text-neutral-800">{attempt.subjectName}</p>
        <p className="text-xs text-neutral-400">
          <span className="mr-1.5 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
            {QUIZ_MODE_CONFIG[modeOf(attempt)].label}
          </span>
          {formatDate(attempt.createdAt)}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-lg font-bold text-neutral-800">{attempt.score}</p>
        <p className="text-xs text-neutral-400">
          {attempt.correctCount}/{attempt.totalQuestions} benar
        </p>
      </div>
    </Link>
  );
}
