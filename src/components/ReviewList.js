import { QUESTION_TYPES } from "@/lib/constants";

// `showAnswerKey={false}` (assessment) still shows what the student answered and
// whether it was right, but never reveals the correct answer.
export default function ReviewList({ answers, showAnswerKey = true }) {
  return (
    <div className="flex flex-col gap-3">
      {answers.map((a, i) => (
        <div
          key={a.questionId}
          className={`card border-l-4 ${a.isCorrect ? "border-l-brand-500" : "border-l-red-400"}`}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">Soal {i + 1}</p>
          {a.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={a.imageUrl}
              alt=""
              className="my-2 max-h-48 w-full rounded-lg object-contain"
            />
          )}
          <p className="mb-2 text-sm font-medium text-brand-900">{a.question}</p>

          {(a.type === QUESTION_TYPES.PG || a.type === QUESTION_TYPES.BS) && (
            <div className="flex flex-col gap-1 text-sm">
              {a.options.map((opt) => {
                const isUser = a.userAnswer === opt.id;
                const isCorrectOpt = a.correctAnswer === opt.id;
                let style = "text-neutral-800";
                if (!showAnswerKey) {
                  if (isUser) style = a.isCorrect ? "font-semibold text-green-600" : "font-semibold text-red-500";
                } else if (isCorrectOpt) style = "font-semibold text-green-600";
                else if (isUser && !isCorrectOpt) style = "font-semibold text-red-500 line-through";
                return (
                  <p key={opt.id} className={style}>
                    {opt.id}. {opt.text}
                    {isUser && (!showAnswerKey || !isCorrectOpt) ? " (jawabanmu)" : ""}
                    {showAnswerKey && isCorrectOpt ? " ✓" : ""}
                  </p>
                );
              })}
            </div>
          )}

          {a.type === QUESTION_TYPES.ISIAN && (
            <div className="text-sm">
              <p className={a.isCorrect ? "font-semibold text-green-600" : "font-semibold text-red-500"}>
                Jawabanmu: {a.userAnswer || "(kosong)"}
                {a.aiVerified && (
                  <span className="ml-2 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
                    Dinilai benar oleh AI
                  </span>
                )}
              </p>
              {showAnswerKey && !a.isCorrect && (
                <p className="font-semibold text-green-600">Jawaban benar: {a.correctAnswerText}</p>
              )}
              {showAnswerKey && a.aiVerified && (
                <p className="font-semibold text-green-600">Kunci jawaban: {a.correctAnswerText}</p>
              )}
            </div>
          )}

          {!showAnswerKey && (
            <p className={`mt-2 text-xs font-semibold ${a.isCorrect ? "text-green-600" : "text-red-500"}`}>
              {a.isCorrect ? "Benar" : "Salah"}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
