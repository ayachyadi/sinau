import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { generateId } from "@/lib/id";
import { generateWithRetry, isRetryableError } from "@/lib/geminiRetry";
import { getCallerFromRequest } from "@/lib/firebaseAdmin";
import { canManageQuestionBank } from "@/lib/roles";

// Server-only route: the Gemini API key never reaches the client.
export const runtime = "nodejs";

// This exact sentence was specified as the base instruction — kept verbatim.
// A short block of formatting/context guidance is appended below it so the
// model's output can be parsed reliably and merged straight into the bank soal.
const REQUIRED_PROMPT =
  "Gunakan file terlampir sebagai referensi untuk membuat soal berisi pilihan ganda, benar/salah, dan jawaban singkat";

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      minItems: 9,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: ["PG", "BS", "ISIAN"] },
          question: { type: Type.STRING },
          topic: { type: Type.STRING },
          difficulty: { type: Type.STRING, enum: ["mudah", "sedang", "sulit"] },
          options: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                text: { type: Type.STRING },
              },
              required: ["id", "text"],
            },
          },
          correct_answer: { type: Type.STRING },
          correct_answer_text: { type: Type.STRING },
        },
        required: ["type", "question", "correct_answer", "correct_answer_text"],
      },
    },
  },
  required: ["questions"],
};

const VALID_TYPES = ["PG", "BS", "ISIAN"];
const VALID_DIFFICULTIES = ["mudah", "sedang", "sulit"];

export async function POST(request) {
  try {
    // Security boundary: only authenticated teachers/admins may use the
    // question generator because it consumes the server-side Gemini API key.
    const caller = await getCallerFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
    }
    if (!canManageQuestionBank(caller.role)) {
      return NextResponse.json({ error: "Kamu tidak memiliki izin untuk membuat soal dengan AI." }, { status: 403 });
    }
    const { imageBase64, mimeType, subjectName, gradeLabel } = await request.json();

    if (!imageBase64) {
      return NextResponse.json({ error: "Gambar tidak ditemukan." }, { status: 400 });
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

    const instruction = `${REQUIRED_PROMPT}

Konteks: mata pelajaran "${subjectName || "-"}" untuk ${gradeLabel || "kelas ini"}. Buat soal dalam Bahasa Indonesia berdasarkan isi gambar. Buat **minimal 3 soal untuk setiap tipe** (3 pilihan ganda, 3 benar/salah, 3 isian singkat — jadi minimal 9 soal total), atau lebih banyak lagi kalau materi pada gambar cukup kaya untuk mendukungnya; jangan berhenti di jumlah minimum jika gambar masih punya banyak fakta/konsep lain yang bisa dijadikan soal berbeda. Jika materi pada gambar benar-benar sangat terbatas, jumlah soal boleh kurang dari itu, tapi jangan mengarang informasi yang tidak ada di gambar hanya untuk memenuhi jumlah. Untuk pilihan ganda gunakan id opsi "A", "B", "C", "D" dengan 4 pilihan. Untuk benar/salah gunakan dua opsi dengan id "A" (Benar) dan "B" (Salah). Untuk isian singkat, kosongkan "options" dan isi "correct_answer" serta "correct_answer_text" dengan jawaban singkat yang sama; jika ada sinonim atau variasi kata yang wajar untuk jawaban itu (misal "telepon" dan "ponsel"), tuliskan semuanya dipisah koma dalam satu string yang sama, contoh: "telepon, ponsel, hp". Untuk tiap soal, isi juga "topic" (topik/sub-bab singkat dari materi di gambar, misalnya "Penjumlahan" atau "Siklus Air", dalam beberapa kata) dan "difficulty" (perkiraan tingkat kesulitan soal itu sendiri: "mudah", "sedang", atau "sulit"). Ikuti skema JSON yang diberikan dengan tepat.`;

    let response;
    try {
      response = await generateWithRetry(ai, {
        model: modelName,
        contents: [
          { inlineData: { mimeType: mimeType || "image/jpeg", data: imageBase64 } },
          { text: instruction },
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema,
        },
      });
    } catch (err) {
      if (isRetryableError(err)) {
        return NextResponse.json(
          {
            error: `Model AI (${modelName}) sedang sibuk di sisi Google. Ini biasanya sementara — coba lagi dalam beberapa saat.`,
          },
          { status: 503 }
        );
      }
      throw err;
    }

    const text = response.text;
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { error: "Gagal membaca hasil AI. Coba lagi dengan foto yang lebih jelas." },
        { status: 502 }
      );
    }

    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];

    const questions = rawQuestions
      .filter((q) => {
        if (!q || !VALID_TYPES.includes(q.type) || !q.question?.trim() || !q.correct_answer) return false;
        if ((q.type === "PG" || q.type === "BS") && (!Array.isArray(q.options) || q.options.length === 0)) {
          return false;
        }
        return true;
      })
      .map((q) => ({
        id: generateId("ai"),
        type: q.type,
        question: q.question.trim(),
        options: q.type === "ISIAN" ? [] : q.options,
        correct_answer: q.correct_answer,
        correct_answer_text: q.correct_answer_text || q.correct_answer,
        topic: (q.topic || "").trim(),
        difficulty: VALID_DIFFICULTIES.includes(q.difficulty) ? q.difficulty : "sedang",
      }));

    if (questions.length === 0) {
      return NextResponse.json(
        { error: "AI tidak berhasil membuat soal yang valid dari gambar ini. Coba foto lain yang lebih jelas." },
        { status: 422 }
      );
    }

    return NextResponse.json({ questions });
  } catch (err) {
    console.error("generate-questions error:", err);
    return NextResponse.json(
      { error: err.message || "Terjadi kesalahan saat memproses AI." },
      { status: 500 }
    );
  }
}
