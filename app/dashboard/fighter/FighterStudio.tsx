"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { PixelFighter, FighterEmblem } from "@/components/fighter/PixelFighter";
import {
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  WARDROBE,
  WARDROBE_SLOTS,
  emblemTag,
  getTrait,
  isUnlocked,
  unlockLabel,
  type Rarity,
  type UnlockContext,
  type WardrobeSlot,
} from "@/lib/fighter/catalog";
import { buildFighterLook, type FighterAvatarState } from "@/lib/fighter/look";
import type { LevelInfo } from "@/lib/levels";
import type { FighterAttributes } from "@/lib/fighter/fighter-attributes.server";
import { InlineInfoTip } from "@/components/ui/InlineInfoTip";
import { ARENA_DAILY_SCORED_MATCHES } from "@/lib/fighter/arena/config";
import { saveFighterLook } from "./actions";
import { GraduationCeremony } from "./GraduationCeremony";
import { TechniqueBook } from "./TechniqueBook";
import type { RecentGraduation } from "@/lib/fighter/fighter.server";

const HOW_IT_WORKS = `O teu Fighter é o espelho do teu treino. Os atributos vêm das tuas avaliações de performance; o golpe especial é a técnica que o coach marca em ti; o coach também marca o teu físico (pernas fortes, ombros largos…) e a braçadeira tem as cores do teu grau. O armário é só visual: as peças desbloqueiam-se a treinar. Na Arena ganhas Pontos de Arena (só nos primeiros ${ARENA_DAILY_SCORED_MATCHES} combates de cada dia), que não mexem no nível nem nos graus.`;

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

const RARITY_COLOR: Record<Rarity, string> = { comum: "#64748b", rara: "#3b82f6", epica: "#a855f7", lendaria: "#eab308" };

const card = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4";
const label = "text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]";
const stage = { background: "repeating-linear-gradient(0deg,#1a1f2b 0 8px,#171b26 8px 16px)" };

export function FighterStudio({ name, schoolName, avatar, traits, grade, ctx, level, attributes, legend = false, ceremony = null, trophies = 0 }: Props) {
  const initial = { skinTone: avatar.skinTone, hairStyle: avatar.hairStyle, hairColor: avatar.hairColor, equipped: avatar.equipped };
  const [skinTone, setSkinTone] = useState(avatar.skinTone);
  const [hairStyle, setHairStyle] = useState(avatar.hairStyle);
  const [hairColor, setHairColor] = useState(avatar.hairColor);
  const [equipped, setEquipped] = useState(avatar.equipped);
  const [saved, setSaved] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [slot, setSlot] = useState<WardrobeSlot | "aparencia">("aparencia");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const state = { skinTone, hairStyle, hairColor, equipped };
  const look = useMemo(
    () => buildFighterLook({ skinTone, hairStyle, hairColor, equipped }, traits, grade.colors, { legend }),
    [skinTone, hairStyle, hairColor, equipped, traits, grade.colors, legend]
  );
  const dirty = JSON.stringify(state) !== JSON.stringify(saved);
  const unlocked = WARDROBE.filter((i) => isUnlocked(i.unlock, ctx)).length;
  const traitDefs = traits.map(getTrait).filter((t): t is NonNullable<ReturnType<typeof getTrait>> => !!t);
  const pct = level.xpForNext > 0 ? Math.round((level.xpIntoLevel / level.xpForNext) * 100) : 100;

  function discard() {
    setSkinTone(saved.skinTone); setHairStyle(saved.hairStyle); setHairColor(saved.hairColor); setEquipped(saved.equipped); setMsg(null);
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
          look={buildFighterLook({ skinTone, hairStyle, hairColor, equipped }, traits, ceremony.colors.length > 0 ? ceremony.colors : grade.colors, { legend })}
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
              ✏️ Personalizar <span className="font-mono text-xs text-[var(--text-secondary)]">{unlocked}/{WARDROBE.length}</span>
            </button>
          </div>
        </div>
      </section>

      {/* ---------- Personalizar (aparência + armário), só quando aberto ---------- */}
      {editing && (
        <section className={card} aria-label="Personalizar o Fighter">
          <div className="flex flex-wrap items-center gap-1.5">
            {([{ id: "aparencia", label: "Aparência" }, ...WARDROBE_SLOTS] as { id: WardrobeSlot | "aparencia"; label: string }[]).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSlot(s.id)}
                aria-pressed={slot === s.id}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold border ${slot === s.id ? "border-[#f97316] text-[var(--text-primary)] bg-[var(--bg-secondary)]" : "border-[var(--border)] text-[var(--text-secondary)]"}`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="mt-4">
            {slot === "aparencia" ? (
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <div className={`${label} mb-2`}>Pele</div>
                  <div className="flex flex-wrap gap-2">
                    {SKIN_TONES.map((t) => (
                      <button key={t.id} type="button" title={t.label} aria-label={t.label} aria-pressed={skinTone === t.id} onClick={() => setSkinTone(t.id)}
                        className={`h-9 w-9 rounded-md border-2 ${skinTone === t.id ? "border-[#f97316]" : "border-transparent"}`} style={{ background: t.hex }} />
                    ))}
                  </div>
                </div>
                <div>
                  <div className={`${label} mb-2`}>Cabelo</div>
                  <div className="flex flex-wrap gap-1.5">
                    {HAIR_STYLES.map((h) => (
                      <button key={h.id} type="button" aria-pressed={hairStyle === h.id} onClick={() => setHairStyle(h.id)}
                        className={`rounded-full px-3 py-1.5 text-xs border ${hairStyle === h.id ? "border-[#f97316] text-[var(--text-primary)]" : "border-[var(--border)] text-[var(--text-secondary)]"}`}>
                        {h.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className={`${label} mb-2`}>Cor do cabelo</div>
                  <div className="flex flex-wrap gap-2">
                    {HAIR_COLORS.map((h) => (
                      <button key={h.id} type="button" title={h.label} aria-label={h.label} aria-pressed={hairColor === h.id} onClick={() => setHairColor(h.id)}
                        className={`h-9 w-9 rounded-md border-2 ${hairColor === h.id ? "border-[#f97316]" : "border-transparent"}`} style={{ background: h.hex }} />
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {WARDROBE.filter((i) => i.slot === slot).map((item) => {
                  const open = isUnlocked(item.unlock, ctx);
                  const on = equipped[item.slot] === item.id;
                  const preview = buildFighterLook({ skinTone, hairStyle, hairColor, equipped: { ...equipped, [item.slot]: item.id } }, traits, grade.colors, { legend });
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!open}
                      onClick={() => setEquipped((e) => ({ ...e, [item.slot]: item.id }))}
                      aria-pressed={on}
                      title={open ? item.label : `Desbloqueia com: ${unlockLabel(item.unlock)}`}
                      className={`relative flex flex-col items-center rounded-[var(--radius-md)] border p-1.5 text-[11px] leading-tight ${on ? "border-[#f97316] text-[var(--text-primary)]" : "border-[var(--border)] text-[var(--text-secondary)]"} ${open ? "" : "opacity-50 cursor-not-allowed"}`}
                      style={{ boxShadow: `inset 0 -3px 0 ${RARITY_COLOR[item.rarity]}` }}
                    >
                      {!open && <span className="absolute top-1 right-1.5 text-[10px]" aria-hidden>🔒</span>}
                      <PixelFighter look={preview} scale={2.5} />
                      <span className="mt-1">{item.label}</span>
                      {!open && <span className="text-[10px] text-[#f59e0b]">{unlockLabel(item.unlock)}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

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
              detail={`${legend ? "Lenda: sempre no máximo. " : attributes ? (attributes.physicalOnly ? "Vêm da tua avaliação física. " : "Vêm das tuas avaliações de performance. ") : "Ainda sem avaliação: na Arena lutas com 5 em tudo. "}Na Arena: Técnico dá golpes mais fortes; Tático, recuperação mais rápida; Físico, mais energia; Mental, aguentas mais com pouca vida; Teórico, enches o ⚡ mais depressa. A diferença máxima entre dois alunos é de 15 %.`}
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
