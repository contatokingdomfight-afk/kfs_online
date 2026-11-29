/**
 * Regras da Arena partilhadas por cliente e servidor: escada da CPU, golpe especial e Pontos de Arena.
 * A Arena nunca dá XP oficial, graus nem atributos.
 */
import { TRAITS, getTrait } from "../catalog";
import type { FighterLook } from "../pixel-fighter";

export type ArenaMoveName = "jab" | "cross" | "kickF" | "kickR" | "special";

/** Golpe especial do lutador (sai da técnica de assinatura marcada pelo coach). */
export type ArenaSpecial = { label: string; word: string; pose: "teep" | "kickR" | "kickF" | "cross" };

/** Comportamento da CPU: reação (frames), defesa (0–1), agressividade (0–1) e preferência socos/chutes. */
export type ArenaAiProfile = { react: number; block: number; aggr: number; kickBias: number; combo: number };

/** Atributos 0–10 (eixos gerais da avaliação de performance). */
export type ArenaAttributes = { tecnico: number; tatico: number; fisico: number; mental: number; teorico: number };

export type ArenaFighterSetup = {
  name: string;
  level: number | null;
  look: FighterLook;
  attrs: ArenaAttributes;
  special: ArenaSpecial;
  /** Lenda da escola: atributos no máximo e bónus acima do limite normal (ver LEGEND_BONUS). */
  legend?: boolean;
};

// ---------------------------------------------------------------- Lendas

/**
 * Lendas da escola (pedido do Oséias, 2026-11-29): Icaro, Oséias e a conta Kingdom Fight são sempre os Fighters mais fortes.
 * É público: aparece no avatar («LENDA»), na lista de Desafios e na explicação do jogo.
 */
export const LEGEND_STUDENT_IDS: ReadonlySet<string> = new Set([
  "76134ae9-e7b8-46fc-8385-a67abdc4f6ec", // Icaro Bueno
  "5eb4fad6-cfab-407b-8d5f-5f7912d52e31", // Oséias Beu
  "7b553d50-9bb1-4684-b221-3946c59b12f0", // Kingdom Fight (conta da escola)
]);
export const isLegend = (studentId: string | null | undefined) => !!studentId && LEGEND_STUDENT_IDS.has(studentId);
/** Bónus das Lendas em todos os atributos (o máximo de um aluno é +15 %). */
export const LEGEND_BONUS = 0.25;
export const LEGEND_ATTRS: ArenaAttributes = { tecnico: 10, tatico: 10, fisico: 10, mental: 10, teorico: 10 };
/** Uma Lenda controlada pela CPU luta como o Mestre, ou melhor. */
export const LEGEND_AI: ArenaAiProfile = { react: 9, block: 0.68, aggr: 0.78, kickBias: 0.5, combo: 0.65 };

export type CpuTier = {
  tier: number;
  name: string;
  style: string;
  attrs: ArenaAttributes;
  ai: ArenaAiProfile;
  special: ArenaSpecial;
  colors: { skin: string; hair: string; gloves: string; shorts: string; trim: string };
  morph: FighterLook["morph"];
};

const flat = (v: number): ArenaAttributes => ({ tecnico: v, tatico: v, fisico: v, mental: v, teorico: v });

export const CPU_TIERS: CpuTier[] = [
  {
    tier: 1, name: "Sombra", style: "Sparring para aquecer: lento e pouco agressivo.",
    attrs: flat(3), ai: { react: 34, block: 0.12, aggr: 0.35, kickBias: 0.4, combo: 0.1 },
    special: { label: "LOW KICK", word: "LOW KICK!", pose: "kickR" },
    colors: { skin: "#3b4560", hair: "#151925", gloves: "#7c3aed", shorts: "#1e1b2e", trim: "#a78bfa" },
    morph: { legs: true, arms: false, shoulders: false, height: 0 },
  },
  {
    tier: 2, name: "Tigre", style: "Pressiona sempre para a frente e gosta de socos.",
    attrs: { tecnico: 5, tatico: 3, fisico: 6, mental: 4, teorico: 3 }, ai: { react: 24, block: 0.25, aggr: 0.7, kickBias: 0.25, combo: 0.35 },
    special: { label: "DIRETO", word: "DIRETO!", pose: "cross" },
    colors: { skin: "#7a4a2a", hair: "#ea580c", gloves: "#ea580c", shorts: "#111827", trim: "#f59e0b" },
    morph: { legs: false, arms: true, shoulders: true, height: 0 },
  },
  {
    tier: 3, name: "Pantera", style: "Defende muito e contra-ataca.",
    attrs: { tecnico: 6, tatico: 7, fisico: 5, mental: 6, teorico: 5 }, ai: { react: 18, block: 0.55, aggr: 0.45, kickBias: 0.45, combo: 0.4 },
    special: { label: "TEEP", word: "TEEP!", pose: "teep" },
    colors: { skin: "#4f2f1c", hair: "#0a0a0a", gloves: "#0f172a", shorts: "#0f172a", trim: "#22d3ee" },
    morph: { legs: false, arms: false, shoulders: false, height: 1 },
  },
  {
    tier: 4, name: "Touro", style: "Chutes pesados e muita energia.",
    attrs: { tecnico: 6, tatico: 5, fisico: 9, mental: 7, teorico: 5 }, ai: { react: 15, block: 0.45, aggr: 0.65, kickBias: 0.7, combo: 0.45 },
    special: { label: "CHUTE DE TRÁS", word: "BOOM!", pose: "kickR" },
    colors: { skin: "#a0663e", hair: "#1f1a17", gloves: "#b91c1c", shorts: "#7f1d1d", trim: "#fde047" },
    morph: { legs: true, arms: true, shoulders: true, height: 0 },
  },
  {
    tier: 5, name: "Mestre", style: "Lê tudo o que fazes. Para quem já domina a Arena.",
    attrs: flat(8), ai: { react: 10, block: 0.65, aggr: 0.75, kickBias: 0.5, combo: 0.6 },
    special: { label: "TEEP", word: "TEEP!", pose: "teep" },
    colors: { skin: "#e6b48f", hair: "#9ca3af", gloves: "#eab308", shorts: "#f4f4f5", trim: "#ca8a04" },
    morph: { legs: false, arms: false, shoulders: false, height: 0 },
  },
];

export function getCpuTier(tier: number): CpuTier | undefined {
  return CPU_TIERS.find((t) => t.tier === tier);
}

/** Aspeto pixel de um sparring da CPU. */
export function cpuLook(t: CpuTier): FighterLook {
  return {
    skin: t.colors.skin,
    hairStyle: "rapado",
    hairColor: t.colors.hair,
    gloves: t.colors.gloves,
    shorts: t.colors.shorts,
    shortsTrim: t.colors.trim,
    headgear: null,
    aura: null,
    bandColors: null,
    morph: t.morph,
    limbs: [],
  };
}

/** Golpe especial a partir das técnicas de assinatura (a primeira manda); sem técnica, o especial é o Teep. */
export function specialFromTraits(traitCodes: string[]): ArenaSpecial {
  const code = traitCodes.find((c) => getTrait(c)?.kind === "TECNICA");
  const t = code ? getTrait(code) : undefined;
  if (!t) return { label: "TEEP", word: "TEEP!", pose: "teep" };
  const word = `${t.label.toUpperCase()}!`;
  switch (t.code) {
    case "teep":
      return { label: "TEEP", word: "TEEP!", pose: "teep" };
    case "low_kick":
    case "middle_kick":
    case "high_kick":
      return { label: t.label.toUpperCase(), word, pose: "kickR" };
    case "joelhada":
      return { label: "JOELHADA", word, pose: "kickF" };
    default:
      return { label: t.label.toUpperCase(), word, pose: "cross" };
  }
}

/** Todos os golpes especiais possíveis (um por técnica de assinatura): as Lendas escolhem antes de cada combate. */
export const ALL_SPECIALS: ArenaSpecial[] = TRAITS.filter((t) => t.kind === "TECNICA").map((t) => specialFromTraits([t.code]));

/** Especial ao calhas (as Lendas controladas pela CPU mudam de golpe em cada combate). */
export function randomSpecial(): ArenaSpecial {
  return ALL_SPECIALS[Math.floor(Math.random() * ALL_SPECIALS.length)];
}

/** CPU que imita um colega no Desafio: estilo puxado pelos traços, reação pelo Tático. */
export function aiFromColleague(traitCodes: string[], attrs: ArenaAttributes): ArenaAiProfile {
  const limbs = traitCodes.map((c) => getTrait(c)?.limb).filter(Boolean);
  const kicks = limbs.filter((l) => l === "perna" || l === "joelho").length;
  const punches = limbs.filter((l) => l === "braco" || l === "cotovelo").length;
  const kickBias = kicks > punches ? 0.65 : punches > kicks ? 0.25 : 0.45;
  return {
    react: Math.round(24 - attrs.tatico),
    block: Math.min(0.6, 0.25 + attrs.tecnico * 0.03),
    aggr: Math.min(0.75, 0.45 + attrs.fisico * 0.02),
    kickBias,
    combo: Math.min(0.6, 0.2 + attrs.tecnico * 0.04),
  };
}

// ---------------------------------------------------------------- Pontos

/** Combates por dia que ainda dão pontos (os seguintes ficam registados com 0). */
export const ARENA_DAILY_SCORED_MATCHES = 10;
/** Duração mínima plausível de um combate (segundos). */
export const ARENA_MIN_DURATION_SEC = 12;

export function arenaPoints(mode: "CPU" | "DESAFIO", won: boolean, cpuTier: number | null): number {
  if (mode === "CPU") return won ? 5 + 5 * (cpuTier ?? 1) : 2;
  return won ? 20 : 5;
}

/** Escalão para os Desafios: miúdos (até 12 anos) só entre si. */
export function arenaAgeGroup(age: number | null): "kids" | "geral" {
  return age != null && age <= 12 ? "kids" : "geral";
}
