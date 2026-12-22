"use client";

import { useEffect, useState, type ReactNode } from "react";

type Line = { who: string; text: string };

/**
 * Cena antes do combate: caixas de diálogo ao estilo dos jogos de luta antigos. Toca (ou Enter/Espaço)
 * para avançar; «Saltar» vai direto ao combate. Sem falas, mostra logo o combate.
 */
export function StoryCutscene({ lines, place, icon, children }: { lines: Line[]; place: string; icon: string; children: ReactNode }) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState("");
  const done = i >= lines.length;
  const line = lines[Math.min(i, lines.length - 1)];

  // Texto a aparecer letra a letra.
  useEffect(() => {
    if (done || !line) return;
    setShown("");
    let k = 0;
    const id = window.setInterval(() => { k += 2; setShown(line.text.slice(0, k)); if (k >= line.text.length) window.clearInterval(id); }, 24);
    return () => window.clearInterval(id);
  }, [i, done, line]);

  const next = () => { if (line && shown.length < line.text.length) setShown(line.text); else setI((v) => v + 1); };
  useEffect(() => {
    if (done) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); next(); } if (e.key === "Escape") setI(lines.length); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (done || lines.length === 0) return <>{children}</>;
  return (
    <section
      aria-label="Cena da história"
      className="relative mx-auto flex min-h-[min(70vh,520px)] max-w-[min(1040px,100%)] cursor-pointer select-none flex-col justify-end overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] p-4"
      style={{ background: "radial-gradient(ellipse at 50% 30%, #3b1d4f 0%, #0b0e14 70%)" }}
      onClick={next}
    >
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-[min(28vw,180px)] opacity-25" aria-hidden>{icon}</div>
      <p className="relative m-0 mb-2 text-center font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#eab308]">{place}</p>
      <div className="relative rounded-md border-2 border-white bg-black/80 p-4 font-mono text-[15px] leading-relaxed text-white" role="status" aria-live="polite">
        <b className="text-[#eab308]">{line.who.toUpperCase()}:</b> {shown}
        <div className="mt-2 flex items-center justify-between text-xs text-[#94a3b8]">
          <span>▸ toca para continuar · {i + 1}/{lines.length}</span>
          <button type="button" onClick={(e) => { e.stopPropagation(); setI(lines.length); }} className="min-h-[36px] cursor-pointer rounded border border-[#475569] bg-transparent px-3 text-xs font-bold text-white">
            Saltar
          </button>
        </div>
      </div>
    </section>
  );
}
