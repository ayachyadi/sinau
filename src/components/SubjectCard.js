import Link from "next/link";
import { QUIZ_MODE_CONFIG } from "@/lib/quizModes";

export default function SubjectCard({ subject, mode = "practice" }) {
  const config = QUIZ_MODE_CONFIG[mode];
  const availableCount = subject.question_count || subject.questions?.length || 0;
  const sessionSize = Math.min(config.questionCount, availableCount);

  return (
    <Link
      href={`${config.route}/${subject.id}`}
      className="card flex flex-col items-center gap-1.5 py-4 text-center transition active:scale-[0.98]"
    >
      <p className="font-semibold text-neutral-800">{subject.name}</p>
      <p className="text-xs text-neutral-500">
        {sessionSize} soal · {subject.time_minutes || 20} menit
      </p>
      <span className="mt-1 rounded-full bg-brand-500 px-3 py-1 text-xs font-semibold text-white">{config.cardCta}</span>
    </Link>
  );
}
