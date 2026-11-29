"use client";

import { useState, useTransition } from "react";
import { PixelFighter, FighterEmblem } from "@/components/fighter/PixelFighter";
import { MAX_SIGNATURE_TECHNIQUES, TRAITS, emblemTag, type TraitKind } from "@/lib/fighter/catalog";
import { buildFighterLook, type FighterAvatarState } from "@/lib/fighter/look";
import { isLegend } from "@/lib/fighter/arena/config";
import { toggleFighterTrait } from "./actions";

type Props = {
  studentId: string;
  avatar: FighterAvatarState;
  initialCodes: string[];
  bandColors: string[] | null;
};

const SECTIONS: { kind: TraitKind; title: string; hint: string }[] = [
  {
    kind: "TECNICA",
    title: "Técnica de assinatura",
    hint: `O golpe que este aluno aplica melhor (máx. ${MAX_SIGNATURE_TECHNIQUES}). Aparece como título e com marcas de movimento no membro.`,
  },
  {
    kind: "MORFOLOGIA",
    title: "Físico",
    hint: "Características do corpo que o avatar herda (pernas, braços, ombros, altura).",
  },
];

export function CoachFighterTraits({ studentId, avatar, initialCodes, bandColors }: Props) {
  const [codes, setCodes] = useState<string[]>(initialCodes);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const look = buildFighterLook(avatar, codes, bandColors, { legend: isLegend(studentId) });

  function toggle(code: string) {
    const on = !codes.includes(code);
    setError(null);
    startTransition(async () => {
      const res = await toggleFighterTrait(studentId, code, on);
      if (res.error) setError(res.error);
      else if (res.codes) setCodes(res.codes);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 flex items-center gap-5">
        <div
          className="rounded-[var(--radius-md)] border-2 border-[var(--border)] px-3 pt-1 shrink-0"
          style={{ background: "repeating-linear-gradient(0deg,#1a1f2b 0 8px,#171b26 8px 16px)" }}
        >
          <PixelFighter look={look} scale={6} />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">Fighter do aluno</h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            O aluno escolhe a aparência e o equipamento. Aqui marcas o que vem do treino: o avatar herda-o e o aluno vê
            «Marcado pelo teu coach».
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <FighterEmblem code={avatar.signatureCode} size={22} className="rounded-sm" />
            Marca {emblemTag(avatar.signatureCode)}
          </div>
        </div>
      </section>

      {SECTIONS.map((s) => (
        <section key={s.kind} className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{s.title}</h3>
          <p className="text-xs text-[var(--text-secondary)] mb-3">{s.hint}</p>
          <div className="flex flex-wrap gap-2">
            {TRAITS.filter((t) => t.kind === s.kind).map((t) => {
              const on = codes.includes(t.code);
              return (
                <button
                  key={t.code}
                  type="button"
                  disabled={pending}
                  aria-pressed={on}
                  onClick={() => toggle(t.code)}
                  className={`rounded-full px-3 py-1.5 text-sm border transition-colors disabled:opacity-60 ${
                    on
                      ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                      : "border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {on ? "✓ " : ""}
                  {t.label}
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  );
}
