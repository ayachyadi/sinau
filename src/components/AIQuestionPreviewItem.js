import { QUESTION_TYPE_LABELS, difficultyLabel } from "@/lib/constants";

export default function AIQuestionPreviewItem({ question, checked, onToggle }) {
  return (
    <label className="card flex items-start gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="mt-1 h-4 w-4 accent-brand-500"
      />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
            {QUESTION_TYPE_LABELS[question.type] || question.type}
          </p>
          <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
            {difficultyLabel(question.difficulty)}
          </span>
          {question.topic && (
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
              {question.topic}
            </span>
          )}
        </div>
        <p className="mt-1 text-sm font-medium text-brand-900">{question.question}</p>
        {question.options?.length > 0 && (
          <ul className="mt-1 text-xs text-neutral-500">
            {question.options.map((opt) => (
              <li key={opt.id} className={opt.id === question.correct_answer ? "font-semibold text-green-600" : ""}>
                {opt.id}. {opt.text}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-xs text-neutral-500">
          Jawaban benar: <span className="font-semibold text-green-600">{question.correct_answer_text}</span>
        </p>
      </div>
    </label>
  );
}
