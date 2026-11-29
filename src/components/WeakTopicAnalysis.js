import Link from "next/link";
import { ANALYSIS_CONFIG, DIAGNOSES, DIFFICULTIES, DIFFICULTY_LABELS, STATUS_LABELS, computeErrorAnalysis } from "@/lib/errorAnalysis";
import { MASTERY_CONFIG } from "@/lib/topicMastery";
import { QUIZ_MODE_CONFIG } from "@/lib/quizModes";

const pct = (n) => Math.round(n * 100);

// Semakin tinggi tingkat kesalahan, semakin merah.
function tone(rate) {
  if (rate >= 0.4) return { bar: "bg-red-400", cell: "bg-red-100 text-red-800" };
  if (rate >= 0.2) return { bar: "bg-amber-400", cell: "bg-amber-100 text-amber-800" };
  return { bar: "bg-green-500", cell: "bg-green-100 text-green-800" };
}

const STATUS_STYLES = {
  lemah: "bg-red-100 text-red-700",
  waspada: "bg-amber-100 text-amber-800",
  aman: "bg-green-100 text-green-700",
  belum_cukup: "bg-neutral-100 text-neutral-500",
};

function StatusChip({ status }) {
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLES[status]}`}>{STATUS_LABELS[status]}</span>;
}

// Tiga batang kecil: tingkat kesalahan di soal mudah / sedang / sulit.
function DifficultyBars({ byDifficulty }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {DIFFICULTIES.map((d) => {
        const c = byDifficulty[d];
        return (
          <div key={d} className="flex flex-col gap-1">
            <p className="text-[10px] font-semibold text-neutral-500">{DIFFICULTY_LABELS[d]}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
              {c && <div className={`h-full ${tone(c.errorRate).bar}`} style={{ width: `${pct(c.errorRate)}%` }} />}
            </div>
            <p className="text-[10px] text-neutral-500">{c ? `${pct(c.errorRate)}% salah (${c.total})` : "belum ada"}</p>
          </div>
        );
      })}
    </div>
  );
}

function WeakTopicCard({ topic, mode }) {
  const config = QUIZ_MODE_CONFIG[mode];
  const diagnosis = topic.diagnosis ? DIAGNOSES[topic.diagnosis] : null;
  const delta = topic.deltaVsSubject;
  return (
    <div className={`card flex flex-col gap-3 border-l-4 ${topic.status === "lemah" ? "border-l-red-400" : "border-l-amber-400"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-neutral-800">{topic.label}</p>
          <p className="truncate text-xs text-neutral-500">{topic.subjectName}</p>
        </div>
        <StatusChip status={topic.status} />
      </div>

      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="text-3xl font-extrabold text-neutral-800">{pct(topic.errorRate)}%</p>
          <p className="text-[11px] text-neutral-400">tingkat kesalahan</p>
        </div>
        <div className="text-right text-[11px] text-neutral-500">
          <p>
            Salah {topic.errors} dari {topic.total} jawaban · {topic.sessions} sesi
          </p>
          {delta !== null && Math.abs(delta) >= 0.05 && (
            <p>
              {pct(Math.abs(delta))} poin {delta > 0 ? "di atas" : "di bawah"} rata-rata mata pelajaran
            </p>
          )}
          {topic.trend === "turun" && <p className="font-semibold text-red-500">↓ sedang menurun</p>}
        </div>
      </div>

      <DifficultyBars byDifficulty={topic.byDifficulty} />

      {diagnosis && (
        <div className="rounded-lg bg-neutral-50 p-2 text-xs text-neutral-700">
          <p className="font-semibold">{diagnosis.label}</p>
          <p className="mt-0.5 text-neutral-500">{diagnosis.text}</p>
        </div>
      )}

      {topic.subjectId && (
        <div className="flex gap-2">
          <Link href={`/review/${topic.subjectId}`} className="rounded-full border border-brand-500 px-3 py-1 text-[11px] font-semibold text-brand-600">
            Ulang Soal Salah
          </Link>
          <Link href={`${config.route}/${topic.subjectId}`} className="rounded-full bg-brand-500 px-3 py-1 text-[11px] font-semibold text-white">
            {config.label}
          </Link>
        </div>
      )}
    </div>
  );
}

function MatrixCell({ cell }) {
  if (!cell) return <td className="px-2 py-1.5 text-center text-neutral-300">–</td>;
  return (
    <td className="px-1 py-1">
      <div className={`rounded-md px-1.5 py-1 text-center ${tone(cell.errorRate).cell}`}>
        <span className="font-semibold">{pct(cell.errorRate)}%</span> <span className="opacity-70">({cell.total})</span>
      </div>
    </td>
  );
}

// Deteksi topik lemah + tingkat kesalahan per topik dan tingkat kesulitan.
// `attempts` sudah difilter per mode oleh pemanggil; `mode` hanya menentukan
// ke mana tombol latihan mengarah.
export default function WeakTopicAnalysis({ attempts, mode = "practice" }) {
  const analysis = computeErrorAnalysis(attempts);
  const config = QUIZ_MODE_CONFIG[mode];
  const { insight, overall } = analysis;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-bold text-brand-700">Analisis Kesalahan</h2>

      {attempts.length === 0 ? (
        <p className="card text-sm text-neutral-500">Belum ada riwayat {config.unit}.</p>
      ) : analysis.totals.topics === 0 ? (
        <p className="card text-sm text-neutral-500">
          Belum ada data topik. Analisis kesalahan muncul setelah mengerjakan soal yang sudah diberi topik oleh guru.
        </p>
      ) : (
        <>
          <h3 className="text-xs font-bold text-neutral-700">Topik yang perlu diperkuat</h3>
          {analysis.weak.length === 0 ? (
            <p className="card text-sm text-neutral-500">Belum ada topik yang lemah. Teruskan belajarnya!</p>
          ) : (
            analysis.weak.map((t) => <WeakTopicCard key={`${t.subjectId}-${t.key}`} topic={t} mode={mode} />)
          )}

          <h3 className="mt-1 text-xs font-bold text-neutral-700">Tingkat kesalahan per tingkat kesulitan</h3>
          {analysis.hasDifficultySpread ? (
            <div className="card flex flex-col gap-3">
              <DifficultyBars byDifficulty={overall.byDifficulty} />
              {insight && (
                <p className="text-xs text-neutral-600">
                  Kesalahan terbanyak ada di soal <span className="font-semibold">{DIFFICULTY_LABELS[insight.topDifficulty].toLowerCase()}</span> ({pct(insight.topErrorRate)}%).
                  {insight.inverted && " Soal mudah justru lebih sering salah daripada soal sulit: kemungkinan kurang teliti atau konsep dasarnya belum kuat."}
                </p>
              )}
            </div>
          ) : (
            <p className="card text-sm text-neutral-500">
              Semua soal yang dikerjakan punya tingkat kesulitan yang sama, jadi perbandingan antartingkat belum bisa dibuat. Guru dapat mengatur tingkat kesulitan tiap soal di halaman admin.
            </p>
          )}

          {analysis.hasDifficultySpread && (
            <details className="text-xs text-neutral-600">
              <summary className="cursor-pointer font-semibold text-neutral-700">Tabel topik × tingkat kesulitan</summary>
              <div className="mt-2 flex flex-col gap-3">
                {analysis.subjects.map((s) => (
                  <div key={s.subjectId || s.subjectName} className="card overflow-x-auto">
                    <p className="mb-2 text-sm font-bold text-brand-800">{s.subjectName}</p>
                    <table className="w-full min-w-[320px] text-[11px]">
                      <thead>
                        <tr className="text-left text-neutral-500">
                          <th className="py-1 pr-2 font-semibold">Topik</th>
                          {DIFFICULTIES.map((d) => (
                            <th key={d} className="px-1 py-1 text-center font-semibold">
                              {DIFFICULTY_LABELS[d]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {s.topics.map((t) => (
                          <tr key={t.key} className="border-t border-neutral-100">
                            <td className="max-w-[140px] truncate py-1 pr-2 text-neutral-700">{t.label}</td>
                            {DIFFICULTIES.map((d) => (
                              <MatrixCell key={d} cell={t.byDifficulty[d]} />
                            ))}
                          </tr>
                        ))}
                        <tr className="border-t border-neutral-200 font-semibold">
                          <td className="py-1 pr-2 text-neutral-700">Semua topik</td>
                          {DIFFICULTIES.map((d) => (
                            <MatrixCell key={d} cell={s.byDifficulty[d]} />
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ))}
                <p className="text-[11px] text-neutral-400">Persentase = tingkat kesalahan, angka dalam kurung = jumlah jawaban.</p>
              </div>
            </details>
          )}

          {analysis.totals.withoutDifficulty > 0 && analysis.hasDifficultySpread && (
            <p className="text-[11px] text-neutral-400">{analysis.totals.withoutDifficulty} jawaban belum punya tingkat kesulitan dan tidak masuk perincian per tingkat.</p>
          )}
        </>
      )}

      <details className="text-xs text-neutral-500">
        <summary className="cursor-pointer font-semibold text-neutral-600">Bagaimana topik lemah ditentukan?</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Tingkat kesalahan = 100% − penguasaan topik, dihitung dengan cara yang sama (sesi terbaru lebih berat). Penilaian baru diberikan setelah minimal {MASTERY_CONFIG.minAnswers} jawaban.
          </li>
          <li>
            <span className="font-semibold">Lemah</span>: kesalahan di atas {pct(1 - MASTERY_CONFIG.developingAt)}%. <span className="font-semibold">Waspada</span>: kesalahan di atas {pct(1 - MASTERY_CONFIG.masteredAt)}% sampai {pct(1 - MASTERY_CONFIG.developingAt)}%, tetapi sedang menurun atau salah di soal mudah.
          </li>
          <li>
            Pola kesalahan dilihat dari tingkat kesulitan (butuh minimal {ANALYSIS_CONFIG.minPerDifficulty} jawaban per tingkat): salah di soal mudah berarti konsep dasar belum kuat; mudah aman tetapi salah di soal sedang/sulit berarti kesulitannya di tingkat lanjut.
          </li>
        </ul>
      </details>
    </section>
  );
}
