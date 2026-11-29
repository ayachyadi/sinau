import { SEVERITY_LABELS } from "@/lib/questionAudit.mjs";

const STYLES = {
  kritis: "bg-red-100 text-red-700",
  tinggi: "bg-orange-100 text-orange-700",
  sedang: "bg-amber-100 text-amber-800",
  rendah: "bg-neutral-100 text-neutral-600",
};

export default function AuditSeverityChip({ severity, prefix = "" }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STYLES[severity] || STYLES.rendah}`}>
      {prefix}
      {SEVERITY_LABELS[severity] || severity}
    </span>
  );
}
