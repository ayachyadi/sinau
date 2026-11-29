"use client";

import { useEffect, useRef, useState } from "react";

// Counts down from `durationSeconds`. Calls onExpire once when it hits 0.
//
// Deliberately NOT a simple "subtract 1 each setInterval tick" countdown:
// browsers throttle (or fully suspend) setInterval in background tabs and
// sleeping devices, so ticks can arrive late, in bursts, or not at all. A
// counter that assumes each tick means "exactly one second passed" drifts —
// usually running slower than real time, which would hand out free extra
// seconds once the tab wakes back up.
//
// Instead, an absolute end timestamp (`endTimeRef`) is computed once up
// front, and every tick — plus every time the tab regains visibility —
// recomputes "how much wall-clock time is actually left" from that fixed
// target. However late or bunched-up the ticks are, the displayed time and
// the expiry moment stay accurate to the real clock.
export default function Timer({ durationSeconds, onExpire }) {
  const [remaining, setRemaining] = useState(durationSeconds);
  const endTimeRef = useRef(Date.now() + durationSeconds * 1000);
  const expiredRef = useRef(false);

  useEffect(() => {
    endTimeRef.current = Date.now() + durationSeconds * 1000;
    expiredRef.current = false;

    function tick() {
      const secondsLeft = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      setRemaining(secondsLeft);
      if (secondsLeft <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpire?.();
      }
    }

    tick(); // sync immediately, don't wait for the first interval tick
    const interval = setInterval(tick, 1000);

    // A backgrounded/suspended tab can miss ticks entirely for long stretches —
    // re-sync (and fire onExpire promptly if time is already up) the instant
    // the tab becomes visible again, instead of waiting for the next tick.
    function handleVisibility() {
      if (document.visibilityState === "visible") tick();
    }
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [durationSeconds]);

  const minutes = Math.floor(remaining / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (remaining % 60).toString().padStart(2, "0");
  const isLow = remaining <= 30;

  return (
    <span
      className={`rounded-full px-3 py-1 text-sm font-bold ${
        isLow ? "bg-red-100 text-red-600" : "bg-neutral-100 text-neutral-700"
      }`}
    >
      {minutes}:{seconds}
    </span>
  );
}
