import { MASTERY_CONFIG, MASTERY_LEVELS, computeTopicMastery } from "@/lib/topicMastery";
import { QUIZ_MODE_CONFIG } from "@/lib/quizModes";

export const LEVEL_STYLES = {
  menguasai: { bar: "bg-green-500", chip: "bg-green-100 text-green-700" },
  berkembang: { bar: "bg-amber-400", chip: "bg-amber-100 text-amber-800" },
  perlu_latihan: { bar: "bg-red-400", chip: "bg-red-100 text-red-700" },
  belum_cukup: { bar: "bg-neutral-300", chip: "bg-neutral-100 text-neutral-500" },
};

const TREND = {
  naik: { text: "↑ naik", className: "text-green-600" },
  turun: { text: "↓ turun", className: "text-red-500" },
  tetap: { text: "→ stabil", className: "text-neutral-400" },
};

const pct = (n) => Math.round(n * 100);

export function LevelChip({ level }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${LEVEL_STYLES[level].chip}`}>
      {MASTERY_LEVELS[level].label}
    </span>
  );
}

function TopicRow({ topic }) {
  const style = LEVEL_STYLES[topic.level];
  const trend = topic.trend ? TREND[topic.trend] : null;
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-medium text-neutral-800">{topic.label}</span>
        <span className="flex shrink-0 items-center gap-2">
          {trend && <span className={`text-[10px] font-semibold ${trend.className}`}>{trend.text}</span>}
          <LevelChip level={topic.level} />
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100" role="progressbar" aria-valuenow={pct(topic.mastery)} aria-valuemin={0} aria-valuemax={100} aria-label={`Penguasaan ${topic.label}`}>
          <div className={`h-full ${style.bar}`} style={{ width: `${pct(topic.mastery)}%` }} />
        </div>
        <span className="w-9 text-right text-xs font-bold text-neutral-700">{pct(topic.mastery)}%</span>
      </div>
      <p className="text-[11px] text-neutral-400">
        {topic.correct} benar dari {topic.total} jawaban · {topic.sessions} sesi
        {topic.level === "belum_cukup" ? ` · butuh minimal ${MASTERY_CONFIG.minAnswers} jawaban untuk dinilai` : ""}
      </p>
    </li>
  );
}

// Penguasaan per topik, dikelompokkan per mata pelajaran, topik terlemah dulu.
// `attempts` sudah difilter per mode oleh pemanggil; `mode` hanya menentukan ke
// mana tombol "Latihan" mengarah.
export default function TopicMasterySection({ attempts, mode = "practice" }) {
  const result = computeTopicMastery(attempts);
  const config = QUIZ_MODE_CONFIG[mode];

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-bold text-brand-700">Penguasaan per Topik</h2>

      {attempts.length === 0 ? (
        <p className="card text-sm text-neutral-500">Belum ada riwayat {config.unit}.</p>
      ) : result.totals.topics === 0 ? (
        <p className="card text-sm text-neutral-500">
          Belum ada data topik. Penguasaan per topik muncul setelah mengerjakan soal yang sudah diberi topik oleh guru.
          {result.totals.withoutTopic > 0 &&
            ` (${result.totals.withoutTopic} jawaban sebelumnya belum punya topik, jadi belum dihitung.)`}
        </p>
      ) : (
        <>
          {result.subjects.map((s) => (
            <div key={s.subjectId || s.subjectName} className="card flex flex-col gap-3">
              <p className="text-sm font-bold text-brand-800">{s.subjectName}</p>
              <ul className="flex flex-col gap-3">
                {s.topics.map((t) => (
                  <TopicRow key={t.key} topic={t} />
                ))}
              </ul>
            </div>
          ))}

          {result.totals.withoutTopic > 0 && (
            <p className="text-[11px] text-neutral-400">
              {result.totals.withoutTopic} jawaban belum punya topik dan tidak ikut dihitung.
            </p>
          )}
        </>
      )}

      <details className="text-xs text-neutral-500">
        <summary className="cursor-pointer font-semibold text-neutral-600">Bagaimana penguasaan dihitung?</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Persentase dihitung dari jawaban benar pada soal bertopik itu, dengan sesi terbaru dihitung lebih berat (sesi sebelumnya dikali {MASTERY_CONFIG.decay} setiap satu sesi ke belakang).</li>
          <li>
            Menguasai ≥ {pct(MASTERY_CONFIG.masteredAt)}%, Berkembang {pct(MASTERY_CONFIG.developingAt)}–{pct(MASTERY_CONFIG.masteredAt) - 1}%, Perlu latihan di bawah {pct(MASTERY_CONFIG.developingAt)}%.
          </li>
          <li>Penilaian baru diberikan setelah minimal {MASTERY_CONFIG.minAnswers} jawaban pada topik itu.</li>
          <li>Tanda ↑/↓ membandingkan sesi terakhir dengan sesi-sesi sebelumnya.</li>
        </ul>
      </details>
    </section>
  );
}
