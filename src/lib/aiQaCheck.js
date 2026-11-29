// Client-side helpers for the "Cek QA dengan AI" button on each question.
// The AI call itself happens in /api/qa-check (server-only, role-checked);
// this file sends the question there and turns the answer into the `qa`
// object stored on the question document.

// Sends one question to the server for an AI review. Resolves with
// { passed, checks, findings, summary, model } or throws an Error whose
// message is safe to show to the admin.
export async function requestAiQaCheck({ user, question, subjectName, gradeLabel }) {
  const idToken = await user.getIdToken();
  const res = await fetch("/api/qa-check", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({
      subjectName,
      gradeLabel,
      question: {
        type: question.type,
        question: question.question,
        options: question.options || [],
        correct_answer: question.correct_answer,
        correct_answer_text: question.correct_answer_text,
        topic: question.topic,
        difficulty: question.difficulty,
        imageUrl: question.imageUrl || null,
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // A reply without a JSON `error` means the route itself didn't answer
    // (404 = route file missing / server not restarted, 500 = crashed before
    // responding), so show the status code to make that visible.
    throw new Error(data.error || `Gagal mengecek QA dengan AI (HTTP ${res.status}). Cek terminal server untuk detailnya.`);
  }
  return data;
}

// Builds the `qa` object for a question after an AI review. `timestamp` is
// serverTimestamp() when writing to Firestore and a plain Date when updating
// local state. A pass only approves the QA step — the question's own status
// (Draft/Direview/Aktif) is never changed here.
//
// Everything is set explicitly (the write is a merge, which would otherwise
// leave stale findings behind), and the person's own `notes` are kept.
export function buildAiQa(previousQa, result, { uid, timestamp }) {
  return {
    ...(previousQa || {}),
    status: result.passed ? "approved" : "needs_review",
    checks: result.checks,
    reviewedBy: null,
    reviewedAt: result.passed ? timestamp : null,
    reviewMethod: "ai",
    aiModel: result.model || null,
    aiCheckedAt: timestamp,
    aiCheckedBy: uid,
    aiSummary: result.summary || "",
    aiFindings: result.findings || [],
  };
}
