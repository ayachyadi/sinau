import Link from "next/link";
import { FOCUS_LABELS } from "@/lib/focusedPractice";

const TYPE_BADGE = {
  topic: "Latihan Topik",
  review: "Ulang Soal Salah",
  assessment: "Asesmen",
  subject: "Latihan",
};

// "Latihan berikutnya": satu rekomendasi utama + beberapa pilihan lain, dari
// computeRecommendations (src/lib/recommendations.js). Tidak menampilkan apa-apa
// kalau belum ada rekomendasi.
// variant "child" memakai kalimat ramah anak (tanpa persentase kesalahan); "full" memakai alasan lengkap.
export default function NextPracticeCard({ recommendations, variant = "full" }) {
  if (!recommendations || recommendations.length === 0) return null;
  const [primary, ...others] = recommendations;
  const why = (r) => (variant === "child" ? r.kidReason || r.reason : r.reason);

  return (
    <section className="flex flex-col gap-2" aria-label="Rekomendasi latihan berikutnya">
      <h2 className="text-sm font-bold text-brand-700">Latihan berikutnya</h2>

      <div className="card flex flex-col gap-3 border-l-4 border-l-brand-500">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700">{TYPE_BADGE[primary.type]}</span>
          <span className="truncate text-[11px] text-neutral-400">{primary.subjectName}</span>
        </div>
        <div>
          <p className="text-base font-bold text-neutral-800">{primary.title}</p>
          <p className="mt-1 text-xs text-neutral-600">{why(primary)}</p>
          {primary.type === "topic" && <p className="mt-1 text-[11px] text-neutral-400">Fokus: {FOCUS_LABELS[primary.focus]}</p>}
        </div>
        <Link href={primary.href} className="btn-primary text-center">
          {primary.cta}
        </Link>
      </div>

      {others.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {others.map((r) => (
            <li key={r.id} className="card flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-neutral-800">{r.title}</p>
                <p className="line-clamp-2 text-[11px] text-neutral-500">{why(r)}</p>
              </div>
              <Link href={r.href} className="shrink-0 rounded-full border border-brand-500 px-3 py-1 text-[11px] font-semibold text-brand-600">
                {r.type === "review" ? "Ulang" : r.type === "assessment" ? "Asesmen" : "Mulai"}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
