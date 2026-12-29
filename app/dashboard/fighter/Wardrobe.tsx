"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PixelFighter } from "@/components/fighter/PixelFighter";
import { HAIR_COLORS, HAIR_STYLES, SKIN_TONES, isUnlocked, unlockLabel, type UnlockContext } from "@/lib/fighter/catalog";
import { buildFighterLook } from "@/lib/fighter/look";
import { STYLE_KEYS, STYLE_OPTIONS, type FighterStyle, type StyleKey, type StyleOption } from "@/lib/fighter/style";
import type { AvatarCrop } from "@/lib/fighter/arena/vector/svg";
import { FighterDemo } from "./FighterDemo";

export type WardrobeState = { skinTone: string; hairStyle: string; hairColor: string; style: FighterStyle };

type Field = StyleKey | "skinTone" | "hairStyle" | "hairColor";
type Row = { k: Field; label: string; crop?: AvatarCrop; when?: (s: WardrobeState) => boolean };
const pick = (k: Field, label: string, crop: AvatarCrop, when?: Row["when"]): Row => ({ k, label, crop, when });
const color = (k: Field, label: string, when?: Row["when"]): Row => ({ k, label, when });

const hasPrajied = (s: WardrobeState) => s.style.prajied !== "nada" && s.style.prajied !== "grau";
const hasTattoo = (s: WardrobeState) => [s.style.tattooArms, s.style.tattooChest, s.style.tattooLegs].includes("sim");
const TABS: { id: string; label: string; rows: Row[] }[] = [
  { id: "cara", label: "Cara e barba", rows: [
    color("skinTone", "Pele"), pick("beard", "Barba", "head"), color("beardColor", "Cor da barba", (s) => s.style.beard !== "nada"), pick("earring", "Brinco", "head"),
  ] },
  { id: "cabelo", label: "Cabelo e cabeça", rows: [
    pick("hairStyle", "Cabelo", "head"), color("hairColor", "Cor do cabelo", (s) => s.hairStyle !== "careca" || s.style.beard !== "nada"),
    pick("head", "Na cabeça", "head"), color("headColor", "Cor", (s) => s.style.head !== "nada"),
  ] },
  { id: "calcoes", label: "Calções", rows: [
    pick("pattern", "Padrão", "shorts"), color("shorts", "Cor principal"), color("patternColor", "Cor do padrão", (s) => s.style.pattern !== "liso"), color("trim", "Cintura e bainha"), pick("fringe", "Franja", "shorts"),
  ] },
  { id: "prajied", label: "Prajied e luvas", rows: [
    pick("prajied", "Prajied", "arms"), pick("prajiedBoth", "Braços", "full", hasPrajied), color("prajied1", "Cor principal", hasPrajied), color("prajied2", "Segunda cor", hasPrajied),
    color("gloves", "Luvas"), color("cuffs", "Punhos"), color("ankles", "Tornozeleiras"),
  ] },
  { id: "tatuagens", label: "Tatuagens", rows: [
    pick("tattooArms", "Braços", "arms"), pick("tattooChest", "Peito", "torso"), pick("tattooLegs", "Pernas", "full"),
    pick("tattooKind", "Desenho", "full", hasTattoo), color("tattooInk", "Tinta", hasTattoo),
  ] },
  { id: "corpo", label: "Corpo", rows: [
    pick("body", "Tronco", "torso"), color("bodyColor", "Cor", (s) => s.style.body !== "nu"), pick("neck", "Pescoço", "torso"), pick("aura", "Efeito", "full"),
  ] },
];

const optionsOf = (k: Field): readonly StyleOption[] => (k === "skinTone" ? SKIN_TONES : k === "hairStyle" ? HAIR_STYLES : k === "hairColor" ? HAIR_COLORS : STYLE_OPTIONS[k]);
const valueOf = (s: WardrobeState, k: Field): string => (k === "skinTone" || k === "hairStyle" || k === "hairColor" ? s[k] : s.style[k]);
const withValue = (s: WardrobeState, k: Field, v: string): WardrobeState =>
  k === "skinTone" || k === "hairStyle" || k === "hairColor" ? { ...s, [k]: v } : { ...s, style: { ...s.style, [k]: v } };

type Props = {
  value: WardrobeState;
  /** O que está gravado: continua disponível, mesmo que hoje a peça peça mais nível. */
  saved: WardrobeState;
  onChange: (next: WardrobeState) => void;
  ctx: UnlockContext;
  traits: string[];
  bandColors: string[] | null;
  legend: boolean;
};

/** Armário do Fighter: cara, cabelo, calções, prajied, tatuagens e corpo, com o lutador sempre à vista. */
export function Wardrobe({ value, saved, onChange, ctx, traits, bandColors, legend }: Props) {
  const [tab, setTab] = useState(TABS[0].id);
  const [fighting, setFighting] = useState(false);
  const rows = TABS.find((t) => t.id === tab)!.rows.filter((r) => !r.when || r.when(value));
  const lookOf = (s: WardrobeState) => buildFighterLook(s, traits, bandColors, { legend });
  const look = useMemo(() => buildFighterLook(value, traits, bandColors, { legend }), [value, traits, bandColors, legend]);
  const isOpen = (k: Field, o: StyleOption) => !o.unlock || valueOf(saved, k) === o.id || isUnlocked(o.unlock, ctx);

  /** Mistura ao calhas, só com o que já está aberto; a pele e o tronco ficam como estão. */
  function surprise() {
    const any = (k: Field) => { const list = optionsOf(k).filter((o) => isOpen(k, o)); return list[Math.floor(Math.random() * list.length)].id; };
    const style = { ...value.style };
    for (const k of STYLE_KEYS) if (k !== "body" && k !== "bodyColor") style[k] = any(k);
    for (const k of ["tattooArms", "tattooChest", "tattooLegs", "neck", "aura", "head"] as const) if (Math.random() < 0.55) style[k] = optionsOf(k)[0].id;
    onChange({ ...value, hairStyle: any("hairStyle"), hairColor: any("hairColor"), style });
  }

  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => { tabsRef.current?.querySelector<HTMLElement>("[aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [tab]);

  return (
    <div className="grid gap-4 md:grid-cols-[230px_1fr]">
      <div className="sticky top-2 z-10 self-start flex md:flex-col items-end md:items-stretch gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2">
        <div className="flex h-[150px] flex-1 md:h-[260px] md:flex-none items-end justify-center overflow-hidden rounded-[var(--radius-md)]" style={{ background: "radial-gradient(circle at 50% 45%,#5a4a7a,#171b26 70%)" }}>
          {fighting ? <FighterDemo look={look} /> : <PixelFighter look={look} relaxed className="h-full w-auto" title="O teu Fighter" />}
        </div>
        <div className="flex flex-col gap-2 md:flex-row">
          <button type="button" onClick={() => setFighting((v) => !v)} aria-pressed={fighting} className="flex-1 rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
            {fighting ? "Parar" : "Ver a lutar"}
          </button>
          <button type="button" onClick={surprise} className="flex-1 rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
            Ao calhas
          </button>
        </div>
      </div>

      <div className="min-w-0">
        <div ref={tabsRef} className="flex gap-1.5 overflow-x-auto pb-1 md:flex-wrap">
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-pressed={tab === t.id}
              className={`shrink-0 rounded-full border px-3 py-2 text-xs font-semibold ${tab === t.id ? "border-[#f97316] bg-[var(--bg-secondary)] text-[var(--text-primary)]" : "border-[var(--border)] text-[var(--text-secondary)]"}`}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-5">
          {rows.map((row) => (
            <div key={row.k}>
              <div className="mb-2 text-sm font-semibold text-[var(--text-primary)]">{row.label}</div>
              {row.crop ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                  {optionsOf(row.k).map((o) => {
                    const open = isOpen(row.k, o), on = valueOf(value, row.k) === o.id;
                    return (
                      <button key={o.id} type="button" disabled={!open} aria-pressed={on} onClick={() => onChange(withValue(value, row.k, o.id))}
                        className={`flex flex-col items-center rounded-[var(--radius-md)] border-2 p-1.5 text-xs leading-tight ${on ? "border-[#f97316] text-[var(--text-primary)]" : "border-[var(--border)] text-[var(--text-secondary)]"} ${open ? "" : "cursor-not-allowed opacity-60"}`}>
                        <span className="block w-full overflow-hidden rounded bg-[#3a3350]">
                          <PixelFighter look={lookOf(preview(value, row.k, o.id))} relaxed crop={row.crop} scale={3} title={o.label} className="mx-auto h-auto w-full max-w-[84px]" />
                        </span>
                        <span className="mt-1">{o.label}</span>
                        {!open && <span className="mt-0.5 text-[11px] text-[#f59e0b]">🔒 {unlockLabel(o.unlock!)}</span>}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {optionsOf(row.k).map((o) => {
                    const on = valueOf(value, row.k) === o.id;
                    return (
                      <button key={o.id} type="button" title={o.label} aria-label={o.label} aria-pressed={on} onClick={() => onChange(withValue(value, row.k, o.id))}
                        className={`h-10 rounded-md border-2 ${o.hex ? "w-10" : "px-3 text-xs text-[var(--text-primary)]"} ${on ? "border-[#f97316] ring-2 ring-[#f97316]/40" : "border-[var(--border)]"}`} style={o.hex ? { background: o.hex } : undefined}>
                        {o.hex ? null : o.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Miniatura de uma opção: tira o que a tapava (a camisola por cima da tatuagem, por exemplo). */
function preview(s: WardrobeState, k: Field, v: string): WardrobeState {
  const next = withValue(s, k, v);
  return k === "tattooChest" || k === "tattooKind" ? { ...next, style: { ...next.style, body: "nu" } } : next;
}
