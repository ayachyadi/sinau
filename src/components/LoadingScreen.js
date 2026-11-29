export default function LoadingScreen({ label = "Memuat..." }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo/icon.svg" alt="Sinau" className="h-16 w-16 animate-pulse" />
      <p className="text-sm text-neutral-600">{label}</p>
    </div>
  );
}
