/**
 * Regras da Arena partilhadas por cliente e servidor: escada da CPU, golpe especial e Pontos de Arena.
 * A Arena nunca dá XP oficial, graus nem atributos.
 */
import { TRAITS, getTrait } from "../catalog";
import type { FighterLook } from "../pixel-fighter";

export type ArenaMoveName = "jab" | "cross" | "kickF" | "kickR" | "special" | "sweep";

/** Golpe especial do lutador (sai da técnica de assinatura marcada pelo coach). */
/** Movimento do golpe especial (cada técnica tem a sua animação no motor). */
export type SpecialPose = "teep" | "kickLow" | "kickMid" | "kickHigh" | "knee" | "elbow" | "jab" | "cross" | "hook" | "upper" | "submit";

/** Modalidades da Arena: cada uma tem golpes, equipamento e escada de sparrings próprios. */
export type ArenaModality = "muaythai" | "boxe" | "bjj";
export const ARENA_MODALITIES: { id: ArenaModality; name: string; icon: string; desc: string }[] = [
  { id: "muaythai", name: "Muay Thai", icon: "🥊", desc: "Socos, chutes, joelhadas, cotoveladas e quedas" },
  { id: "boxe", name: "Boxe", icon: "🥊", desc: "Só socos: jab, direto, gancho e uppercut" },
  { id: "bjj", name: "Jiu-Jitsu", icon: "🥋", desc: "Pegada, queda, raspagem e finalização" },
];
export type ArenaSpecial = { label: string; word: string; pose: SpecialPose };

/** Comportamento da CPU: reação (frames), defesa (0–1), agressividade (0–1) e preferência socos/chutes. */
export type ArenaAiProfile = {
  react: number; block: number; aggr: number; kickBias: number; combo: number;
  /** Vontade de saltar para golpes no ar (0–1). */ jump?: number;
  /** Vontade de agarrar (clinch/queda) quando está perto (omissão 0,15). */ grab?: number;
  /** Encurta a distância para lutar colado (cotoveladas). */ close?: boolean;
};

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
  /** Modalidade do combate (omissão: Muay Thai). */
  moveset?: ArenaModality;
  /** Livro de técnicas (aulas → desbloqueios e níveis). Sem livro (CPU): tudo em bronze. */
  techniques?: import("./techniques").TechLevels;
  /** Modo História: golpes preferidos e ponto fraco do adversário (só com as regras avançadas). */
  fight?: import("./story-styles").FoeStyle;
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
export const LEGEND_AI: ArenaAiProfile = { react: 9, block: 0.68, aggr: 0.78, kickBias: 0.5, combo: 0.65, jump: 0.15 };

export type CpuTier = {
  tier: number;
  /** Omissão: Muay Thai. */
  modality?: ArenaModality;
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
    special: { label: "LOW KICK", word: "LOW KICK!", pose: "kickLow" },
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
    attrs: { tecnico: 6, tatico: 7, fisico: 5, mental: 6, teorico: 5 }, ai: { react: 18, block: 0.55, aggr: 0.45, kickBias: 0.45, combo: 0.4, jump: 0.08 },
    special: { label: "TEEP", word: "TEEP!", pose: "teep" },
    colors: { skin: "#4f2f1c", hair: "#0a0a0a", gloves: "#0f172a", shorts: "#0f172a", trim: "#22d3ee" },
    morph: { legs: false, arms: false, shoulders: false, height: 1 },
  },
  {
    tier: 4, name: "Touro", style: "Chutes pesados e muita energia.",
    attrs: { tecnico: 6, tatico: 5, fisico: 9, mental: 7, teorico: 5 }, ai: { react: 15, block: 0.45, aggr: 0.65, kickBias: 0.7, combo: 0.45, jump: 0.1 },
    special: { label: "MIDDLE KICK", word: "BOOM!", pose: "kickMid" },
    colors: { skin: "#a0663e", hair: "#1f1a17", gloves: "#b91c1c", shorts: "#7f1d1d", trim: "#fde047" },
    morph: { legs: true, arms: true, shoulders: true, height: 0 },
  },
  {
    tier: 5, name: "Mestre", style: "Lê tudo o que fazes. Para quem já domina a Arena.",
    attrs: flat(8), ai: { react: 10, block: 0.65, aggr: 0.75, kickBias: 0.5, combo: 0.6, jump: 0.15 },
    special: { label: "TEEP", word: "TEEP!", pose: "teep" },
    colors: { skin: "#e6b48f", hair: "#9ca3af", gloves: "#eab308", shorts: "#f4f4f5", trim: "#ca8a04" },
    morph: { legs: false, arms: false, shoulders: false, height: 0 },
  },
  {
    tier: 6, name: "Cobra", style: "Rapidíssima: jabs em série e sai antes de levares.",
    attrs: { tecnico: 8, tatico: 8, fisico: 7, mental: 7, teorico: 7 }, ai: { react: 9, block: 0.6, aggr: 0.8, kickBias: 0.2, combo: 0.7, jump: 0.1 },
    special: { label: "JAB RELÂMPAGO", word: "ZAP!", pose: "jab" },
    colors: { skin: "#c68a5c", hair: "#14532d", gloves: "#16a34a", shorts: "#052e16", trim: "#84cc16" },
    morph: { legs: false, arms: false, shoulders: false, height: -1 },
  },
  {
    tier: 7, name: "Lobo", style: "Combos de mãos e o gancho a fechar.",
    attrs: { tecnico: 8, tatico: 7, fisico: 8, mental: 8, teorico: 7 }, ai: { react: 9, block: 0.62, aggr: 0.78, kickBias: 0.3, combo: 0.8, jump: 0.12 },
    special: { label: "GANCHO", word: "GANCHO!", pose: "hook" },
    colors: { skin: "#a0663e", hair: "#6b7280", gloves: "#475569", shorts: "#1f2937", trim: "#cbd5e1" },
    morph: { legs: false, arms: true, shoulders: false, height: 0 },
  },
  {
    tier: 8, name: "Gorila", style: "Força bruta: o uppercut dele desliga a luz.",
    attrs: { tecnico: 7, tatico: 6, fisico: 10, mental: 9, teorico: 6 }, ai: { react: 8, block: 0.55, aggr: 0.85, kickBias: 0.35, combo: 0.55, jump: 0.1 },
    special: { label: "UPPERCUT", word: "UPPER!", pose: "upper" },
    colors: { skin: "#4f2f1c", hair: "#0a0a0a", gloves: "#7f1d1d", shorts: "#450a0a", trim: "#f97316" },
    morph: { legs: true, arms: true, shoulders: true, height: 1 },
  },
  {
    tier: 9, name: "Raposa", style: "Contra-ataca tudo e corta com o cotovelo.",
    attrs: { tecnico: 9, tatico: 10, fisico: 7, mental: 8, teorico: 9 }, ai: { react: 7, block: 0.75, aggr: 0.7, kickBias: 0.45, combo: 0.7, jump: 0.15 },
    special: { label: "COTOVELADA", word: "CORTE!", pose: "elbow" },
    colors: { skin: "#e6b48f", hair: "#b4532a", gloves: "#ea580c", shorts: "#7c2d12", trim: "#fde68a" },
    morph: { legs: false, arms: false, shoulders: false, height: 0 },
  },
  {
    tier: 10, name: "Dragão", style: "O último sparring: high kick à cabeça e joelhadas no clinch.",
    attrs: flat(10), ai: { react: 6, block: 0.78, aggr: 0.82, kickBias: 0.6, combo: 0.8, jump: 0.2 },
    special: { label: "HIGH KICK", word: "DRAGÃO!", pose: "kickHigh" },
    colors: { skin: "#c68a5c", hair: "#b91c1c", gloves: "#dc2626", shorts: "#facc15", trim: "#b91c1c" },
    morph: { legs: true, arms: false, shoulders: true, height: 1 },
  },
  // ----- Boxe: só socos
  {
    tier: 11, modality: "boxe", name: "Saco", style: "Lento e previsível: ideal para afinar o jab.",
    attrs: flat(3), ai: { react: 32, block: 0.15, aggr: 0.4, kickBias: 0.3, combo: 0.2, jump: 0 },
    special: { label: "JAB DUPLO", word: "JAB!", pose: "jab" },
    colors: { skin: "#a0663e", hair: "#1f1a17", gloves: "#b91c1c", shorts: "#1e3a8a", trim: "#f4f4f5" },
    morph: { legs: false, arms: false, shoulders: false, height: 0 },
  },
  {
    tier: 12, modality: "boxe", name: "Martelo", style: "Mão pesada: o direto dele dói.",
    attrs: { tecnico: 5, tatico: 4, fisico: 7, mental: 5, teorico: 4 }, ai: { react: 22, block: 0.25, aggr: 0.65, kickBias: 0.2, combo: 0.35, jump: 0 },
    special: { label: "DIRETO", word: "BAM!", pose: "cross" },
    colors: { skin: "#7a4a2a", hair: "#0a0a0a", gloves: "#111827", shorts: "#7f1d1d", trim: "#fde047" },
    morph: { legs: false, arms: true, shoulders: true, height: 0 },
  },
  {
    tier: 13, modality: "boxe", name: "Esquivo", style: "Defende quase tudo e responde com ganchos.",
    attrs: { tecnico: 7, tatico: 8, fisico: 6, mental: 6, teorico: 6 }, ai: { react: 14, block: 0.62, aggr: 0.5, kickBias: 0.5, combo: 0.5, jump: 0 },
    special: { label: "GANCHO", word: "GANCHO!", pose: "hook" },
    colors: { skin: "#e6b48f", hair: "#b4532a", gloves: "#2563eb", shorts: "#0f172a", trim: "#38bdf8" },
    morph: { legs: false, arms: false, shoulders: false, height: -1 },
  },
  {
    tier: 14, modality: "boxe", name: "Furacão", style: "Combos sem parar e o uppercut a fechar.",
    attrs: { tecnico: 8, tatico: 7, fisico: 8, mental: 7, teorico: 7 }, ai: { react: 10, block: 0.55, aggr: 0.8, kickBias: 0.45, combo: 0.8, jump: 0 },
    special: { label: "UPPERCUT", word: "UPPER!", pose: "upper" },
    colors: { skin: "#4f2f1c", hair: "#0a0a0a", gloves: "#f97316", shorts: "#1f2937", trim: "#f97316" },
    morph: { legs: false, arms: true, shoulders: false, height: 0 },
  },
  {
    tier: 15, modality: "boxe", name: "Campeão", style: "O cinturão é dele: rápido, duro e inteligente.",
    attrs: flat(9), ai: { react: 7, block: 0.7, aggr: 0.78, kickBias: 0.5, combo: 0.75, jump: 0 },
    special: { label: "GANCHO DE CAMPEÃO", word: "CAMPEÃO!", pose: "hook" },
    colors: { skin: "#c68a5c", hair: "#1f1a17", gloves: "#eab308", shorts: "#f4f4f5", trim: "#eab308" },
    morph: { legs: false, arms: true, shoulders: true, height: 1 },
  },
  // ----- Jiu-Jitsu: derrubar e finalizar
  {
    tier: 16, modality: "bjj", name: "Faixa Branca", style: "Ainda a aprender: tenta quedas sem pressa.",
    attrs: flat(3), ai: { react: 30, block: 0.15, aggr: 0.4, kickBias: 0.4, combo: 0.1, jump: 0 },
    special: { label: "FINALIZAÇÃO", word: "FINALIZOU!", pose: "submit" },
    colors: { skin: "#e6b48f", hair: "#5a3a22", gloves: "#e6b48f", shorts: "#f4f4f5", trim: "#f4f4f5" },
    morph: { legs: false, arms: false, shoulders: false, height: 0 },
  },
  {
    tier: 17, modality: "bjj", name: "Guardeiro", style: "Faixa azul: raspa quem se aproxima mal.",
    attrs: { tecnico: 5, tatico: 6, fisico: 5, mental: 5, teorico: 6 }, ai: { react: 20, block: 0.35, aggr: 0.5, kickBias: 0.6, combo: 0.3, jump: 0 },
    special: { label: "FINALIZAÇÃO", word: "FINALIZOU!", pose: "submit" },
    colors: { skin: "#a0663e", hair: "#0a0a0a", gloves: "#a0663e", shorts: "#1d4ed8", trim: "#2563eb" },
    morph: { legs: false, arms: false, shoulders: false, height: -1 },
  },
  {
    tier: 18, modality: "bjj", name: "Passador", style: "Faixa roxa: pressão constante e quedas rápidas.",
    attrs: { tecnico: 7, tatico: 7, fisico: 7, mental: 6, teorico: 7 }, ai: { react: 14, block: 0.45, aggr: 0.7, kickBias: 0.65, combo: 0.4, jump: 0 },
    special: { label: "FINALIZAÇÃO", word: "FINALIZOU!", pose: "submit" },
    colors: { skin: "#c68a5c", hair: "#1f1a17", gloves: "#c68a5c", shorts: "#f4f4f5", trim: "#7c3aed" },
    morph: { legs: true, arms: false, shoulders: false, height: 0 },
  },
  {
    tier: 19, modality: "bjj", name: "Pesado", style: "Faixa castanha: forte como um touro.",
    attrs: { tecnico: 8, tatico: 7, fisico: 10, mental: 8, teorico: 7 }, ai: { react: 10, block: 0.55, aggr: 0.75, kickBias: 0.7, combo: 0.5, jump: 0 },
    special: { label: "FINALIZAÇÃO", word: "FINALIZOU!", pose: "submit" },
    colors: { skin: "#4f2f1c", hair: "#0a0a0a", gloves: "#4f2f1c", shorts: "#1e3a8a", trim: "#78350f" },
    morph: { legs: true, arms: true, shoulders: true, height: 1 },
  },
  {
    tier: 20, modality: "bjj", name: "Faixa Preta", style: "O professor: cada erro teu acaba no chão.",
    attrs: flat(10), ai: { react: 6, block: 0.72, aggr: 0.78, kickBias: 0.7, combo: 0.6, jump: 0 },
    special: { label: "FINALIZAÇÃO", word: "FINALIZOU!", pose: "submit" },
    colors: { skin: "#e6b48f", hair: "#9ca3af", gloves: "#e6b48f", shorts: "#f4f4f5", trim: "#0a0a0a" },
    morph: { legs: false, arms: false, shoulders: false, height: 0 },
  },
];

/** Sparrings de uma modalidade, pela ordem da escada. */
export function tiersOf(modality: ArenaModality): CpuTier[] {
  return CPU_TIERS.filter((t) => (t.modality ?? "muaythai") === modality);
}

/** Sparring anterior na mesma escada (null = é o primeiro). */
export function previousTier(tier: number): number | null {
  const t = getCpuTier(tier);
  if (!t) return null;
  const list = tiersOf(t.modality ?? "muaythai");
  const i = list.findIndex((x) => x.tier === tier);
  return i > 0 ? list[i - 1].tier : null;
}

/** Posição do sparring na sua escada (1 = primeiro). */
export function tierRank(tier: number): number {
  const t = getCpuTier(tier);
  if (!t) return 1;
  return tiersOf(t.modality ?? "muaythai").findIndex((x) => x.tier === tier) + 1;
}

export function getCpuTier(tier: number): CpuTier | undefined {
  return CPU_TIERS.find((t) => t.tier === tier);
}

// ---------------------------------------------------------------- Desbloqueio da escada

/**
 * Para abrir o sparring N é preciso vencer o N-1 várias vezes e, nos mais difíceis, ter nível real
 * (o dos treinos). As Lendas só precisam das vitórias.
 */
export const CPU_UNLOCK: Record<number, { wins: number; level?: number }> = {
  2: { wins: 2 }, 3: { wins: 2 }, 4: { wins: 3 }, 5: { wins: 3, level: 5 },
  6: { wins: 3, level: 7 }, 7: { wins: 4, level: 9 }, 8: { wins: 4, level: 11 }, 9: { wins: 4, level: 13 }, 10: { wins: 5, level: 15 },
  12: { wins: 2 }, 13: { wins: 2 }, 14: { wins: 3 }, 15: { wins: 3, level: 5 },
  17: { wins: 2 }, 18: { wins: 2 }, 19: { wins: 3 }, 20: { wins: 3, level: 5 },
};

/** Vitórias do aluno contra cada sparring (nível → número de vitórias). */
export type CpuWins = Record<number, number>;

export type CpuTierStatus = { open: boolean; winsHave: number; winsNeeded: number; levelNeeded: number | null; levelOk: boolean };

export function cpuTierStatus(tier: number, wins: CpuWins, level: number, legend = false): CpuTierStatus {
  const prev = previousTier(tier);
  if (prev == null) return { open: !!getCpuTier(tier), winsHave: 0, winsNeeded: 0, levelNeeded: null, levelOk: true };
  const rule = CPU_UNLOCK[tier] ?? { wins: 3 };
  const prevOpen = cpuTierStatus(prev, wins, level, legend).open;
  const winsHave = wins[prev] ?? 0;
  const levelOk = legend || !rule.level || level >= rule.level;
  return { open: prevOpen && winsHave >= rule.wins && levelOk, winsHave, winsNeeded: rule.wins, levelNeeded: rule.level ?? null, levelOk };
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
    ...(t.modality === "boxe" ? { outfit: "boxe" as const, outfitColor: t.colors.trim } : {}),
    ...(t.modality === "bjj" ? { outfit: "gi" as const, outfitColor: t.colors.shorts, beltColor: t.colors.trim } : {}),
  };
}

/** O Fighter do aluno com o equipamento de outra modalidade (Boxe: camisola e luvas; Jiu-Jitsu: kimono). */
export function modalityLook(look: FighterLook, modality: ArenaModality, legend = false): FighterLook {
  // Do estilo do aluno, no Boxe e no Jiu-Jitsu ficam a barba, o brinco e as tatuagens.
  if (modality !== "muaythai" && look.style) look = { ...look, style: { ...look.style, prajied: null, neck: null, bandana: null, shirt: null, top: null } };
  if (modality === "boxe") return { ...look, outfit: "boxe", outfitColor: look.shortsTrim, headgear: null };
  if (modality === "bjj") return { ...look, outfit: "gi", outfitColor: legend ? "#1e3a8a" : "#f4f4f5", beltColor: legend ? "#0a0a0a" : "#f4f4f5", gloves: look.skin, headgear: null };
  return look;
}

/** Golpe especial do aluno numa modalidade: no Boxe só socos; no Jiu-Jitsu, a finalização. */
export function modalitySpecial(special: ArenaSpecial, modality: ArenaModality): ArenaSpecial {
  if (modality === "bjj") return { label: "FINALIZAÇÃO", word: "FINALIZOU!", pose: "submit" };
  if (modality === "boxe") return ["jab", "cross", "hook", "upper"].includes(special.pose) ? special : { label: "GANCHO", word: "GANCHO!", pose: "hook" };
  return special;
}

/** Golpe especial a partir das técnicas de assinatura (a primeira manda); sem técnica, o especial é o Teep. */
export function specialFromTraits(traitCodes: string[]): ArenaSpecial {
  const code = traitCodes.find((c) => getTrait(c)?.kind === "TECNICA");
  const t = code ? getTrait(code) : undefined;
  if (!t) return { label: "TEEP", word: "TEEP!", pose: "teep" };
  const word = `${t.label.toUpperCase()}!`;
  const pose: Record<string, SpecialPose> = {
    teep: "teep", low_kick: "kickLow", middle_kick: "kickMid", high_kick: "kickHigh", joelhada: "knee",
    cotovelada: "elbow", jab: "jab", direto: "cross", gancho: "hook", uppercut: "upper", clinch: "knee",
  };
  return { label: t.label.toUpperCase(), word, pose: pose[t.code] ?? "teep" };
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
    jump: 0.08,
  };
}

// ---------------------------------------------------------------- Pontos

/** Combates por dia que ainda dão pontos (os seguintes ficam registados com 0). */
export const ARENA_DAILY_SCORED_MATCHES = 10;
/** Duração mínima plausível de um combate (segundos). */
export const ARENA_MIN_DURATION_SEC = 12;

export function arenaPoints(mode: "CPU" | "DESAFIO", won: boolean, cpuTier: number | null): number {
  if (mode === "CPU") return won ? 5 + 5 * (cpuTier ? tierRank(cpuTier) : 1) : 2;
  return won ? 20 : 5;
}

/** Escalão para os Desafios: miúdos (até 12 anos) só entre si. */
export function arenaAgeGroup(age: number | null): "kids" | "geral" {
  return age != null && age <= 12 ? "kids" : "geral";
}
