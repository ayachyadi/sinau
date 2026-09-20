import { QUESTION_TYPE_LABELS } from "@/lib/constants";

export default function QuestionListItem({ question, index, onEdit, onDelete }) {
  return (
    <div className="card flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-400">
          Soal {index + 1} · {QUESTION_TYPE_LABELS[question.type] || question.type}
        </p>
        <p className="mt-1 truncate text-sm font-medium text-brand-900">{question.question}</p>
        <p className="mt-1 truncate text-xs text-brand-500">
          Jawaban benar: {question.correct_answer_text || question.correct_answer}
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-1 text-xs font-semibold">
        <button onClick={onEdit} className="text-brand-600 underline">
          Edit
        </button>
        <button onClick={onDelete} className="text-red-500 underline">
          Hapus
        </button>
      </div>
    </div>
  );
}
