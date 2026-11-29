"use client";

import { auth } from "@/lib/firebase";

// Layer 2 of grading: asks the server to have Gemini double-check ISIAN
// answers the key-based grader (layer 1, src/lib/scoring.js) marked wrong —
// catching answers that are actually correct but phrased in a way the
// accepted-answer list didn't anticipate.
//
// Deliberately fails soft in every way: no connection, a slow/overloaded
// model, a malformed response, anything — all of it just resolves to an
// empty result, meaning "no upgrades, the key-based grade stands." Layer 1
// always works completely on its own; this only ever adds to it, never
// blocks or breaks it.
export async function verifyAnswersWithAI(items) {
  if (!items || items.length === 0) return [];
  if (typeof navigator !== "undefined" && navigator.onLine === false) return [];

  try {
    const user = auth.currentUser;
    if (!user) return [];

    const idToken = await user.getIdToken();
    const res = await fetch("/api/verify-answers", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.results) ? data.results : [];
  } catch {
    return [];
  }
}
