// Client-side side of the "Audit Ambiguitas (AI)" feature on the admin subject
// page. The AI work happens in /api/audit-questions (server-only, role-checked);
// this file sends batches there, merges in the whole-subject checks, and hands
// each finished question to a `save` callback. The rules and result shape live
// in questionAudit.mjs.

import { buildAuditRecord, duplicateStemFindings } from "@/lib/questionAudit.mjs";

export const AUDIT_BATCH_SIZE = 4;

// Sends one batch of questions to the server. Resolves with
// { results: [{ id, findings } | { id, error }], model }. Throws an Error whose
// message is safe to show; `error.fatal` is true when retrying the remaining
// batches can't help (not signed in, no access, server not configured).
export async function requestAuditBatch({ user, grade, subjectName, questions }) {
  const idToken = await user.getIdToken();
  const res = await fetch("/api/audit-questions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({
      grade,
      subjectName,
      questions: questions.map((q) => ({
        id: q.id,
        type: q.type,
        question: q.question,
        options: q.options || [],
        correct_answer: q.correct_answer,
        correct_answer_text: q.correct_answer_text,
        imageUrl: q.imageUrl || null,
      })),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Gagal menjalankan audit AI (HTTP ${res.status}). Cek terminal server untuk detailnya.`);
    err.fatal = [401, 403, 404, 500].includes(res.status);
    throw err;
  }
  return data;
}

// Audits `targets` (a subset of `allQuestions`) batch by batch.
//
//   request(batch)              -> { results, model }          (see requestAuditBatch)
//   save(question, auditRecord) -> persists the result          (may throw)
//   onProgress({ done, total, failed })
//   isCancelled()               -> true to stop before the next batch
//
// A question that fails (AI busy, image missing, save error) is reported in
// `failures` and does not stop the others. Resolves with
// { done, failures, cancelled }.
export async function runAudit({
  targets,
  allQuestions,
  request,
  save,
  onProgress = () => {},
  isCancelled = () => false,
  batchSize = AUDIT_BATCH_SIZE,
}) {
  // Checks that need the whole subject (same wording twice) can't be done per question.
  const duplicates = duplicateStemFindings(allQuestions);
  const failures = [];
  let done = 0;
  let cancelled = false;

  for (let i = 0; i < targets.length; i += batchSize) {
    if (isCancelled()) {
      cancelled = true;
      break;
    }
    const batch = targets.slice(i, i + batchSize);

    let response;
    try {
      response = await request(batch);
    } catch (err) {
      if (err.fatal) {
        failures.push(...targets.slice(i).map((q) => ({ id: q.id, message: err.message })));
        break;
      }
      failures.push(...batch.map((q) => ({ id: q.id, message: err.message })));
      onProgress({ done, total: targets.length, failed: failures.length });
      continue;
    }

    const byId = new Map((response.results || []).map((r) => [r.id, r]));
    for (const q of batch) {
      const result = byId.get(q.id);
      if (!result || result.error) {
        failures.push({ id: q.id, message: result?.error || "AI tidak mengembalikan hasil untuk soal ini." });
        continue;
      }
      try {
        const findings = [...(result.findings || []), ...(duplicates.get(q.id) || [])];
        await save(q, buildAuditRecord(findings, { model: response.model }));
        done++;
      } catch (err) {
        failures.push({ id: q.id, message: `Gagal menyimpan hasil: ${err.message || err}` });
      }
    }
    onProgress({ done, total: targets.length, failed: failures.length });
  }

  return { done, failures, cancelled };
}
