"use client";

import { useEffect, useRef } from "react";
import type { FighterLook } from "@/lib/fighter/pixel-fighter";
import { drawVectorFighter, vectorLook } from "@/lib/fighter/arena/vector/draw";
import { GUARD, POSE_KEYS, VPOSES, solve, type Pose } from "@/lib/fighter/arena/vector/rig";

/** Um-dois e gancho, com pausa em guarda: [duração em ms, pose de chegada]. */
const COMBO: [number, Pose][] = [[650, GUARD], [90, VPOSES.jab0], [80, VPOSES.jab], [150, VPOSES.jab], [170, GUARD], [90, VPOSES.dir0], [90, VPOSES.dir], [190, VPOSES.dir], [230, GUARD], [110, VPOSES.hook0], [100, VPOSES.hook], [220, VPOSES.hook], [330, GUARD]];
const TOTAL = COMBO.reduce((t, [ms]) => t + ms, 0);

function poseAt(ms: number): Pose {
  let t = ms % TOTAL, from: Pose = GUARD;
  for (const [d, to] of COMBO) {
    if (t < d) {
      const k = t / d, e = k * k * (3 - 2 * k), p = { ...from };
      for (const key of POSE_KEYS) p[key] = from[key] + (to[key] - from[key]) * e;
      return p;
    }
    t -= d; from = to;
  }
  return GUARD;
}

/** O avatar do aluno a treinar sombra, com o mesmo desenho da Arena. Nos cartões do lado fica parado. */
export function RetroFighter({ look, className }: { look: FighterLook; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current, c = el?.getContext("2d");
    if (!el || !c) return;
    const body = vectorLook(look);
    const draw = (pose: Pose, t: number) => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, el.width, el.height);
      c.translate(420, 800);
      c.scale(5, 5);
      drawVectorFighter(c, solve(pose, 0, 1, "F"), body, 0, "calm", t);
    };
    const moves = el.closest("[data-main]") && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!moves) { draw(VPOSES.jab, 0); return; }
    const t0 = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const t = Math.max(0, now - t0);
      draw(poseAt(t), t / 1000);
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [look]);
  return <canvas ref={ref} width={900} height={860} className={className} aria-hidden />;
}
