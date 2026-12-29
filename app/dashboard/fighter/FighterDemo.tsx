"use client";

import { useEffect, useRef } from "react";
import { ArenaEngine } from "@/lib/fighter/arena/engine";
import { CPU_TIERS, cpuLook, type ArenaMoveName } from "@/lib/fighter/arena/config";
import { VectorAnimator } from "@/lib/fighter/arena/vector/animator";
import { drawVectorFighter, drawVectorShadow, vectorLook } from "@/lib/fighter/arena/vector/draw";
import type { FighterLook } from "@/lib/fighter/pixel-fighter";

const MOVES: ArenaMoveName[] = ["jab", "cross", "kickR", "jab", "kickF", "cross", "kickR"];

/** O lutador a treinar golpes no ar, para ver o estilo em movimento. */
export function FighterDemo({ look }: { look: FighterLook }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lookRef = useRef(vectorLook(look));
  useEffect(() => { lookRef.current = vectorLook(look); }, [look]);

  useEffect(() => {
    const cv = ref.current, c = cv?.getContext("2d");
    if (!cv || !c) return;
    const tier = CPU_TIERS[0], setup = { name: "", level: 1, look: cpuLook(tier), attrs: tier.attrs, special: tier.special };
    // No treino o adversário não ataca nem conta golpes.
    const e = new ArenaEngine(setup, { ...setup, ai: tier.ai }, {}, { training: true, advanced: true });
    e.phase = "fight";
    const me = new VectorAnimator("p"), foe = new VectorAnimator("c");
    let raf = 0, last = performance.now(), acc = 0, wait = 0, i = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      acc += Math.min(100, t - last); last = t;
      const n = Math.floor(acc / (1000 / 60)); acc -= n * (1000 / 60);
      if (!n) return;
      for (let k = 0; k < n; k++) {
        e.p.x = 200; e.c.x = 330; e.p.st = 100;
        if (e.p.state === "idle" && ++wait > 26) { wait = 0; e.press(MOVES[i++ % MOVES.length]); }
        e.step(); e.fx = []; e.shake = 0; e.hitStop = 0;
      }
      me.update(e.p, e.c, foe.rig, n); foe.update(e.c, e.p, me.rig, n);
      const k = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * k), h = Math.round(cv.clientHeight * k);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const z = Math.min(h / 178, w / 160);
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
      c.setTransform(z, 0, 0, z, w / 2 - (e.p.x + 12) * z, h - 14 * z);
      drawVectorShadow(c, me.rig, e.p.h);
      drawVectorFighter(c, me.rig, lookRef.current, e.p.x, "calm", e.frame);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="h-full w-full" role="img" aria-label="O teu Fighter a dar golpes" />;
}
