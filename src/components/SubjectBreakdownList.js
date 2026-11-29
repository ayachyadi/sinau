export default function SubjectBreakdownList({ breakdown, unit = "latihan" }) {
  if (breakdown.length === 0) {
    return <p className="card text-sm text-neutral-500">Belum ada data per mata pelajaran.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {breakdown.map((s) => (
        <div key={s.subjectName} className="card flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-neutral-800">{s.subjectName}</p>
            <p className="text-xs text-neutral-400">{s.count} {unit}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-bold text-neutral-800">Rata² {s.average}</p>
            <p className="text-xs text-neutral-400">Terbaik {s.best}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
