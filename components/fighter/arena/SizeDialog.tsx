"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { WEIGHT_KG, bodyOf, toCm } from "@/lib/fighter/arena/body";
import { drawVectorFighter } from "@/lib/fighter/arena/vector/draw";
import { GUARD, solve } from "@/lib/fighter/arena/vector/rig";
import type { BodyShape, FighterLook } from "@/lib/fighter/pixel-fighter";
import { bodyLook } from "./gesture-game";
import g from "./SizeDialog.module.css";

const num = (v: string) => Number(v.trim().replace(",", ".")) || 0;

/** Pede a altura e o peso que faltam na ficha, com o lutador a mudar de tamanho enquanto se escreve. */
export function SizeDialog({ look, onSave, onDone }: {
  look: FighterLook;
  onSave: (heightCm: number, weightKg: number) => Promise<{ error?: string; body?: BodyShape | null }>;
  /** Fechou: com o corpo novo, ou null se o aluno saltou. */
  onDone: (body: BodyShape | null) => void;
}) {
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const view = useRef<HTMLCanvasElement>(null);
  const cm = toCm(num(height)), kg = num(weight);

  useEffect(() => {
    const c = view.current?.getContext("2d");
    if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 200, 380);
    c.setTransform(2, 0, 0, 2, 100, 350); c.fillStyle = "#f97316"; c.fillRect(-45, 3, 90, 2);
    drawVectorFighter(c, solve(GUARD, 0, 1, "H"), bodyLook({ ...look, body: bodyOf(cm, kg), aura: null }), 0, "calm", 0);
  }, [look, cm, kg]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!cm) { setError("Escreve a altura em centímetros, por exemplo 168."); return; }
    if (kg < WEIGHT_KG.min || kg > WEIGHT_KG.max) { setError("Escreve o peso em quilos, por exemplo 62."); return; }
    setBusy(true); setError(null);
    const res = await onSave(cm, kg).catch(() => ({ error: "Não foi possível gravar. Tenta de novo.", body: null }));
    setBusy(false);
    if (res.error) setError(res.error); else onDone(res.body ?? bodyOf(cm, kg));
  }

  return (
    <div className={g.cover} role="dialog" aria-modal="true" aria-labelledby="size-title">
      <form className={g.box} onSubmit={submit}>
        <canvas ref={view} width={200} height={380} aria-hidden="true" />
        <div>
          <h2 id="size-title">Qual é o teu tamanho?</h2>
          <p>O teu lutador fica com a tua altura e o teu corpo. Guardamos na tua ficha e não mostramos os números a ninguém na Arena.</p>
          <div className={g.fields}>
            <label>Altura (cm)<input autoFocus inputMode="decimal" autoComplete="off" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="168" /></label>
            <label>Peso (kg)<input inputMode="decimal" autoComplete="off" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="62" /></label>
          </div>
          <p className={g.error} role="alert">{error}</p>
          <div className={g.row}>
            <button type="submit" className={g.primary} disabled={busy}>{busy ? "A guardar…" : "Guardar e lutar"}</button>
            <button type="button" disabled={busy} onClick={() => onDone(null)}>Agora não</button>
          </div>
        </div>
      </form>
    </div>
  );
}
