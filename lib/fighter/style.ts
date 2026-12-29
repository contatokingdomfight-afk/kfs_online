/**
 * Estilo do Fighter: tudo o que o aluno escolhe além da pele e do cabelo (barba, calções, prajied, tatuagens…).
 * Grava-se em "FighterAvatar"."equipped" → "estilo", só com ids deste ficheiro; quem ainda não gravou
 * fica com o estilo equivalente às peças do armário antigo. Sem dependências de servidor.
 */
import { HAIR_COLORS, getWardrobeItem, isUnlocked, type UnlockContext, type UnlockRule, type WardrobeSlot } from "./catalog";
import type { LookStyle } from "./pixel-fighter";

export type StyleOption = { id: string; label: string; hex?: string; unlock?: UnlockRule };

export const STYLE_COLORS = [
  { id: "preto", label: "Preto", hex: "#1c1917" },
  { id: "branco", label: "Branco", hex: "#f5f5f4" },
  { id: "cinza", label: "Cinzento", hex: "#8b93a1" },
  { id: "vermelho", label: "Vermelho", hex: "#dc2626" },
  { id: "laranja", label: "Laranja", hex: "#f97316" },
  { id: "amarelo", label: "Amarelo", hex: "#facc15" },
  { id: "verde", label: "Verde", hex: "#16a34a" },
  { id: "lima", label: "Lima", hex: "#a3e635" },
  { id: "turquesa", label: "Turquesa", hex: "#14b8a6" },
  { id: "ceu", label: "Azul-claro", hex: "#38bdf8" },
  { id: "azul", label: "Azul", hex: "#1d4ed8" },
  { id: "roxo", label: "Roxo", hex: "#7c3aed" },
  { id: "rosa", label: "Rosa", hex: "#ec4899" },
  { id: "dourado", label: "Dourado", hex: "#c99a1b" },
] as const satisfies readonly StyleOption[];

const COLORS: readonly StyleOption[] = STYLE_COLORS;
const YES_NO = (no: string, yes: string): StyleOption[] => [{ id: "nao", label: no }, { id: "sim", label: yes }];
const o = (id: string, label: string, unlock?: UnlockRule): StyleOption => ({ id, label, unlock });
const level = (min: number): UnlockRule => ({ kind: "level", min });
const classes = (min: number): UnlockRule => ({ kind: "classes", min });

/** Opções de cada campo. A primeira de cada lista não tem significado especial; a omissão está em DEFAULT_STYLE. */
export const STYLE_OPTIONS = {
  beard: [o("nada", "Sem barba"), o("rala", "Por fazer"), o("bigode", "Bigode"), o("cavanhaque", "Pera"), o("curta", "Curta"), o("cheia", "Cheia"), o("comprida", "Comprida"), o("tranca", "Com trança", classes(25))],
  beardColor: [o("igual", "Igual ao cabelo"), ...HAIR_COLORS],
  earring: [o("nada", "Sem brinco"), { id: "dourado", label: "Dourado", hex: "#facc15" }, { id: "prateado", label: "Prateado", hex: "#e5e7eb" }],
  head: [o("nada", "Nada"), o("bandana", "Bandana"), o("faixa", "Faixa", classes(10)), o("mongkol", "Mongkol", { kind: "grade" })],
  headColor: COLORS,
  pattern: [o("liso", "Lisos"), o("lateral", "Lista lateral"), o("riscas", "Riscas"), o("xadrez", "Xadrez"), o("estrelas", "Estrelas"), o("camuflado", "Camuflado"), o("degrade", "Degradê"), o("tropical", "Tropical"), o("raio", "Raio", level(5)), o("chamas", "Chamas", level(8)), o("tigre", "Tigre", level(12))],
  shorts: COLORS,
  patternColor: COLORS,
  trim: COLORS,
  fringe: YES_NO("Sem franja", "Com franja"),
  prajied: [o("grau", "Cores do meu grau"), o("nada", "Sem prajied"), o("simples", "Fita"), o("corda", "Corda"), o("pontas", "Pontas compridas")],
  prajiedBoth: YES_NO("Só num braço", "Nos dois"),
  prajied1: COLORS,
  prajied2: COLORS,
  gloves: COLORS,
  cuffs: COLORS,
  ankles: COLORS,
  tattooArms: YES_NO("Não", "Braços"),
  tattooChest: YES_NO("Não", "Peito"),
  tattooLegs: YES_NO("Não", "Pernas"),
  tattooKind: [o("faixas", "Faixas"), o("tribal", "Tribal"), o("linhas", "Linhas tailandesas")],
  tattooInk: [{ id: "preta", label: "Preta", hex: "#0b1220" }, { id: "azul", label: "Azul", hex: "#1e3a8a" }, { id: "vermelha", label: "Vermelha", hex: "#991b1b" }],
  body: [o("nu", "Sem camisola"), o("top", "Top"), o("camisola", "Camisola")],
  bodyColor: COLORS,
  neck: [o("nada", "Nada"), o("flores", "Colar de flores", { kind: "trophy" }), o("corrente", "Corrente", level(6))],
  aura: [o("nada", "Nenhum"), { id: "fogo", label: "Aura de fogo", hex: "#f97316", unlock: level(8) }, { id: "gelo", label: "Aura de gelo", hex: "#38bdf8", unlock: level(14) }, { id: "dourada", label: "Aura dourada", hex: "#facc15", unlock: level(20) }],
} satisfies Record<string, readonly StyleOption[]>;

export type StyleKey = keyof typeof STYLE_OPTIONS;
export type FighterStyle = Record<StyleKey, string>;
export const STYLE_KEYS = Object.keys(STYLE_OPTIONS) as StyleKey[];

export const DEFAULT_STYLE: FighterStyle = {
  beard: "nada", beardColor: "igual", earring: "nada", head: "nada", headColor: "vermelho",
  pattern: "liso", shorts: "azul", patternColor: "amarelo", trim: "amarelo", fringe: "nao",
  prajied: "grau", prajiedBoth: "sim", prajied1: "vermelho", prajied2: "amarelo",
  gloves: "vermelho", cuffs: "branco", ankles: "branco",
  tattooArms: "nao", tattooChest: "nao", tattooLegs: "nao", tattooKind: "faixas", tattooInk: "preta",
  body: "nu", bodyColor: "preto", neck: "nada", aura: "nada",
};

export const styleOption = (key: StyleKey, id: unknown): StyleOption | undefined => (STYLE_OPTIONS[key] as readonly StyleOption[]).find((x) => x.id === id);
const hexOf = (key: StyleKey, s: FighterStyle): string => styleOption(key, s[key])?.hex ?? "#1c1917";

/** Peças do armário antigo → estilo equivalente (quem já tinha escolhido fica igual). */
const LEGACY: Record<string, Partial<FighterStyle>> = {
  luvas_vermelhas: { gloves: "vermelho" }, luvas_azuis: { gloves: "azul" }, luvas_pretas: { gloves: "preto" }, luvas_brancas: { gloves: "branco" }, luvas_douradas: { gloves: "dourado" },
  calcoes_azuis: { shorts: "azul", trim: "amarelo" }, calcoes_vermelhos: { shorts: "vermelho", trim: "branco" }, calcoes_pretos: { shorts: "preto", trim: "laranja" },
  calcoes_sintra: { shorts: "verde", trim: "dourado" }, calcoes_dourados: { shorts: "dourado", trim: "preto" },
  cabeca_faixa: { head: "faixa", headColor: "vermelho" }, cabeca_mongkol: { head: "mongkol", headColor: "branco" },
  efeito_aura_laranja: { aura: "fogo" }, efeito_aura_dourada: { aura: "dourada" },
};

/** Estilo efetivo a partir do que está gravado; valores desconhecidos ficam na omissão. */
export function resolveStyle(raw: Record<string, unknown> | null | undefined, equipped: Record<WardrobeSlot, string>): FighterStyle {
  const out = { ...DEFAULT_STYLE };
  for (const id of Object.values(equipped)) if (getWardrobeItem(id)) Object.assign(out, LEGACY[id] ?? {});
  const saved = raw?.estilo;
  if (saved && typeof saved === "object") for (const k of STYLE_KEYS) { const v = styleOption(k, (saved as Record<string, unknown>)[k]); if (v) out[k] = v.id; }
  return out;
}

/** Primeira escolha que o aluno ainda não desbloqueou (null = pode gravar). O que já usava (`current`) fica sempre dele. */
export function lockedStyle(style: FighterStyle, ctx: UnlockContext, current?: FighterStyle): StyleOption | null {
  for (const k of STYLE_KEYS) { const v = styleOption(k, style[k]); if (v?.unlock && current?.[k] !== v.id && !isUnlocked(v.unlock, ctx)) return v; }
  return null;
}

/** Prémios do armário: quantos há e quantos o aluno já tem. */
export function stylePrizes(ctx: UnlockContext): { total: number; open: number } {
  const all = STYLE_KEYS.flatMap((k) => STYLE_OPTIONS[k] as readonly StyleOption[]).filter((x) => x.unlock);
  return { total: all.length, open: all.filter((x) => isUnlocked(x.unlock!, ctx)).length };
}

/** Estilo → cores e formas para o desenho. */
export function lookStyle(s: FighterStyle, hairColor: string): LookStyle {
  const on = (k: StyleKey) => s[k] === "sim";
  return {
    beard: s.beard === "nada" ? null : s.beard, beardColor: s.beardColor === "igual" ? hairColor : hexOf("beardColor", s),
    earring: s.earring === "nada" ? null : hexOf("earring", s),
    pattern: s.pattern, patternColor: hexOf("patternColor", s), fringe: on("fringe"),
    prajied: s.prajied === "grau" || s.prajied === "nada" ? null : s.prajied, prajied1: hexOf("prajied1", s), prajied2: hexOf("prajied2", s), prajiedBoth: on("prajiedBoth"),
    ankles: hexOf("ankles", s), cuffs: hexOf("cuffs", s),
    tattoo: { arms: on("tattooArms"), chest: on("tattooChest"), legs: on("tattooLegs"), kind: s.tattooKind, ink: hexOf("tattooInk", s) },
    neck: s.neck === "nada" ? null : s.neck, bandana: s.head === "bandana" ? hexOf("headColor", s) : null,
    top: s.body === "top" ? hexOf("bodyColor", s) : null, shirt: s.body === "camisola" ? hexOf("bodyColor", s) : null,
  };
}
export const styleHex = hexOf;
