"use client";

import { useEffect, useState } from "react";

/** mm:ss until `targetSec`, ticking every second. */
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
  const left = Math.max(0, Math.floor(targetSec - now));
  const text = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
  return <span className={className}>{text}</span>;
}
