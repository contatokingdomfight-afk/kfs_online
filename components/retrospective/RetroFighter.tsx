"use client";

import { useEffect, useRef } from "react";
import type { FighterLook } from "@/lib/fighter/pixel-fighter";
import { drawVectorFighter, vectorLook } from "@/lib/fighter/arena/vector/draw";
import { VPOSES, solve } from "@/lib/fighter/arena/vector/rig";

/** O avatar do aluno a dar um direto, com o mesmo desenho da Arena. */
export function RetroFighter({ look, className }: { look: FighterLook; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 900, 860);
    c.translate(420, 800);
    c.scale(5, 5);
    drawVectorFighter(c, solve(VPOSES.jab, 0, 1, "F"), vectorLook(look), 0, "calm", 0);
  }, [look]);
  return <canvas ref={ref} width={900} height={860} className={className} aria-hidden />;
}
