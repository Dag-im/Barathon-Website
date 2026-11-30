"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Counts from 0 to the target when the figure scrolls into view (once). Respects prefers-reduced-motion: the final value
 * is shown at once. The server renders the final value, so the figure is correct without JavaScript.
 * Years (1900 to 2100) are not animated so that a year does not count up from zero.
 */
export function StatCounter({ value, prefix = "", suffix = "" }: { value: number; prefix?: string | null; suffix?: string | null }) {
  const isYear = value >= 1900 && value <= 2100;
  const [shown, setShown] = useState(value);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (isYear || !ref.current) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof IntersectionObserver === "undefined") return;
    let raf = 0;
    let started = false;
    const run = () => {
      const start = performance.now();
      const duration = 1400;
      setShown(0);
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setShown(Math.round(value * eased));
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !started) {
        started = true;
        run();
        io.disconnect();
      }
    }, { threshold: 0.4 });
    io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value, isYear]);

  const text = isYear ? String(value) : shown.toLocaleString("en-US");
  return (
    <span ref={ref} aria-label={`${prefix ?? ""}${value.toLocaleString("en-US")}${suffix ?? ""}`}>
      {prefix ?? ""}{text}{suffix ?? ""}
    </span>
  );
}
