import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { generateWithRetry, isRetryableError } from "@/lib/geminiRetry";
import { getCallerFromRequest } from "@/lib/firebaseAdmin";

// Server-only route: the Gemini API key never reaches the client.
export const runtime = "nodejs";

// This is a second opinion layer, not the primary grader — the answer-key
// check (src/lib/scoring.js) always runs first and is what offline users get
// entirely on its own. This endpoint only ever gets called for ISIAN answers
// the key-based check already marked wrong, to catch answers that are
// actually correct but phrased differently than any listed accepted answer.
const MAX_ITEMS = 20;

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    results: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          isCorrect: { type: Type.BOOLEAN },
        },
        required: ["id", "isCorrect"],
      },
    },
  },
  required: ["results"],
};

export async function POST(request) {
  try {
    // Security boundary: this endpoint is available to authenticated users
    // only. It is intentionally not restricted to teacher/admin because it
    // is called by a student quiz as a best-effort grading enhancement.
    const caller = await getCallerFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
    }
    const body = await request.json();
    const items = Array.isArray(body?.items) ? body.items : [];

    const validItems = items
      .filter((it) => it && typeof it.id === "string" && typeof it.question === "string")
      .map((it) => ({
        id: it.id,
        question: it.question,
        acceptedAnswer: String(it.acceptedAnswer ?? ""),
        userAnswer: String(it.userAnswer ?? ""),
      }))
      .slice(0, MAX_ITEMS);

    if (validItems.length === 0) {
      return NextResponse.json({ results: [] });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY belum diatur di environment server." },
        { status: 500 }
      );
    }

    const modelName = process.env.GEMINI_MODEL || "gemini-3.6-flash";
    const ai = new GoogleGenAI({ apiKey });

    const instruction = `Kamu adalah pemeriksa jawaban singkat untuk latihan soal anak SD. Untuk setiap soal di bawah, tentukan apakah JAWABAN SISWA sebenarnya benar secara makna/isi dibandingkan JAWABAN KUNCI yang diberikan — meskipun kata-katanya berbeda (sinonim, cara penulisan lain, gaya bahasa berbeda, atau penjelasan yang isinya sama). Anggap SALAH kalau jawaban siswa memang keliru, tidak relevan, kosong, atau cuma tebakan yang kebetulan mirip tapi maknanya beda. Bersikap adil dan tidak terlalu ketat soal ejaan/kapitalisasi/spasi, tapi jangan meluluskan jawaban yang jelas keliru.

Soal-soal:
${validItems
  .map(
    (it, i) =>
      `${i + 1}. [id: ${it.id}] Soal: "${it.question}" — Jawaban kunci (bisa lebih dari satu, dipisah koma): "${it.acceptedAnswer}" — Jawaban siswa: "${it.userAnswer}"`
  )
  .join("\n")}

Kembalikan hasil untuk SETIAP id di atas, jangan ada yang terlewat atau ditambah, sesuai skema JSON yang diberikan.`;

    let response;
    try {
      response = await generateWithRetry(ai, {
        model: modelName,
        contents: [{ text: instruction }],
        config: {
          responseMimeType: "application/json",
          responseSchema,
        },
      });
    } catch (err) {
      if (isRetryableError(err)) {
        // Best-effort layer — if Gemini is briefly overloaded, just fall back
        // to the key-based grade rather than surfacing an error to the child.
        return NextResponse.json({ results: [] });
      }
      throw err;
    }

    let parsed;
    try {
      parsed = JSON.parse(response.text);
    } catch {
      return NextResponse.json({ results: [] });
    }

    const validIds = new Set(validItems.map((it) => it.id));
    const results = (Array.isArray(parsed.results) ? parsed.results : []).filter(
      (r) => r && validIds.has(r.id) && typeof r.isCorrect === "boolean"
    );

    return NextResponse.json({ results });
  } catch (err) {
    console.error("verify-answers error:", err);
    // This is a best-effort enhancement layer — never fail the request in a
    // way that could be mistaken for "these answers are wrong". An empty
    // result set simply means the key-based grade stands as final.
    return NextResponse.json({ results: [] });
  }
}
