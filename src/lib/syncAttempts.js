"use client";

import { getQueuedAttempts, removeQueuedAttempt } from "@/lib/attemptQueue";
import { saveAttempt } from "@/lib/userProfile";

// Best-effort, safe to call as often as needed (idempotent per attempt id —
// see saveAttempt's comment). Each queued item is tried independently so one
// failure doesn't block the rest from syncing.
export async function flushQueuedAttempts(uid) {
  if (!uid) return;
  const queued = await getQueuedAttempts(uid);
  for (const item of queued) {
    try {
      await saveAttempt(uid, item.localId, item.payload, item.queuedAt);
      await removeQueuedAttempt(item.localId);
    } catch {
      // Still offline, or some other transient error — leave it queued,
      // the next flush (next app load, or the next `online` event) retries it.
    }
  }
}
