import Link from "next/link";
import { computeTopicMastery, weakestTopics } from "@/lib/topicMastery";
import { QUIZ_MODE_CONFIG } from "@/lib/quizModes";

// Ringkasan kecil di Beranda: topik yang paling perlu diperkuat. Tidak
// menampilkan apa-apa selama belum ada data topik, supaya Beranda tidak ramai.
export default function WeakTopicsCard({ attempts, mode = "practice" }) {
  const result = computeTopicMastery(attempts);
  if (result.totals.topics === 0) return null;

  const weak = weakestTopics(result, { limit: 3 });
  const config = QUIZ_MODE_CONFIG[mode];

  return (
    <div className="card flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-neutral-800">Topik yang perlu diperkuat</p>
        <Link href="/analytics" className="text-xs font-semibold text-brand-600">
          Lihat semua
        </Link>
      </div>
      {weak.length === 0 ? (
        <p className="text-xs text-neutral-500">Belum ada topik yang perlu diperkuat. Teruskan belajarnya!</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {weak.map((t) => (
            <li key={`${t.subjectId}-${t.key}`} className="flex items-center justify-between gap-2 text-xs">
              <span className="min-w-0 truncate text-neutral-700">
                <span className="font-semibold">{t.label}</span> · {t.subjectName} · {Math.round(t.mastery * 100)}%
              </span>
              {t.subjectId && (
                <Link href={`${config.route}/${t.subjectId}`} className="shrink-0 rounded-full bg-brand-500 px-3 py-1 text-[11px] font-semibold text-white">
                  {config.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
