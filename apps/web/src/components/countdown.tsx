"use client";

import { useEffect, useState } from "react";
import { countdownText } from "@/lib/format";

/** mm:ss until `targetSec`, ticking every second; "settling…" once it has passed. */
export function Countdown({
  targetSec,
  className = "",
}: {
  targetSec: number;
  className?: string;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now() / 1000);
    const id = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(id);
  }, []);
  if (now === null) return <span className={className}>--:--</span>;
  return <span className={className}>{countdownText(targetSec, now)}</span>;
}
