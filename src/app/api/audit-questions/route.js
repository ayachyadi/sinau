import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { generateWithRetry, isRetryableError } from "@/lib/geminiRetry";
import { getCallerFromRequest } from "@/lib/firebaseAdmin";
import { canManageQuestionBank } from "@/lib/roles";
import { loadQuestionImage } from "@/lib/cloudinaryImage";
import { aiFindings, buildSolvePrompt, solveSchemaFor, sortFindings, staticFindings } from "@/lib/questionAudit.mjs";

// Server-only route: the Gemini API key never reaches the client.
export const runtime = "nodejs";
export const maxDuration = 60; // a batch runs its questions in parallel, ~a few seconds each

const VALID_TYPES = ["PG", "BS", "ISIAN"];
const MAX_BATCH = 6;
const MAX_TEXT = 2000;
const MAX_OPTIONS = 8;

function clean(value, max = MAX_TEXT) {
  return String(value ?? "").trim().slice(0, max);
}

function sanitizeQuestion(raw) {
  if (!raw || typeof raw !== "object" || !VALID_TYPES.includes(raw.type) || !clean(raw.question) || !clean(raw.id, 200)) {
    return null;
  }
  const q = {
    id: clean(raw.id, 200),
    type: raw.type,
    question: clean(raw.question),
    options: Array.isArray(raw.options)
      ? raw.options.slice(0, MAX_OPTIONS).map((o) => ({ id: clean(o?.id, 10), text: clean(o?.text, 500) }))
      : [],
    correct_answer: clean(raw.correct_answer, 500),
    correct_answer_text: clean(raw.correct_answer_text || raw.correct_answer, 500),
    imageUrl: raw.imageUrl ? String(raw.imageUrl) : null,
  };
  return q.correct_answer ? q : null;
}

// Audits one question: rule-based findings plus an AI "blind solve" (the model
// answers without seeing the key; see questionAudit.mjs). Never throws — a
// failure is reported per question so one bad question can't sink the batch.
async function auditOne(ai, modelName, q, ctx) {
  try {
    let image = null;
    try {
      image = await loadQuestionImage(q.imageUrl);
    } catch (err) {
      // Don't judge a question that depends on an image the model can't see.
      return { id: q.id, error: err.message };
    }

    const prompt = buildSolvePrompt(q, { ...ctx, hasImage: Boolean(image) });
    const parts = [];
    if (image) parts.push({ inlineData: image });
    parts.push({ text: prompt });

    let response;
    try {
      response = await generateWithRetry(ai, {
        model: modelName,
        contents: parts,
        config: { responseMimeType: "application/json", responseSchema: solveSchemaFor(q), temperature: 0 },
      });
    } catch (err) {
      if (isRetryableError(err)) {
        return { id: q.id, error: `Model AI (${modelName}) sedang sibuk di sisi Google. Coba lagi sebentar lagi.` };
      }
      throw err;
    }

    let solved;
    try {
      solved = JSON.parse(response.text);
    } catch {
      return { id: q.id, error: "Gagal membaca hasil AI." };
    }

    return { id: q.id, findings: sortFindings([...staticFindings(q), ...aiFindings(q, solved)]) };
  } catch (err) {
    console.error("audit-questions error:", err);
    return { id: q.id, error: err.message || "Terjadi kesalahan saat memproses AI." };
  }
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
    const rawQuestions = Array.isArray(body?.questions) ? body.questions : [];
    if (rawQuestions.length === 0 || rawQuestions.length > MAX_BATCH) {
      return NextResponse.json({ error: `Kirim 1–${MAX_BATCH} soal per permintaan.` }, { status: 400 });
    }
    const questions = rawQuestions.map(sanitizeQuestion);
    if (questions.some((q) => !q)) {
      return NextResponse.json({ error: "Data soal tidak valid." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY belum diatur di environment server." }, { status: 500 });
    }

    const modelName = process.env.GEMINI_MODEL || "gemini-3.6-flash";
    const ai = new GoogleGenAI({ apiKey });
    const ctx = { grade: clean(body.grade, 10) || "1", subjectName: clean(body.subjectName, 200) };

    const results = await Promise.all(questions.map((q) => auditOne(ai, modelName, q, ctx)));
    return NextResponse.json({ results, model: modelName });
  } catch (err) {
    console.error("audit-questions error:", err);
    return NextResponse.json({ error: err.message || "Terjadi kesalahan saat memproses AI." }, { status: 500 });
  }
}
