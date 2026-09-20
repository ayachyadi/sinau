"use client";

import Link from "next/link";

// Simple, consistent back-navigation control used across inner pages.
// `href` is explicit (rather than router.back()) so it always lands on the
// correct logical parent page regardless of how the user arrived.
export default function BackButton({ href, label = "Kembali", onClick }) {
  const content = (
    <>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M15 18l-6-6 6-6"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {label}
    </>
  );

  const className = "inline-flex items-center gap-1 text-sm font-semibold text-brand-600";

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {content}
      </button>
    );
  }

  return (
    <Link href={href} className={className}>
      {content}
    </Link>
  );
}
