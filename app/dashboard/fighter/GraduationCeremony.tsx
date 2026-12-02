"use client";

import { useEffect, useState } from "react";
import { PixelFighter } from "@/components/fighter/PixelFighter";
import type { FighterLook } from "@/lib/fighter/pixel-fighter";

type Props = {
  /** Id do grau atribuído: a cerimónia aparece uma vez por grau (fica marcado neste dispositivo). */
  id: string;
  gradeName: string;
  colors: string[];
  modalityName: string;
  /** Visual do Fighter já com a faixa/luva do grau novo. */
  look: FighterLook;
};

const CONFETTI = ["#fde047", "#f97316", "#22c55e", "#38bdf8", "#f472b6", "#ffffff"];

/** Cerimónia do grau novo: aparece na primeira visita ao Fighter depois de ser aprovado. */
export function GraduationCeremony({ id, gradeName, colors, modalityName, look }: Props) {
  const key = `fighter-ceremony:${id}`;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try { if (localStorage.getItem(key) !== "1") setOpen(true); } catch { /* sem armazenamento: não mostra */ }
  }, [key]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  const close = () => {
    setOpen(false);
    try { localStorage.setItem(key, "1"); } catch { /* opcional */ }
  };
  if (!open) return null;

  const band = colors.length > 0 ? colors : ["#e5e7eb"];
  return (
    <div className="ceremony" role="dialog" aria-modal="true" aria-labelledby="ceremony-title" onClick={close}>
      <style>{`
        .ceremony { position: fixed; inset: 0; z-index: 40000; display: flex; align-items: center; justify-content: center; padding: 16px; background: radial-gradient(circle at 50% 40%, #3b2a0acc, #05060af2 70%); }
        .ceremony-box { position: relative; width: min(420px, 100%); text-align: center; border: 2px solid #fde047; border-radius: 16px; background: #141821; padding: 24px 20px 20px; overflow: hidden; box-shadow: 0 0 40px #fde04755; animation: cerPop .5s cubic-bezier(.2,1.4,.4,1) both; }
        .ceremony-rays { position: absolute; inset: -50%; background: repeating-conic-gradient(#fde04714 0 10deg, transparent 10deg 20deg); animation: cerSpin 18s linear infinite; pointer-events: none; }
        .ceremony-fighter { position: relative; display: inline-block; animation: cerRise 1s .2s ease-out both; }
        .ceremony-band { display: flex; height: 14px; width: 160px; margin: 12px auto; border-radius: 4px; overflow: hidden; border: 2px solid #e8ebf2; animation: cerBand .6s .9s ease-out both; }
        .ceremony-band i { flex: 1; }
        .ceremony-c { position: absolute; top: -10px; width: 6px; height: 9px; animation: cerFall 2.6s linear infinite; }
        @keyframes cerPop { from { transform: scale(.6); opacity: 0; } }
        @keyframes cerSpin { to { transform: rotate(360deg); } }
        @keyframes cerRise { from { transform: translateY(30px); opacity: 0; } }
        @keyframes cerBand { from { transform: scaleX(0); } }
        @keyframes cerFall { to { transform: translateY(460px) rotate(540deg); } }
        @media (prefers-reduced-motion: reduce) { .ceremony-box, .ceremony-rays, .ceremony-fighter, .ceremony-band, .ceremony-c { animation: none; } .ceremony-c { display: none; } }
      `}</style>
      <div className="ceremony-box" onClick={(e) => e.stopPropagation()}>
        <div className="ceremony-rays" aria-hidden />
        {Array.from({ length: 18 }, (_, i) => (
          <span key={i} className="ceremony-c" aria-hidden style={{ left: `${(i * 53) % 100}%`, background: CONFETTI[i % CONFETTI.length], animationDelay: `${(i % 6) * 0.4}s` }} />
        ))}
        <p className="relative m-0 font-mono text-xs font-bold tracking-widest text-[#f97316]">{modalityName.toUpperCase()}</p>
        <h2 id="ceremony-title" className="relative m-0 mt-1 font-mono text-2xl font-bold text-[#fde047]">NOVO GRAU!</h2>
        <div className="ceremony-fighter mt-3">
          <PixelFighter look={look} scale={5} title="O teu Fighter com o grau novo" />
        </div>
        <div className="ceremony-band" aria-hidden>{band.map((c, i) => <i key={i} style={{ background: c }} />)}</div>
        <p className="relative m-0 text-lg font-bold text-[var(--text-primary,#e8ebf2)]">{gradeName}</p>
        <p className="relative mt-1 mb-4 text-sm text-[#8a93a8]">Parabéns! O teu Fighter já usa o grau novo.</p>
        <button type="button" onClick={close} className="relative rounded-lg border-0 bg-[#f97316] px-5 py-2.5 text-sm font-bold text-[#111] cursor-pointer">
          Continuar
        </button>
      </div>
    </div>
  );
}
