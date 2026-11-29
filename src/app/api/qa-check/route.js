import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { generateWithRetry, isRetryableError } from "@/lib/geminiRetry";
import { getCallerFromRequest } from "@/lib/firebaseAdmin";
import { canManageQuestionBank } from "@/lib/roles";
import { QUESTION_QA_CHECKLIST } from "@/lib/constants";
import { loadQuestionImage } from "@/lib/cloudinaryImage";

// Server-only route: the Gemini API key never reaches the client.
export const runtime = "nodejs";

const VALID_TYPES = ["PG", "BS", "ISIAN"];
const MAX_TEXT = 2000;
const MAX_OPTIONS = 8;

// One entry per checklist item (same ids as QUESTION_QA_CHECKLIST), so the
// result can be dropped straight into `question.qa.checks`.
const responseSchema = {
  type: Type.OBJECT,
  properties: {
    checks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          pass: { type: Type.BOOLEAN },
          reason: { type: Type.STRING },
        },
        required: ["id", "pass", "reason"],
      },
    },
    summary: { type: Type.STRING },
  },
  required: ["checks", "summary"],
};

function clean(value, max = MAX_TEXT) {
  return String(value ?? "").trim().slice(0, max);
}

// Structural problems the model can easily overlook. Checked in code so a
// broken answer key can never be approved, whatever the model says.
function structuralFindings(q) {
  const findings = {};
  if (q.type === "PG" || q.type === "BS") {
    const ids = q.options.map((o) => o.id);
    if (!ids.includes(q.correct_answer)) {
      findings.ambiguity_single_answer = "Kunci jawaban tidak cocok dengan salah satu pilihan yang ada.";
    }
    const texts = q.options.map((o) => o.text.toLowerCase().replace(/\s+/g, " "));
    if (new Set(texts).size !== texts.length) {
      findings.ambiguity_no_double = "Ada pilihan jawaban dengan teks yang sama persis.";
    }
  }
  return findings;
}

export async function POST(request) {
  try {
    // Only question-bank managers (teacher/admin) may spend Gemini quota here.
    const caller = await getCallerFromRequest(request);
    if (!caller) {
      return NextResponse.json({ error: "Harus login." }, { status: 401 });
    }
    if (!canManageQuestionBank(caller.role)) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const body = await request.json();
    const raw = body?.question;
    if (!raw || !VALID_TYPES.includes(raw.type) || !clean(raw.question)) {
      return NextResponse.json({ error: "Data soal tidak valid." }, { status: 400 });
    }

    const q = {
      type: raw.type,
      question: clean(raw.question),
      options: Array.isArray(raw.options)
        ? raw.options.slice(0, MAX_OPTIONS).map((o) => ({ id: clean(o?.id, 10), text: clean(o?.text, 500) }))
        : [],
      correct_answer: clean(raw.correct_answer, 500),
      correct_answer_text: clean(raw.correct_answer_text || raw.correct_answer, 500),
      topic: clean(raw.topic, 200),
      difficulty: clean(raw.difficulty, 20),
    };
    if (!q.correct_answer) {
      return NextResponse.json({ error: "Soal belum punya kunci jawaban." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY belum diatur di environment server." },
        { status: 500 }
      );
    }

    let image;
    try {
      image = await loadQuestionImage(raw.imageUrl);
    } catch (err) {
      // Don't judge a question that depends on an image the model can't see.
      return NextResponse.json({ error: err.message }, { status: 502 });
    }

    const modelName = process.env.GEMINI_MODEL || "gemini-3.6-flash";
    const ai = new GoogleGenAI({ apiKey });

    const optionsText =
      q.options.length > 0
        ? q.options.map((o) => `  ${o.id}. ${o.text}`).join("\n")
        : "  (tanpa pilihan — soal isian)";
    const typeLabel = { PG: "Pilihan Ganda", BS: "Benar/Salah", ISIAN: "Isian Singkat" }[q.type];

    const instruction = `Kamu adalah reviewer Quality Assurance (QA) untuk soal latihan anak SD berbahasa Indonesia. Periksa SATU soal di bawah ini terhadap daftar checklist, lalu nilai tiap butir dengan jujur dan konservatif: kalau kamu ragu atau tidak bisa memastikan sebuah butir terpenuhi, nilai GAGAL dan jelaskan keraguannya. Jangan meluluskan soal hanya karena sebagian besar butir sudah baik.

Konteks: mata pelajaran "${clean(body.subjectName, 200) || "-"}" untuk ${clean(body.gradeLabel, 50) || "kelas ini"}.${image ? " Gambar yang terlampir adalah bagian dari soal." : ""}

SOAL
Tipe: ${typeLabel}
Topik: ${q.topic || "-"}
Perkiraan kesulitan (dari pembuat soal): ${q.difficulty || "-"}
Pertanyaan: ${q.question}
Pilihan:
${optionsText}
Kunci jawaban: ${q.correct_answer_text}${q.type === "ISIAN" ? " (jika ada beberapa kata dipisah koma, itu adalah variasi jawaban yang sama-sama diterima)" : ""}

CHECKLIST (id — butir yang diperiksa)
${QUESTION_QA_CHECKLIST.map((item) => `- ${item.id} — ${item.label}`).join("\n")}

Catatan penilaian:
- "Hanya ada satu jawaban yang paling benar" dan "Materi dan jawaban benar secara faktual": cek sendiri kebenaran kunci jawaban; kalau kunci keliru atau ada pilihan lain yang juga benar, gagalkan.
- "Jawaban/penjelasan yang diberikan sudah diverifikasi": lulus hanya kalau kamu yakin kunci jawaban benar berdasarkan pengetahuan yang umum dan pasti.
- Untuk soal isian, gagalkan butir ambiguitas kalau jawaban benar bisa dituliskan dengan cara lain yang wajar tapi tidak tercantum di kunci.

Kembalikan SATU hasil untuk SETIAP id di checklist (tidak boleh ada yang terlewat atau ditambah). Isi "reason" dengan alasan singkat (1 kalimat, Bahasa Indonesia) HANYA untuk butir yang gagal; kosongkan untuk butir yang lulus. Isi "summary" dengan ringkasan 1–2 kalimat tentang kondisi soal ini. Ikuti skema JSON yang diberikan dengan tepat.`;

    const parts = [];
    if (image) parts.push({ inlineData: image });
    parts.push({ text: instruction });

    let response;
    try {
      response = await generateWithRetry(ai, {
        model: modelName,
        contents: parts,
        config: {
          responseMimeType: "application/json",
          responseSchema,
          temperature: 0.2,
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

    let parsed;
    try {
      parsed = JSON.parse(response.text);
    } catch {
      return NextResponse.json({ error: "Gagal membaca hasil AI. Coba lagi." }, { status: 502 });
    }

    const byId = new Map((Array.isArray(parsed.checks) ? parsed.checks : []).map((c) => [c?.id, c]));
    const missing = QUESTION_QA_CHECKLIST.filter((item) => !byId.has(item.id));
    if (missing.length > 0) {
      // An incomplete review must never turn into an approval.
      return NextResponse.json({ error: "Hasil AI tidak lengkap. Coba lagi." }, { status: 502 });
    }

    const structural = structuralFindings(q);
    const checks = {};
    const findings = [];
    for (const item of QUESTION_QA_CHECKLIST) {
      const result = byId.get(item.id);
      const structuralReason = structural[item.id];
      const pass = result.pass === true && !structuralReason;
      checks[item.id] = pass;
      if (!pass) {
        findings.push({
          id: item.id,
          reason: structuralReason || clean(result.reason, 300) || "AI menilai butir ini belum terpenuhi.",
        });
      }
    }

    return NextResponse.json({
      passed: findings.length === 0,
      checks,
      findings,
      summary: clean(parsed.summary, 500),
      model: modelName,
    });
  } catch (err) {
    console.error("qa-check error:", err);
    return NextResponse.json(
      { error: err.message || "Terjadi kesalahan saat memproses AI." },
      { status: 500 }
    );
  }
}
