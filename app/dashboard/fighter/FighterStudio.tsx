"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { PixelFighter, FighterEmblem } from "@/components/fighter/PixelFighter";
import { emblemTag, getTrait, type UnlockContext } from "@/lib/fighter/catalog";
import { stylePrizes } from "@/lib/fighter/style";
import { buildFighterLook, type FighterAvatarState } from "@/lib/fighter/look";
import type { LevelInfo } from "@/lib/levels";
import type { FighterAttributes } from "@/lib/fighter/fighter-attributes.server";
import { InlineInfoTip } from "@/components/ui/InlineInfoTip";
import { ARENA_DAILY_SCORED_MATCHES } from "@/lib/fighter/arena/config";
import { saveFighterLook } from "./actions";
import { GraduationCeremony } from "./GraduationCeremony";
import { Wardrobe, type WardrobeState } from "./Wardrobe";
import { TechniqueBook } from "./TechniqueBook";
import type { RecentGraduation } from "@/lib/fighter/fighter.server";

const HOW_IT_WORKS = `O teu Fighter é o espelho do teu treino. Os atributos vêm das tuas avaliações de performance; o golpe especial é a técnica que o coach marca em ti; o coach também marca o teu físico (pernas fortes, ombros largos…) e a braçadeira tem as cores do teu grau. O armário é só visual: há peças abertas a todos e outras que se desbloqueiam a treinar. Na Arena ganhas Pontos de Arena (só nos primeiros ${ARENA_DAILY_SCORED_MATCHES} combates de cada dia), que não mexem no nível nem nos graus.`;

type Props = {
  name: string;
  schoolName: string | null;
  avatar: FighterAvatarState & { persisted: boolean };
  traits: string[];
  grade: { name: string | null; colors: string[] | null; modality: string | null };
  ctx: UnlockContext;
  level: LevelInfo;
  attributes: FighterAttributes | null;
  legend?: boolean;
  /** Grau atribuído há pouco: mostra a cerimónia (uma vez). */
  ceremony?: RecentGraduation | null;
  /** Torneios da Arena ganhos. */
  trophies?: number;
};

/** Ícone e efeito na Arena de cada atributo (o efeito aparece ao passar o rato / tocar e segurar). */
const ATTR: Record<string, { icon: string; fx: string }> = {
  tecnico: { icon: "🎯", fx: "Golpes mais fortes" },
  tatico: { icon: "🧠", fx: "Recuperas mais depressa depois de atacar" },
  fisico: { icon: "🔋", fx: "Mais energia" },
  mental: { icon: "🛡️", fx: "Aguentas mais com pouca vida" },
  teorico: { icon: "📜", fx: "Enches o ⚡ mais depressa" },
};

const card = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4";
const label = "text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]";
const stage = { background: "repeating-linear-gradient(0deg,#1a1f2b 0 8px,#171b26 8px 16px)" };

export function FighterStudio({ name, schoolName, avatar, traits, grade, ctx, level, attributes, legend = false, ceremony = null, trophies = 0 }: Props) {
  const initial = { skinTone: avatar.skinTone, hairStyle: avatar.hairStyle, hairColor: avatar.hairColor, style: avatar.style };
  const [state, setState] = useState<WardrobeState>(initial);
  const [saved, setSaved] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const look = useMemo(() => buildFighterLook(state, traits, grade.colors, { legend }), [state, traits, grade.colors, legend]);
  const dirty = JSON.stringify(state) !== JSON.stringify(saved);
  const prizes = stylePrizes(ctx);
  const traitDefs = traits.map(getTrait).filter((t): t is NonNullable<ReturnType<typeof getTrait>> => !!t);
  const pct = level.xpForNext > 0 ? Math.round((level.xpIntoLevel / level.xpForNext) * 100) : 100;

  function discard() {
    setState(saved); setMsg(null);
  }
  function save() {
    setMsg(null);
    startTransition(async () => {
      const res = await saveFighterLook(state);
      if (res.error) setMsg({ ok: false, text: res.error });
      else { setSaved(state); setMsg({ ok: true, text: "Gravado" }); }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {ceremony && (
        <GraduationCeremony
          id={ceremony.id}
          gradeName={ceremony.gradeName}
          colors={ceremony.colors}
          modalityName={ceremony.modalityName}
          look={buildFighterLook(state, traits, ceremony.colors.length > 0 ? ceremony.colors : grade.colors, { legend })}
        />
      )}
      {/* ---------- Topo: o lutador e as duas ações ---------- */}
      <section className={`${card} flex flex-col sm:flex-row items-center gap-5`} style={{ background: "linear-gradient(135deg,#2a1a0e,var(--surface) 55%)" }}>
        <div className="relative flex items-end justify-center rounded-[var(--radius-md)] border-2 border-[var(--border)] px-4 pt-2 shrink-0" style={stage}>
          <div className="absolute inset-x-0 bottom-0 h-[16%] bg-[#232a3a] border-t-2 border-[#333c52]" />
          <PixelFighter look={look} scale={8} title={`Fighter de ${name}`} className="relative" />
        </div>
        <div className="flex-1 min-w-0 w-full text-center sm:text-left">
          <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start">
            <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">{name}</h1>
            {legend && <span className="rounded-md border border-[#facc15] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#facc15]">⭐ LENDA</span>}
            {trophies > 0 && <span className="rounded-md border border-[#eab308] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#eab308]" title="Torneios da Arena ganhos">🏆 ×{trophies}</span>}
            <InlineInfoTip ariaLabel="Como funciona o Fighter" detail={HOW_IT_WORKS} />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            {[schoolName ?? "Kingdom Fight School", grade.modality, grade.name ? `Grau ${grade.name}` : null].filter(Boolean).join(" · ")}
          </p>

          <div className="mt-3 flex items-center gap-3">
            <span className="font-mono text-xs font-bold text-[#eab308] shrink-0">NÍVEL {level.level}</span>
            <div className="h-2.5 flex-1 rounded-full bg-[var(--bg-secondary)] overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso para o próximo nível">
              <div className="h-full" style={{ width: `${pct}%`, background: "linear-gradient(90deg,#f97316,#eab308)" }} />
            </div>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">{level.xp} XP · faltam {level.nextLevelAt - level.xp}</p>

          <div className="mt-4 flex flex-wrap gap-2 justify-center sm:justify-start">
            <Link href="/dashboard/fighter/arena" className="inline-flex items-center gap-2 rounded-[var(--radius-md)] bg-[#f97316] px-4 py-2.5 text-sm font-bold text-[#111] no-underline">
              🥊 Arena
            </Link>
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              aria-expanded={editing}
              className={`inline-flex items-center gap-2 rounded-[var(--radius-md)] border px-4 py-2.5 text-sm font-bold ${editing ? "border-[#f97316] text-[#f97316]" : "border-[var(--border)] text-[var(--text-primary)]"}`}
            >
              ✏️ Personalizar <span className="font-mono text-xs text-[var(--text-secondary)]">{prizes.open}/{prizes.total}</span>
            </button>
          </div>
        </div>
      </section>

      {/* ---------- Personalizar (aparência + armário), só quando aberto ---------- */}
      {editing && (
        <section className={card} aria-label="Personalizar o Fighter">
          <Wardrobe value={state} saved={saved} onChange={setState} ctx={ctx} traits={traits} bandColors={grade.colors} legend={legend} />

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
            {msg && <span className={`mr-auto text-sm ${msg.ok ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{msg.text}</span>}
            {!avatar.persisted && <span className="mr-auto text-xs text-[var(--text-secondary)]">Fighter em preparação.</span>}
            <button type="button" onClick={discard} disabled={!dirty || pending} className="rounded-[var(--radius-md)] border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] disabled:opacity-40">
              Descartar
            </button>
            <button type="button" onClick={save} disabled={!dirty || pending || !avatar.persisted} className="rounded-[var(--radius-md)] bg-[#f97316] px-5 py-2 text-sm font-bold text-[#111] disabled:opacity-40">
              {pending ? "A gravar…" : "Gravar"}
            </button>
          </div>
        </section>
      )}

      {/* ---------- Livro de técnicas (aulas → golpes) ---------- */}
      <TechniqueBook classes={ctx.totalClasses} legend={legend} />

      {/* ---------- Atributos e identidade ---------- */}
      <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
        <section className={card} aria-labelledby="attr-title">
          <div className="flex items-center gap-2 mb-3">
            <h2 id="attr-title" className={label}>Atributos</h2>
            <InlineInfoTip
              ariaLabel="Sobre os atributos"
              detail={`${legend ? "Lenda: sempre no máximo. " : attributes ? (attributes.physicalOnly ? "O Físico vem da tua avaliação física; o resto fica a 5 até teres avaliação de performance. " : "Vêm das tuas avaliações de performance. ") : "Ainda sem avaliação: na Arena lutas com 5 em tudo. "}Na Arena: Técnico dá golpes mais fortes; Tático, recuperação mais rápida; Físico, mais energia; Mental, aguentas mais com pouca vida; Teórico, enches o ⚡ mais depressa. A diferença máxima entre dois alunos é de 15 %.`}
            />
          </div>
          {attributes ? (
            <ul className="flex flex-col gap-2">
              {attributes.scores.map((sc) => {
                const a = ATTR[sc.id];
                const filled = Math.round(sc.value);
                return (
                  <li key={sc.id} className="grid grid-cols-[7.5rem_1fr_2.2rem] items-center gap-2 text-sm" title={a?.fx}>
                    <span className="text-[var(--text-primary)] truncate">{a?.icon} {sc.label}</span>
                    <span className="grid grid-cols-10 gap-[3px]" aria-hidden>
                      {Array.from({ length: 10 }, (_, i) => (
                        <span key={i} className="h-2.5 rounded-[1px]" style={{ background: i < filled ? (i >= 7 ? "#eab308" : "#f97316") : "var(--bg-secondary)" }} />
                      ))}
                    </span>
                    <span className="text-right font-mono text-xs font-bold text-[#eab308] tabular-nums">{sc.value.toFixed(1).replace(".", ",")}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">Sem avaliação ainda.</p>
          )}
        </section>

        <section className={`${card} flex flex-col gap-4`} aria-label="Identidade">
          <div className="flex items-center gap-3">
            <FighterEmblem code={avatar.signatureCode} size={44} className="rounded-md shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className={label}>A tua Marca</span>
                <InlineInfoTip ariaLabel="Sobre a Marca" detail="O teu emblema pixel: só tu o tens em toda a rede Kingdom Fight School, e é teu para sempre, mesmo que mudes o resto do visual." />
              </div>
              <div className="font-mono text-sm font-bold text-[var(--text-primary)]">{emblemTag(avatar.signatureCode)}</div>
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center gap-1.5">
              <span className={label}>Marcado pelo coach</span>
              <InlineInfoTip ariaLabel="Sobre o que o coach marca" detail="O coach marca a tua técnica de assinatura (vira o teu golpe especial na Arena) e o teu físico (o avatar muda). Não dá para escolher: vem do que ele vê no treino." />
            </div>
            {traitDefs.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {traitDefs.map((t) => (
                  <span key={t.code} className="rounded-full border border-[#eab308]/50 px-2.5 py-1 text-xs text-[#eab308]">
                    {t.kind === "TECNICA" ? "⚡" : "💪"} {t.title}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">Ainda nada.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
