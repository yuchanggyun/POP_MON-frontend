// app/(protected)/track/_components/useNowClock.ts
"use client";

import { useEffect, useState } from "react";

export function useNowClock(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);

  return now;
}
