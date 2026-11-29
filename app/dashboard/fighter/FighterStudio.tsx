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
import { saveFighterLook } from "./actions";

/** O que cada eixo da avaliação vai dar ao lutador quando houver Arena. */
const ATTRIBUTE_EFFECT: Record<string, { icon: string; effect: string }> = {
  tecnico: { icon: "🎯", effect: "Golpes mais precisos e combos mais longos" },
  tatico: { icon: "🧠", effect: "Mais tempo para defender e contra-atacar" },
  fisico: { icon: "🔋", effect: "Mais energia e recupera mais depressa" },
  mental: { icon: "🛡️", effect: "Aguenta melhor o fim do combate" },
  teorico: { icon: "📜", effect: "Desbloqueia golpes especiais" },
};

function AttributesCard({ attributes }: { attributes: FighterAttributes | null }) {
  const box = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4";
  const title = "text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]";
  if (!attributes) {
    return (
      <section className={box}>
        <h3 className={`${title} mb-3`}>Atributos</h3>
        <p className="text-sm text-[var(--text-secondary)]">
          Ainda sem avaliação de performance. Quando o teu coach te avaliar, o teu Fighter ganha atributos.
        </p>
      </section>
    );
  }
  const date = attributes.lastEvaluationAt
    ? new Date(attributes.lastEvaluationAt).toLocaleDateString("pt-PT", { day: "numeric", month: "short" })
    : null;
  return (
    <section className={box}>
      <div className="flex items-baseline justify-between mb-3 gap-2">
        <h3 className={title}>Atributos</h3>
        <span className="text-[11px] text-[var(--text-secondary)]">
          {attributes.physicalOnly ? "da avaliação física" : date ? `avaliação de ${date}` : "da tua avaliação"}
        </span>
      </div>
      <ul className="flex flex-col gap-2.5">
        {attributes.scores.map((s) => {
          const fx = ATTRIBUTE_EFFECT[s.id];
          const filled = Math.round(s.value);
          return (
            <li key={s.id}>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[var(--text-primary)] font-semibold">
                  {fx?.icon} {s.label}
                </span>
                <span className="font-mono text-xs font-bold text-[#eab308]">{s.value.toFixed(1).replace(".", ",")}</span>
              </div>
              <div className="mt-1 grid grid-cols-10 gap-[3px]" aria-hidden>
                {Array.from({ length: 10 }, (_, i) => (
                  <span
                    key={i}
                    className="h-2.5"
                    style={{ background: i < filled ? (i >= 7 ? "#eab308" : "#f97316") : "var(--bg-secondary)" }}
                  />
                ))}
              </div>
              {fx && <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{fx.effect}</div>}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11px] text-[var(--text-secondary)]">
        Só o teu coach mexe nestes valores: treina e sê avaliado para o teu Fighter ficar mais forte. Na Arena (em breve)
        a diferença entre lutadores terá limites, para ser sempre justo.
      </p>
    </section>
  );
}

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
};

const RARITY_COLOR: Record<Rarity, string> = {
  comum: "#64748b",
  rara: "#3b82f6",
  epica: "#a855f7",
  lendaria: "#eab308",
};

const card = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4";
const h3 = "text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-3";

export function FighterStudio({ name, schoolName, avatar, traits, grade, ctx, level, attributes, legend = false }: Props) {
  const [skinTone, setSkinTone] = useState(avatar.skinTone);
  const [hairStyle, setHairStyle] = useState(avatar.hairStyle);
  const [hairColor, setHairColor] = useState(avatar.hairColor);
  const [equipped, setEquipped] = useState(avatar.equipped);
  const [slot, setSlot] = useState<WardrobeSlot>("luvas");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState({ skinTone: avatar.skinTone, hairStyle: avatar.hairStyle, hairColor: avatar.hairColor, equipped: avatar.equipped });
  const [pending, startTransition] = useTransition();

  const state = { skinTone, hairStyle, hairColor, equipped };
  const look = useMemo(
    () => buildFighterLook({ skinTone, hairStyle, hairColor, equipped }, traits, grade.colors, { legend }),
    [skinTone, hairStyle, hairColor, equipped, traits, grade.colors, legend]
  );
  const dirty = JSON.stringify(state) !== JSON.stringify(saved);

  const signatureTraits = traits.map(getTrait).filter((t) => t?.kind === "TECNICA");
  const morphTraits = traits.map(getTrait).filter((t) => t?.kind === "MORFOLOGIA");
  const unlockedCount = WARDROBE.filter((i) => isUnlocked(i.unlock, ctx)).length;
  const pct = level.xpForNext > 0 ? Math.round((level.xpIntoLevel / level.xpForNext) * 100) : 100;

  function save() {
    setMsg(null);
    startTransition(async () => {
      const res = await saveFighterLook(state);
      if (res.error) setMsg({ ok: false, text: res.error });
      else {
        setSaved(state);
        setMsg({ ok: true, text: "Fighter gravado." });
      }
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
      {/* Coluna principal */}
      <div className="flex flex-col gap-4 min-w-0">
        <section className={`${card} flex flex-col sm:flex-row items-center gap-5`}>
          <div
            className="relative flex items-end justify-center rounded-[var(--radius-md)] border-2 border-[var(--border)] px-4 pt-2 shrink-0"
            style={{ background: "repeating-linear-gradient(0deg,#1a1f2b 0 8px,#171b26 8px 16px)" }}
          >
            <div className="absolute inset-x-0 bottom-0 h-[16%] bg-[#232a3a] border-t-2 border-[#333c52]" />
            <PixelFighter look={look} scale={8} title={`Fighter de ${name}`} className="relative" />
          </div>
          <div className="flex-1 min-w-0 text-center sm:text-left w-full">
            <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">{name}</h1>
            {legend && (
              <div className="mt-1 inline-block rounded-md border border-[#facc15] px-2 py-0.5 font-mono text-xs font-bold text-[#facc15]">
                ⭐ LENDA DA ESCOLA · ATRIBUTOS NO MÁXIMO
              </div>
            )}
            <p className="text-sm text-[var(--text-secondary)]">
              {schoolName ?? "PM Team"}
              {grade.modality ? ` · ${grade.modality}` : ""}
            </p>
            <div className="mt-3 inline-flex items-center gap-2 rounded-md border border-[var(--border)] px-2.5 py-1 font-mono text-xs font-bold text-[#eab308]">
              NÍVEL {level.level}
            </div>
            <div className="mt-2 h-2.5 rounded-full border border-[var(--border)] bg-[var(--bg-secondary)] overflow-hidden">
              <div className="h-full" style={{ width: `${pct}%`, background: "linear-gradient(90deg,#f97316,#eab308)" }} />
            </div>
            <div className="mt-1 flex justify-between text-xs text-[var(--text-secondary)]">
              <span>{level.xp} XP</span>
              <span>
                faltam {level.nextLevelAt - level.xp} para o nível {level.level + 1}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5 justify-center sm:justify-start">
              <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
                {grade.name ? `Grau ${grade.name}` : "Sem graduação"}
              </span>
              {[...signatureTraits, ...morphTraits].map((t) => (
                <span key={t!.code} className="rounded-full border border-[#eab308]/50 px-2 py-0.5 text-xs text-[#eab308]">
                  {t!.title}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Armário */}
        <section className={card}>
          <div className="flex items-center justify-between mb-3">
            <h3 className={`${h3} mb-0`}>Armário</h3>
            <span className="text-xs text-[var(--text-secondary)]">
              {unlockedCount}/{WARDROBE.length} desbloqueadas
            </span>
          </div>
          <div className="flex gap-1.5 mb-3 overflow-x-auto">
            {WARDROBE_SLOTS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSlot(s.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                  slot === s.id
                    ? "border-[var(--primary)] text-[var(--text-primary)] bg-[var(--bg-secondary)]"
                    : "border-[var(--border)] text-[var(--text-secondary)]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {WARDROBE.filter((i) => i.slot === slot).map((item) => {
              const open = isUnlocked(item.unlock, ctx);
              const on = equipped[slot] === item.id;
              const preview = buildFighterLook(
                { skinTone, hairStyle, hairColor, equipped: { ...equipped, [slot]: item.id } },
                traits,
                grade.colors,
                { legend }
              );
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!open}
                  onClick={() => setEquipped((e) => ({ ...e, [slot]: item.id }))}
                  className={`relative flex flex-col items-center rounded-[var(--radius-md)] border p-1.5 text-[11px] leading-tight ${
                    on ? "border-[var(--primary)] text-[var(--text-primary)]" : "border-[var(--border)] text-[var(--text-secondary)]"
                  } ${open ? "" : "opacity-50 cursor-not-allowed"}`}
                  style={{ boxShadow: `inset 0 -3px 0 ${RARITY_COLOR[item.rarity]}` }}
                  aria-pressed={on}
                >
                  {!open && <span className="absolute top-1 right-1.5 text-[10px]">🔒</span>}
                  <PixelFighter look={preview} scale={2.5} />
                  <span className="mt-1">{item.label}</span>
                  {!open && <span className="text-[10px] text-[#f59e0b]">{unlockLabel(item.unlock)}</span>}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-[var(--text-secondary)]">
            Só cosméticos: desbloqueiam com o teu treino real e não dão vantagem nenhuma.
          </p>
        </section>
      </div>

      {/* Coluna lateral */}
      <div className="flex flex-col gap-4 min-w-0">
        <Link
          href="/dashboard/fighter/arena"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[#f97316] p-4 no-underline"
          style={{ background: "linear-gradient(120deg,#2a1a0e,#141821 70%)" }}
        >
          <span>
            <span className="block font-mono text-sm font-bold text-[#fde047]">🥊 ARENA</span>
            <span className="block text-xs text-[var(--text-secondary)] mt-1">Treina contra a CPU e desafia o Fighter dos teus colegas.</span>
          </span>
          <span className="rounded-[var(--radius-md)] bg-[#f97316] px-3 py-2 text-xs font-bold text-[#111]">Entrar</span>
        </Link>
        <AttributesCard attributes={attributes} />

        <section className={card}>
          <h3 className={h3}>A tua Marca</h3>
          <div className="flex items-center gap-4">
            <FighterEmblem code={avatar.signatureCode} size={64} className="rounded-md shrink-0" />
            <div>
              <div className="font-mono text-sm font-bold text-[var(--text-primary)]">{emblemTag(avatar.signatureCode)}</div>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Só tu tens esta Marca em toda a rede PM Team. É tua para sempre, mesmo que mudes o resto do visual.
              </p>
            </div>
          </div>
        </section>

        <section className={card}>
          <h3 className={h3}>Herdado do treino</h3>
          {signatureTraits.length === 0 && morphTraits.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              O teu coach pode marcar a tua técnica de assinatura (ex. teep) e o teu físico (ex. pernas fortes). O avatar
              herda-os automaticamente.
            </p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {signatureTraits.map((t) => (
                <li key={t!.code} className="flex justify-between gap-2">
                  <span className="text-[var(--text-primary)]">⚡ {t!.title}</span>
                  <span className="text-[var(--text-secondary)]">{t!.label}</span>
                </li>
              ))}
              {morphTraits.map((t) => (
                <li key={t!.code} className="flex justify-between gap-2">
                  <span className="text-[var(--text-primary)]">💪 {t!.title}</span>
                  <span className="text-[var(--text-secondary)]">Físico</span>
                </li>
              ))}
              <li className="text-xs text-[var(--text-secondary)]">Marcado pelo teu coach.</li>
            </ul>
          )}
          {grade.colors && (
            <p className="mt-3 text-xs text-[var(--text-secondary)]">A braçadeira tem as cores do teu grau real.</p>
          )}
        </section>

        <section className={card}>
          <h3 className={h3}>Personalizar</h3>
          <div className="text-xs text-[var(--text-secondary)] mb-1.5">Pele</div>
          <div className="flex flex-wrap gap-2 mb-3">
            {SKIN_TONES.map((s) => (
              <button
                key={s.id}
                type="button"
                title={s.label}
                aria-label={s.label}
                aria-pressed={skinTone === s.id}
                onClick={() => setSkinTone(s.id)}
                className={`h-8 w-8 rounded-md border-2 ${skinTone === s.id ? "border-[var(--primary)]" : "border-transparent"}`}
                style={{ background: s.hex }}
              />
            ))}
          </div>
          <div className="text-xs text-[var(--text-secondary)] mb-1.5">Cabelo</div>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {HAIR_STYLES.map((h) => (
              <button
                key={h.id}
                type="button"
                aria-pressed={hairStyle === h.id}
                onClick={() => setHairStyle(h.id)}
                className={`rounded-full px-3 py-1 text-xs border ${
                  hairStyle === h.id
                    ? "border-[var(--primary)] text-[var(--text-primary)]"
                    : "border-[var(--border)] text-[var(--text-secondary)]"
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
          <div className="text-xs text-[var(--text-secondary)] mb-1.5">Cor do cabelo</div>
          <div className="flex flex-wrap gap-2">
            {HAIR_COLORS.map((h) => (
              <button
                key={h.id}
                type="button"
                title={h.label}
                aria-label={h.label}
                aria-pressed={hairColor === h.id}
                onClick={() => setHairColor(h.id)}
                className={`h-8 w-8 rounded-md border-2 ${hairColor === h.id ? "border-[var(--primary)]" : "border-transparent"}`}
                style={{ background: h.hex }}
              />
            ))}
          </div>
        </section>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={!dirty || pending || !avatar.persisted}
            className="rounded-[var(--radius-md)] bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-40"
          >
            {pending ? "A gravar…" : "Gravar Fighter"}
          </button>
          {msg && <span className={`text-sm ${msg.ok ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{msg.text}</span>}
          {!avatar.persisted && <span className="text-xs text-[var(--text-secondary)]">Fighter em preparação.</span>}
        </div>
      </div>
    </div>
  );
}
