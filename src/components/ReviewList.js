import { QUESTION_TYPES } from "@/lib/constants";

export default function ReviewList({ answers }) {
  return (
    <div className="flex flex-col gap-3">
      {answers.map((a, i) => (
        <div
          key={a.questionId}
          className={`card border-l-4 ${a.isCorrect ? "border-l-brand-500" : "border-l-red-400"}`}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-400">Soal {i + 1}</p>
          <p className="mb-2 text-sm font-medium text-brand-900">{a.question}</p>

          {(a.type === QUESTION_TYPES.PG || a.type === QUESTION_TYPES.BS) && (
            <div className="flex flex-col gap-1 text-sm">
              {a.options.map((opt) => {
                const isUser = a.userAnswer === opt.id;
                const isCorrectOpt = a.correctAnswer === opt.id;
                let style = "text-brand-700";
                if (isCorrectOpt) style = "font-semibold text-green-600";
                else if (isUser && !isCorrectOpt) style = "font-semibold text-red-500 line-through";
                return (
                  <p key={opt.id} className={style}>
                    {opt.id}. {opt.text}
                    {isUser && !isCorrectOpt ? " (jawabanmu)" : ""}
                    {isCorrectOpt ? " ✓" : ""}
                  </p>
                );
              })}
            </div>
          )}

          {a.type === QUESTION_TYPES.ISIAN && (
            <div className="text-sm">
              <p className={a.isCorrect ? "font-semibold text-green-600" : "font-semibold text-red-500"}>
                Jawabanmu: {a.userAnswer || "(kosong)"}
              </p>
              {!a.isCorrect && (
                <p className="font-semibold text-green-600">Jawaban benar: {a.correctAnswerText}</p>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
