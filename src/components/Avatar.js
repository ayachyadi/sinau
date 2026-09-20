export default function Avatar({ url, name, size = 48 }) {
  const initials = (name || "?").trim().charAt(0).toUpperCase();
  const dimension = { width: size, height: size };

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt={name || "Foto profil"} style={dimension} className="rounded-full object-cover" />
    );
  }

  return (
    <div
      style={{ ...dimension, fontSize: size * 0.4 }}
      className="flex items-center justify-center rounded-full bg-brand-500 font-bold text-white"
    >
      {initials}
    </div>
  );
}
