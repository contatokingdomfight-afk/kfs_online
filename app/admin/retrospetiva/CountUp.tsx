"use client";

import { useEffect, useRef } from "react";

const format = (v: number, decimals: number) => v.toFixed(decimals).replace(".", ",").replace(/\B(?=(\d{3})+$)/g, "\u00a0");

/** Número que conta até ao valor quando aparece no ecrã. Sem JavaScript, mostra logo o valor. */
export function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const final = format(value, decimals);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      raf = requestAnimationFrame(function tick(now) {
        const k = Math.max(0, Math.min(1, (now - t0) / 1200));
        el.textContent = format(k < 1 ? value * (1 - (1 - k) ** 3) : value, decimals);
        if (k < 1) raf = requestAnimationFrame(tick);
      });
    });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); el.textContent = final; };
  }, [value, decimals, final]);
  return <span ref={ref}>{final}</span>;
}
