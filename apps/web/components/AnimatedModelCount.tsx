"use client";

import { useEffect, useState } from "react";

interface AnimatedModelCountProps {
  target: number;
  durationMs?: number;
  suffix?: string;
  className?: string;
}

/**
 * Smooth ease-out counter that animates from 0 up to the live model count
 * after mount while rendering the exact server count during SSR.
 */
export function AnimatedModelCount({
  target,
  durationMs = 1300,
  suffix = "+",
  className = "",
}: AnimatedModelCountProps) {
  const safeTarget = Number.isFinite(target) && target > 0 ? Math.round(target) : 0;
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);

  useEffect(() => {
    if (safeTarget <= 0) {
      setDisplayValue(0);
      return;
    }

    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplayValue(safeTarget);
      return;
    }

    let frameId = 0;
    let startTs: number | null = null;

    setDisplayValue(0);

    const step = (now: number) => {
      if (startTs === null) startTs = now;
      const elapsed = now - startTs;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for a crisp deceleration into the final model count.
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(safeTarget * eased);
      setDisplayValue(next);
      if (progress < 1) {
        frameId = window.requestAnimationFrame(step);
      } else {
        setDisplayValue(safeTarget);
      }
    };

    frameId = window.requestAnimationFrame(step);
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [safeTarget, durationMs]);

  return (
    <span className={`tabular-nums ${className}`.trim()}>
      {displayValue.toLocaleString("en-US")}
      {suffix}
    </span>
  );
}
