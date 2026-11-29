import { QUESTION_TYPES } from "@/lib/constants";

export default function QuestionCard({ question, index, total, value, onChange }) {
  return (
    <div className="card flex flex-col gap-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
        Soal {index + 1} dari {total}
      </p>

      {question.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={question.imageUrl}
          alt="Gambar soal"
          className="max-h-56 w-full rounded-xl object-contain"
        />
      )}

      <p className="text-base font-medium text-brand-900">{question.question}</p>

      {(question.type === QUESTION_TYPES.PG || question.type === QUESTION_TYPES.BS) && (
        <div className="flex flex-col gap-2">
          {question.options.map((opt) => {
            const selected = value === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange(opt.id)}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                  selected
                    ? "border-brand-500 bg-brand-50 font-semibold text-brand-800"
                    : "border-brand-100 bg-white text-neutral-700"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                    selected ? "border-brand-500 bg-brand-500 text-white" : "border-brand-200 text-neutral-400"
                  }`}
                >
                  {opt.id}
                </span>
                {opt.text}
              </button>
            );
          })}
        </div>
      )}

      {question.type === QUESTION_TYPES.ISIAN && (
        <input
          className="input-field"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Tulis jawabanmu di sini"
        />
      )}
    </div>
  );
}
