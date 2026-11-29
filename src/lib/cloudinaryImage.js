// Server-only. Loads a question's own image so the AI can see it.
//
// Questions that rely on a picture can't be judged without it, so callers treat
// a failure here as "can't check this question" rather than checking it blind.
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// The question's own image (if any) lives on Cloudinary. Only that host is
// fetched, so this route can't be pointed at arbitrary URLs.
export async function loadQuestionImage(imageUrl) {
  if (!imageUrl) return null;
  let url;
  try {
    url = new URL(imageUrl);
  } catch {
    throw new Error("URL gambar soal tidak valid.");
  }
  if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") {
    throw new Error("Gambar soal harus berasal dari Cloudinary.");
  }
  const res = await fetch(url, { redirect: "error" });
  if (!res.ok) throw new Error("Gagal memuat gambar soal.");
  const mimeType = (res.headers.get("content-type") || "").split(";")[0];
  if (!mimeType.startsWith("image/")) throw new Error("Berkas gambar soal tidak dikenali.");
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_IMAGE_BYTES) throw new Error("Gambar soal terlalu besar untuk dicek AI.");
  return { mimeType, data: buffer.toString("base64") };
}
