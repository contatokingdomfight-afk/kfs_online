/**
 * Livro de técnicas da Arena: treinar desbloqueia e melhora golpes.
 * Cada aula com presença conta; a cada CLASSES_PER_CARD aulas sai uma «carta» que desbloqueia
 * uma técnica (bronze) ou a sobe de nível (prata: +8% dano; ouro: +15% dano e sai mais depressa).
 * A ordem das cartas é fixa (igual para todos), por isso o progresso é fácil de explicar.
 */
import type { ArenaModality } from "./config";

/** Nome do golpe no motor (botões e golpes no ar). */
export type EngineTechKey = "jab" | "cross" | "kickF" | "kickR" | "sweep" | "jumpElbow" | "jumpKnee" | "jumpKick";

export type TechDef = {
  id: string;
  modality: ArenaModality;
  name: string;
  key: EngineTechKey;
  /** 0 = começa trancada (precisa da carta de bronze); 1 = já vem em bronze. */
  start: 0 | 1;
};

export const TECHNIQUES: TechDef[] = [
  { id: "mt_jab", modality: "muaythai", name: "Jab", key: "jab", start: 1 },
  { id: "mt_cross", modality: "muaythai", name: "Direto", key: "cross", start: 1 },
  { id: "mt_kickF", modality: "muaythai", name: "Chute de frente", key: "kickF", start: 1 },
  { id: "mt_kickR", modality: "muaythai", name: "Chute de trás", key: "kickR", start: 1 },
  { id: "mt_clinch", modality: "muaythai", name: "Agarrar (clinch ou queda)", key: "sweep", start: 1 },
  { id: "mt_jumpKnee", modality: "muaythai", name: "Joelhada voadora", key: "jumpKnee", start: 0 },
  { id: "mt_jumpElbow", modality: "muaythai", name: "Cotovelada voadora", key: "jumpElbow", start: 0 },
  { id: "mt_jumpKick", modality: "muaythai", name: "Chute voador", key: "jumpKick", start: 0 },
  { id: "bx_jab", modality: "boxe", name: "Jab", key: "jab", start: 1 },
  { id: "bx_cross", modality: "boxe", name: "Direto", key: "cross", start: 1 },
  { id: "bx_hook", modality: "boxe", name: "Gancho", key: "kickF", start: 1 },
  { id: "bx_upper", modality: "boxe", name: "Uppercut", key: "kickR", start: 0 },
  { id: "bj_grip", modality: "bjj", name: "Pegada", key: "jab", start: 1 },
  { id: "bj_push", modality: "bjj", name: "Empurrão", key: "cross", start: 1 },
  { id: "bj_takedown", modality: "bjj", name: "Queda", key: "kickF", start: 1 },
  { id: "bj_sweep", modality: "bjj", name: "Raspagem", key: "kickR", start: 1 },
  { id: "bj_throw", modality: "bjj", name: "Projeção", key: "sweep", start: 0 },
];

export type TechLevel = 0 | 1 | 2 | 3;
export type TechLevels = Record<string, TechLevel>;
export const TECH_LEVEL_NAME: Record<TechLevel, string> = { 0: "Trancada", 1: "Bronze", 2: "Prata", 3: "Ouro" };
export const TECH_LEVEL_COLOR: Record<TechLevel, string> = { 0: "#475569", 1: "#cd7f32", 2: "#cbd5e1", 3: "#fde047" };

/** Aulas por carta. */
export const CLASSES_PER_CARD = 3;

/** Ordem das cartas: desbloqueios intercalados com pratas; depois os ouros. */
export const CARD_ORDER: { id: string; level: TechLevel }[] = (() => {
  const unlocks = ["mt_jumpKnee", "bx_upper", "mt_jumpElbow", "bj_throw", "mt_jumpKick"];
  const all = TECHNIQUES.map((t) => t.id);
  const out: { id: string; level: TechLevel }[] = [];
  const silver = [...all];
  for (const u of unlocks) {
    out.push({ id: u, level: 1 });
    out.push(...silver.splice(0, 2).map((id) => ({ id, level: 2 as TechLevel })));
  }
  out.push(...silver.map((id) => ({ id, level: 2 as TechLevel })));
  out.push(...all.map((id) => ({ id, level: 3 as TechLevel })));
  return out;
})();

/** Níveis de todas as técnicas para quem já fez `classes` aulas (Lendas: tudo em ouro). */
export function techLevelsFromClasses(classes: number, opts: { legend?: boolean } = {}): TechLevels {
  const out: TechLevels = {};
  for (const t of TECHNIQUES) out[t.id] = opts.legend ? 3 : t.start;
  if (opts.legend) return out;
  const cards = Math.min(CARD_ORDER.length, Math.floor(Math.max(0, classes) / CLASSES_PER_CARD));
  for (let i = 0; i < cards; i++) {
    const c = CARD_ORDER[i];
    if (c.level > out[c.id]) out[c.id] = c.level;
  }
  return out;
}

/** Próxima carta e quantas aulas faltam (null = livro completo). */
export function nextCard(classes: number): { id: string; level: TechLevel; name: string; classesLeft: number } | null {
  const i = Math.floor(Math.max(0, classes) / CLASSES_PER_CARD);
  const c = CARD_ORDER[i];
  if (!c) return null;
  const t = TECHNIQUES.find((x) => x.id === c.id)!;
  return { ...c, name: `${t.name} (${MODALITY_SHORT[t.modality]})`, classesLeft: (i + 1) * CLASSES_PER_CARD - classes };
}

export const MODALITY_SHORT: Record<ArenaModality, string> = { muaythai: "Muay Thai", boxe: "Boxe", bjj: "Jiu-Jitsu" };

/** Níveis por golpe do motor, para a modalidade com que se luta (sem livro = tudo em bronze). */
export function engineTechLevels(levels: TechLevels | undefined, modality: ArenaModality): Partial<Record<EngineTechKey, TechLevel>> {
  if (!levels) return {};
  const out: Partial<Record<EngineTechKey, TechLevel>> = {};
  for (const t of TECHNIQUES) if (t.modality === modality) out[t.key] = levels[t.id] ?? t.start;
  return out;
}
