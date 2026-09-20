"use client";

import { useEffect, useRef, useState } from "react";

// Counts down from `durationSeconds`. Calls onExpire once when it hits 0.
export default function Timer({ durationSeconds, onExpire }) {
  const [remaining, setRemaining] = useState(durationSeconds);
  const expiredRef = useRef(false);

  useEffect(() => {
    setRemaining(durationSeconds);
    expiredRef.current = false;
  }, [durationSeconds]);

  useEffect(() => {
    const interval = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (!expiredRef.current) {
            expiredRef.current = true;
            onExpire?.();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const minutes = Math.floor(remaining / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (remaining % 60).toString().padStart(2, "0");
  const isLow = remaining <= 30;

  return (
    <span
      className={`rounded-full px-3 py-1 text-sm font-bold ${
        isLow ? "bg-red-100 text-red-600" : "bg-brand-100 text-brand-700"
      }`}
    >
      {minutes}:{seconds}
    </span>
  );
}
