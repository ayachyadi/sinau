export default function LoadingScreen({ label = "Memuat..." }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-500" />
      <p className="text-sm text-brand-700">{label}</p>
    </div>
  );
}
