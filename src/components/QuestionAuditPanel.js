"use client";

import { useRef, useState } from "react";
import { serverTimestamp } from "firebase/firestore";
import { updateQuestion } from "@/lib/questionBank";
import { requestAuditBatch, runAudit } from "@/lib/auditQuestions";
import { QUESTION_TYPE_LABELS } from "@/lib/constants";
import { SEVERITIES, SEVERITY_LABELS, severityRank } from "@/lib/questionAudit.mjs";
import AuditSeverityChip from "@/components/AuditSeverityChip";

// Same numbering as the question list below (position in the subject).
function questionLabel(index) {
  return `Soal ${index + 1}`;
}

// "Audit Ambiguitas (AI)": checks every question of a subject for more than one
// correct answer / ambiguous wording (rules + an AI that solves each question
// without seeing the key — see src/lib/questionAudit.mjs). Each result is saved
// on the question (`question.audit`) as it arrives, so closing the panel or
// reloading the page loses nothing.
export default function QuestionAuditPanel({ grade, subjectId, subject, user, onAuditSaved, onEditQuestion, onClose }) {
  const questions = subject.questions || [];
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [failures, setFailures] = useState([]);
  const [notice, setNotice] = useState("");
  const [skipAudited, setSkipAudited] = useState(true);
  const cancelRef = useRef(false);

  const auditable = questions.filter((q) => q.status !== "archived");
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  let clean = 0;
  for (const q of auditable) {
    if (q.audit?.status === "flagged") counts[q.audit.severity] = (counts[q.audit.severity] || 0) + 1;
    else if (q.audit?.status === "clean") clean++;
  }
  const notAudited = auditable.filter((q) => !q.audit).length;
  const flagged = auditable
    .filter((q) => q.audit?.status === "flagged")
    .sort((a, b) => severityRank(a.audit.severity) - severityRank(b.audit.severity));

  async function handleRun() {
    const targets = auditable.filter((q) => !skipAudited || !q.audit);
    if (targets.length === 0) {
      setNotice("Semua soal sudah diaudit. Hilangkan centang \"Lewati soal yang sudah diaudit\" untuk mengaudit ulang.");
      return;
    }

    cancelRef.current = false;
    setRunning(true);
    setNotice("");
    setFailures([]);
    setProgress({ done: 0, total: targets.length });

    const result = await runAudit({
      targets,
      allQuestions: auditable,
      request: (batch) => requestAuditBatch({ user, grade, subjectName: subject.name, questions: batch }),
      save: async (q, record) => {
        await updateQuestion(grade, subjectId, q.id, {
          audit: { ...record, checkedAt: serverTimestamp(), checkedBy: user.uid },
        });
        onAuditSaved(q.id, { ...record, checkedAt: new Date(), checkedBy: user.uid });
      },
      onProgress: ({ done, total }) => setProgress({ done, total }),
      isCancelled: () => cancelRef.current,
    });

    setRunning(false);
    setFailures(result.failures);
    setNotice(
      result.cancelled
        ? `Dihentikan. ${result.done} soal selesai diaudit.`
        : `Selesai: ${result.done} dari ${targets.length} soal diaudit${result.failures.length ? `, ${result.failures.length} gagal` : ""}.`
    );
  }

  const failureLabel = (id) => {
    const index = questions.findIndex((q) => q.id === id);
    return index === -1 ? id : questionLabel(index);
  };

  return (
    <section className="card flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-brand-700">Audit Ambiguitas (AI)</h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            Mencari soal yang punya lebih dari satu jawaban benar atau redaksi yang ambigu. AI mengerjakan tiap soal tanpa
            melihat kunci, lalu dibandingkan dengan kunci yang tersimpan. Memakai kuota Gemini: satu panggilan per soal.
          </p>
        </div>
        <button className="text-xs text-neutral-400" onClick={onClose} disabled={running}>
          Tutup
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 text-[11px]">
        {SEVERITIES.map((s) => (
          <span key={s} className="flex items-center gap-1">
            <AuditSeverityChip severity={s} />
            <span className="text-neutral-500">{counts[s]}</span>
          </span>
        ))}
        <span className="rounded-full bg-green-100 px-2 py-0.5 font-semibold text-green-700">Aman {clean}</span>
        <span className="rounded-full bg-neutral-100 px-2 py-0.5 font-semibold text-neutral-500">Belum diaudit {notAudited}</span>
      </div>

      <label className="flex items-center gap-2 text-xs text-neutral-600">
        <input type="checkbox" checked={skipAudited} onChange={(e) => setSkipAudited(e.target.checked)} disabled={running} />
        Lewati soal yang sudah diaudit
      </label>

      {running ? (
        <div className="flex flex-col gap-2">
          <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
            <div
              className="h-full bg-brand-500 transition-all"
              style={{ width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <span>
              Memeriksa… {progress.done} dari {progress.total} soal
            </span>
            <button className="font-semibold text-red-600" onClick={() => (cancelRef.current = true)}>
              Hentikan
            </button>
          </div>
        </div>
      ) : (
        <button className="btn-primary" onClick={handleRun} disabled={auditable.length === 0}>
          {notAudited > 0 && skipAudited ? `Mulai Audit (${notAudited} soal)` : `Audit Semua Soal (${auditable.length})`}
        </button>
      )}

      {notice && <p className="text-xs text-neutral-600">{notice}</p>}

      {failures.length > 0 && (
        <div className="rounded-lg bg-red-50 p-2 text-[11px] text-red-700">
          <p className="font-semibold">Gagal diaudit (coba jalankan lagi):</p>
          <ul className="mt-1 list-disc pl-4">
            {failures.map((f) => (
              <li key={f.id}>
                {failureLabel(f.id)}: {f.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {flagged.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-bold text-neutral-700">Soal bermasalah ({flagged.length})</h3>
          {flagged.map((q) => (
            <div key={q.id} className="rounded-xl border border-brand-100 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 font-semibold text-neutral-800">
                  {questionLabel(questions.indexOf(q))} · {QUESTION_TYPE_LABELS[q.type] || q.type}
                  <AuditSeverityChip severity={q.audit.severity} />
                </p>
                <button className="rounded-full border border-brand-500 px-3 py-1 text-[11px] font-semibold text-brand-600" onClick={() => onEditQuestion(q)}>
                  Edit soal
                </button>
              </div>
              <p className="mt-1 text-neutral-700">{q.question}</p>
              <p className="mt-0.5 text-neutral-400">Kunci: {q.correct_answer_text || q.correct_answer}</p>
              <ul className="mt-2 flex flex-col gap-1.5">
                {q.audit.findings.map((f, i) => (
                  <li key={`${f.rule}-${i}`} className="rounded-lg bg-amber-50 p-2 text-amber-900">
                    <p className="font-semibold">
                      {f.title} <span className="font-normal text-amber-700">({SEVERITY_LABELS[f.severity]})</span>
                    </p>
                    <p>{f.message}</p>
                    {f.suggestion && <p className="mt-1 text-brand-700">Usulan: {f.suggestion}</p>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
