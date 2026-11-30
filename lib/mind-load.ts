/** Carga cognitiva do treino («E a cabeça, quanto puxou?»): 1 Leve, 2 Médio, 3 Muito, 4 No limite. */
export const MIND_LOAD_LEVELS = [1, 2, 3, 4] as const;
export type MindLoad = (typeof MIND_LOAD_LEVELS)[number];

export const MIND_LOAD_META: Record<MindLoad, { emoji: string; pt: string; en: string; color: string }> = {
  1: { emoji: "🙂", pt: "Leve", en: "Light", color: "#52525b" },
  2: { emoji: "🤔", pt: "Médio", en: "Medium", color: "#c4b5fd" },
  3: { emoji: "🧠", pt: "Muito", en: "A lot", color: "#a78bfa" },
  4: { emoji: "🤯", pt: "No limite", en: "Maxed out", color: "#7c3aed" },
};

export const MIND_COLOR = "#a78bfa";

export function isMindLoad(x: unknown): x is MindLoad {
  return typeof x === "number" && (MIND_LOAD_LEVELS as readonly number[]).includes(x);
}

/** Nível mais próximo de uma média (ex.: 2,6 → «Muito»). */
export function mindLoadFromAverage(avg: number): MindLoad {
  return Math.min(4, Math.max(1, Math.round(avg))) as MindLoad;
}
