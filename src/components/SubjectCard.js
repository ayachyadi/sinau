import Link from "next/link";
import { QUESTIONS_PER_SESSION } from "@/lib/constants";

export default function SubjectCard({ subject }) {
  const availableCount = subject.question_count || subject.questions?.length || 0;
  const sessionSize = Math.min(QUESTIONS_PER_SESSION, availableCount);

  return (
    <Link
      href={`/practice/${subject.id}`}
      className="card flex flex-col items-center gap-1.5 py-4 text-center transition active:scale-[0.98]"
    >
      <p className="font-semibold text-brand-800">{subject.name}</p>
      <p className="text-xs text-brand-500">
        {sessionSize} soal · {subject.time_minutes || 20} menit
      </p>
      <span className="mt-1 rounded-full bg-brand-500 px-3 py-1 text-xs font-semibold text-white">Mulai</span>
    </Link>
  );
}
