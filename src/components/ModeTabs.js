"use client";

import { QUIZ_MODE_CONFIG } from "@/lib/quizModes";

// Segmented switch between Latihan / Asesmen (optionally "Semua").
export default function ModeTabs({ value, onChange, includeAll = false, includeReview = false }) {
  const options = [
    ...(includeAll ? [{ value: "all", label: "Semua" }] : []),
    { value: "practice", label: QUIZ_MODE_CONFIG.practice.label },
    { value: "assessment", label: QUIZ_MODE_CONFIG.assessment.label },
    ...(includeReview ? [{ value: "review", label: QUIZ_MODE_CONFIG.review.label }] : []),
  ];

  return (
    <div role="tablist" className="flex rounded-xl bg-neutral-100 p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              active ? "bg-white text-brand-700 shadow-sm" : "text-neutral-500"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
