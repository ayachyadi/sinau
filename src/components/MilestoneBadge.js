export default function MilestoneBadge({ milestone }) {
  const { title, emoji, description, achieved, progressValue, target } = milestone;

  return (
    <div className={`card flex flex-col items-center gap-1 py-4 text-center ${achieved ? "" : "opacity-40"}`}>
      <span className="text-3xl">{emoji}</span>
      <p className="text-sm font-semibold text-neutral-800">{title}</p>
      <p className="text-xs text-neutral-500">{description}</p>
      {!achieved && target > 1 && (
        <p className="text-xs font-semibold text-neutral-400">
          {Math.min(progressValue, target)}/{target}
        </p>
      )}
    </div>
  );
}
