"use client";

import { useState } from "react";
import { InlineInfoTip } from "@/components/ui/InlineInfoTip";
import {
  CARD_ORDER,
  CLASSES_PER_CARD,
  MODALITY_SHORT,
  TECHNIQUES,
  TECH_LEVEL_COLOR,
  TECH_LEVEL_NAME,
  nextCard,
  techLevelsFromClasses,
  type TechLevel,
} from "@/lib/fighter/arena/techniques";
import type { ArenaModality } from "@/lib/fighter/arena/config";

const card = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4";
const MODS: ArenaModality[] = ["muaythai", "boxe", "bjj"];

/** Livro de técnicas: cada {CLASSES_PER_CARD} aulas dão uma carta (desbloqueia ou sobe de nível um golpe). */
export function TechniqueBook({ classes, legend }: { classes: number; legend: boolean }) {
  const [mod, setMod] = useState<ArenaModality>("muaythai");
  const levels = techLevelsFromClasses(classes, { legend });
  const next = legend ? null : nextCard(classes);
  const cards = legend ? CARD_ORDER.length : Math.min(CARD_ORDER.length, Math.floor(classes / CLASSES_PER_CARD));
  const sinceLast = classes % CLASSES_PER_CARD;

  return (
    <section className={card} aria-labelledby="tech-book">
      <div className="flex items-center gap-2">
        <h2 id="tech-book" className="m-0 text-base font-bold text-[var(--text-primary)]">Livro de técnicas</h2>
        <InlineInfoTip
          ariaLabel="Como funciona o livro de técnicas"
          detail={`Cada ${CLASSES_PER_CARD} aulas com presença dão uma carta: desbloqueia um golpe (bronze) ou sobe-o de nível. Prata dá +8% de dano; ouro dá +15% e o golpe sai mais depressa. Vale na Arena.`}
        />
        <span className="ml-auto font-mono text-xs text-[var(--text-secondary)] tabular-nums">{cards}/{CARD_ORDER.length} cartas</span>
      </div>

      {next ? (
        <div className="mt-3 rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-2">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-[var(--text-secondary)]">Próxima carta: <b className="text-[var(--text-primary)]">{next.name}</b> · <span style={{ color: TECH_LEVEL_COLOR[next.level] }}>{TECH_LEVEL_NAME[next.level]}</span></span>
            <span className="shrink-0 font-mono text-xs text-[var(--text-secondary)]">faltam {next.classesLeft} {next.classesLeft === 1 ? "aula" : "aulas"}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--border)]" role="progressbar" aria-valuemin={0} aria-valuemax={CLASSES_PER_CARD} aria-valuenow={sinceLast} aria-label="Progresso para a próxima carta">
            <div className="h-full bg-[#f97316]" style={{ width: `${(sinceLast / CLASSES_PER_CARD) * 100}%` }} />
          </div>
        </div>
      ) : (
        <p className="mt-3 mb-0 text-sm text-[#fde047]">⭐ Livro completo: todas as técnicas em ouro.</p>
      )}

      <div className="mt-3 flex gap-1.5" role="tablist" aria-label="Modalidade">
        {MODS.map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mod === m} onClick={() => setMod(m)}
            className={`rounded-full border px-3 py-1 text-xs font-bold cursor-pointer ${mod === m ? "border-[#f97316] bg-[#f9731622] text-[var(--text-primary)]" : "border-[var(--border)] bg-transparent text-[var(--text-secondary)]"}`}>
            {MODALITY_SHORT[m]}
          </button>
        ))}
      </div>
      <ul className="mt-3 mb-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
        {TECHNIQUES.filter((t) => t.modality === mod).map((t) => {
          const lv = (levels[t.id] ?? t.start) as TechLevel;
          return (
            <li key={t.id} className="rounded-[var(--radius-md)] border-2 px-2.5 py-2" style={{ borderColor: TECH_LEVEL_COLOR[lv], opacity: lv === 0 ? 0.6 : 1 }}>
              <div className="text-sm font-bold text-[var(--text-primary)]">{lv === 0 ? "🔒 " : ""}{t.name}</div>
              <div className="mt-1 flex items-center gap-1" aria-label={TECH_LEVEL_NAME[lv]}>
                {[1, 2, 3].map((n) => (
                  <span key={n} className="h-1.5 flex-1 rounded-full" style={{ background: lv >= n ? TECH_LEVEL_COLOR[n as TechLevel] : "var(--border)" }} />
                ))}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-secondary)]">{TECH_LEVEL_NAME[lv]}</div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
