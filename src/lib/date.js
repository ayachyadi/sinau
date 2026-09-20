// Formats a Firestore Timestamp (or a plain Date/ISO string) using Indonesian locale.
export function formatDate(timestamp, options = { day: "2-digit", month: "short", year: "numeric" }) {
  const date = timestamp?.toDate ? timestamp.toDate() : timestamp ? new Date(timestamp) : null;
  if (!date) return "-";
  return date.toLocaleDateString("id-ID", options);
}
