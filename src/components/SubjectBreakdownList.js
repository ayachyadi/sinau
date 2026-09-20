export default function SubjectBreakdownList({ breakdown }) {
  if (breakdown.length === 0) {
    return <p className="card text-sm text-brand-500">Belum ada data per mata pelajaran.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {breakdown.map((s) => (
        <div key={s.subjectName} className="card flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-brand-800">{s.subjectName}</p>
            <p className="text-xs text-brand-400">{s.count} latihan</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-bold text-brand-700">Rata² {s.average}</p>
            <p className="text-xs text-brand-400">Terbaik {s.best}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
