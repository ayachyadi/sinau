import AuditSeverityChip from "@/components/AuditSeverityChip";
import { SEVERITY_LABELS } from "@/lib/questionAudit.mjs";
import {
  QUESTION_TYPE_LABELS,
  QUESTION_QA_CHECKLIST,
  difficultyLabel,
  statusLabel,
  NEXT_STATUS,
  NEXT_STATUS_LABEL,
} from "@/lib/constants";

function statusBadgeClass(status) {
  if (status === "draft") return "bg-neutral-200 text-neutral-700";
  if (status === "reviewed") return "bg-spark/40 text-neutral-800";
  if (status === "archived") return "bg-red-100 text-red-600";
  return "bg-brand-100 text-brand-700"; // published (or missing = treated as published)
}

const QA_LABELS = Object.fromEntries(QUESTION_QA_CHECKLIST.map((item) => [item.id, item.label]));

export default function QuestionListItem({
  question,
  index,
  onEdit,
  onDelete,
  onStatusChange,
  onAiQaCheck,
  qaChecking = false,
  qaError = "",
}) {
  const status = question.status || "published";
  const nextStatus = NEXT_STATUS[status];
  const qaApproved = question.qa?.status === "approved";
  const aiFindings = !qaApproved && question.qa?.reviewMethod === "ai" ? question.qa?.aiFindings || [] : [];

  return (
    <div className="card flex items-start justify-between gap-3">
      <div className="flex min-w-0 gap-3">
        {question.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={question.imageUrl}
            alt=""
            className="h-14 w-14 shrink-0 rounded-lg object-cover"
          />
        )}
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
            Soal {index + 1} · {QUESTION_TYPE_LABELS[question.type] || question.type}
          </p>
          <p className="mt-1 truncate text-sm font-medium text-brand-900">{question.question}</p>
          <p className="mt-1 truncate text-xs text-neutral-500">
            Jawaban benar: {question.correct_answer_text || question.correct_answer}
          </p>
          <div className="mt-2 flex flex-wrap gap-1">
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusBadgeClass(status)}`}>
              {statusLabel(status)}
            </span>
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
              {difficultyLabel(question.difficulty)}
            </span>
            {question.topic && (
              <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
                {question.topic}
              </span>
            )}
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${question.qa?.status === "approved" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
              {question.qa?.status === "approved" ? "QA Lulus" : "QA Perlu Review"}
            </span>
            {question.audit?.status === "clean" && (
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-700">Audit: Aman</span>
            )}
            {question.audit?.status === "flagged" && <AuditSeverityChip severity={question.audit.severity} prefix="Ambigu: " />}
          </div>
          {question.audit?.status === "flagged" && (
            <details className="mt-2 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-900">
              <summary className="cursor-pointer font-semibold">Temuan audit ({question.audit.findings.length})</summary>
              <ul className="mt-1 flex flex-col gap-1.5">
                {question.audit.findings.map((f, i) => (
                  <li key={`${f.rule}-${i}`}>
                    <span className="font-semibold">{f.title}</span> ({SEVERITY_LABELS[f.severity]}). {f.message}
                    {f.suggestion && <span className="block text-brand-700">Usulan: {f.suggestion}</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {nextStatus && onStatusChange && (
              <button
                onClick={() => onStatusChange(nextStatus)}
                className="rounded-full bg-brand-500 px-3 py-1 text-[11px] font-semibold text-white"
              >
                {NEXT_STATUS_LABEL[status]}
              </button>
            )}
            {onAiQaCheck && (
              <button
                onClick={onAiQaCheck}
                disabled={qaApproved || qaChecking}
                title={qaApproved ? "Soal ini sudah lolos QA" : "Periksa soal ini dengan AI"}
                className="rounded-full border border-brand-500 px-3 py-1 text-[11px] font-semibold text-brand-600 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:text-neutral-400"
              >
                {qaChecking ? "Mengecek…" : qaApproved ? "Sudah Lolos QA" : "🤖 Cek QA dengan AI"}
              </button>
            )}
          </div>
          {qaError && <p className="mt-2 text-[11px] text-red-600">{qaError}</p>}
          {aiFindings.length > 0 && (
            <div className="mt-2 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">
              <p className="font-semibold">Hasil cek AI — perlu diperbaiki:</p>
              <ul className="mt-1 list-disc pl-4">
                {aiFindings.map((f) => (
                  <li key={f.id}>
                    <span className="font-medium">{QA_LABELS[f.id] || f.id}.</span> {f.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-1 text-xs font-semibold">
        <button onClick={onEdit} className="text-brand-600 underline">
          Edit
        </button>
        <button onClick={onDelete} className="text-red-500 underline">
          Hapus
        </button>
      </div>
    </div>
  );
}
