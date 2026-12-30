/**
 * Os 5 Reinos (torneio de janeiro): as armas do Muay Thai, uma por reino. Todos lutam com Muay Thai.
 * Cada reino tem 3 lutadores e o guardião, especialistas na arma do reino; os golpes com essa arma
 * fazem +50% de dano. Conquistar: vencer cada lutador 2 vezes, depois o guardião 1 vez, e acertar a
 * meta de golpes com a arma. Ganha o mês quem fizer mais pontos (combates + bónus de conquista).
 * Os lutadores ajustam-se ao nível de quem joga (atributos à volta dos do aluno).
 */
import type { ArenaWeapon } from "./engine";
import type { ArenaAiProfile, ArenaAttributes, ArenaSpecial, CpuTier } from "./config";
import type { StageId } from "./stages";

export type ReinoId = ArenaWeapon;
export type ReinoFoe = {
  /** 1–3 lutadores, 4 = guardião. */
  n: 1 | 2 | 3 | 4;
  name: string;
  style: string;
  ai: ArenaAiProfile;
  special: ArenaSpecial;
  colors: CpuTier["colors"];
  morph: CpuTier["morph"];
};
export type Reino = { id: ReinoId; name: string; icon: string; weapon: string; stage: StageId; goal: number; tip: string; foes: ReinoFoe[] };

/** Vitórias precisas contra cada lutador (o guardião só abre depois e chega 1). */
export const REINO_WINS_PER_FOE = 2;
export const REINO_GUARDIAN_WINS = 1;
/** Bónus de pontos: por reino conquistado e por conquistar os 5. */
export const REINO_BONUS = 25;
export const REINO_ALL_BONUS = 100;
/** Diferença de atributos de cada lutador em relação ao aluno (o guardião é o mais forte). */
const ATTR_OFFSET: Record<1 | 2 | 3 | 4, number> = { 1: -1.5, 2: -0.5, 3: 0.5, 4: 1.5 };
const REACT: Record<1 | 2 | 3 | 4, number> = { 1: 24, 2: 18, 3: 14, 4: 10 };
const BLOCK: Record<1 | 2 | 3 | 4, number> = { 1: 0.25, 2: 0.4, 3: 0.5, 4: 0.6 };

const m = (legs: boolean, arms: boolean, shoulders: boolean, height: -1 | 0 | 1 = 0): CpuTier["morph"] => ({ legs, arms, shoulders, height });
const c = (skin: string, hair: string, gloves: string, shorts: string, trim: string): CpuTier["colors"] => ({ skin, hair, gloves, shorts, trim });
const sp = (label: string, pose: ArenaSpecial["pose"]): ArenaSpecial => ({ label, word: `${label}!`, pose });

function foes(base: Omit<ArenaAiProfile, "react" | "block">, list: [string, string, ArenaSpecial, CpuTier["colors"], CpuTier["morph"]][]): ReinoFoe[] {
  return list.map(([name, style, special, colors, morph], i) => {
    const n = (i + 1) as 1 | 2 | 3 | 4;
    return { n, name, style, special, colors, morph, ai: { ...base, react: REACT[n], block: BLOCK[n], aggr: Math.min(0.9, base.aggr + i * 0.05) } };
  });
}

export const REINOS: Reino[] = [
  {
    id: "socos", name: "Reino dos Socos", icon: "👊", weapon: "socos", stage: "ringue", goal: 50,
    tip: "Jab e direto fazem +50%. Encadeia jab → direto.",
    foes: foes({ aggr: 0.6, kickBias: 0.08, combo: 0.65, grab: 0.03 }, [
      ["Jab Rápido", "Mão da frente sempre a picar.", sp("JAB", "jab"), c("#c68642", "#1f2937", "#dc2626", "#111827", "#f87171"), m(false, true, false)],
      ["Martelo", "Direto pesado de quem não recua.", sp("DIRETO", "cross"), c("#8d5524", "#0a0a0a", "#b91c1c", "#1f2937", "#fca5a5"), m(false, true, true)],
      ["Furacão", "Combos sem parar.", sp("GANCHO", "hook"), c("#f1c27d", "#78350f", "#ea580c", "#0f172a", "#fdba74"), m(false, true, true)],
      ["Punho de Ferro", "Guardião: o uppercut que acaba combates.", sp("UPPERCUT", "upper"), c("#5c3a21", "#0a0a0a", "#7f1d1d", "#000000", "#fde047"), m(false, true, true, 1)],
    ]),
  },
  {
    id: "chutes", name: "Reino dos Chutes", icon: "🦵", weapon: "chutes", stage: "kingdom", goal: 35,
    tip: "Chutes de frente, de trás e voadores fazem +50%. Mantém a distância.",
    foes: foes({ aggr: 0.55, kickBias: 0.8, combo: 0.35, jump: 0.08, grab: 0.05 }, [
      ["Low Kick", "Chuta as pernas de quem se aproxima.", sp("LOW KICK", "kickLow"), c("#e0ac69", "#3f2a14", "#2563eb", "#1e3a8a", "#93c5fd"), m(true, false, false)],
      ["Teep", "Afasta-te com o pé da frente.", sp("TEEP", "teep"), c("#8d5524", "#111827", "#1d4ed8", "#0f172a", "#60a5fa"), m(true, false, false, 1)],
      ["Chicote", "Middle kick que estala.", sp("MIDDLE KICK", "kickMid"), c("#c68642", "#0a0a0a", "#0ea5e9", "#082f49", "#7dd3fc"), m(true, false, true)],
      ["Lâmina", "Guardião: o high kick à cabeça.", sp("HIGH KICK", "kickHigh"), c("#4a2c17", "#0a0a0a", "#1e40af", "#000000", "#fde047"), m(true, true, true, 1)],
    ]),
  },
  {
    id: "cotovelos", name: "Reino dos Cotovelos", icon: "💥", weapon: "cotovelos", stage: "templo", goal: 30,
    tip: "Colado ao adversário, o jab e o direto saem como cotovelada (+50%). Cotovelada voadora também conta.",
    foes: foes({ aggr: 0.65, kickBias: 0.12, combo: 0.45, grab: 0.08, close: true, jump: 0.05 }, [
      ["Navalha", "Cola-se a ti e corta de perto.", sp("COTOVELADA", "elbow"), c("#f1c27d", "#1f2937", "#9333ea", "#2e1065", "#c4b5fd"), m(false, true, false)],
      ["Corte", "Cotovelada de cima para baixo.", sp("COTOVELADA", "elbow"), c("#8d5524", "#0a0a0a", "#7e22ce", "#1e1b4b", "#a78bfa"), m(false, true, true)],
      ["Sombra", "Entra e sai sem se ver.", sp("COTOVELADA", "elbow"), c("#5c3a21", "#111827", "#6b21a8", "#0f172a", "#e9d5ff"), m(true, true, false, 1)],
      ["Monge", "Guardião do templo: cotoveladas a girar.", sp("COTOVELADA", "elbow"), c("#c68642", "#0a0a0a", "#581c87", "#000000", "#fde047"), m(true, true, true, 1)],
    ]),
  },
  {
    id: "joelhos", name: "Reino dos Joelhos", icon: "⚡", weapon: "joelhos", stage: "ginasio", goal: 60,
    tip: "Joelhadas no clinch e voadoras fazem +50%. Agarra e toca depressa.",
    foes: foes({ aggr: 0.6, kickBias: 0.4, combo: 0.35, jump: 0.15, grab: 0.3 }, [
      ["Mola", "Salta para a joelhada voadora.", sp("JOELHADA", "knee"), c("#e0ac69", "#3f2a14", "#16a34a", "#052e16", "#86efac"), m(true, false, false)],
      ["Torno", "Agarra e não larga.", sp("JOELHADA", "knee"), c("#8d5524", "#0a0a0a", "#15803d", "#14532d", "#4ade80"), m(true, true, true)],
      ["Pilão", "Joelhada atrás de joelhada.", sp("JOELHADA", "knee"), c("#5c3a21", "#111827", "#166534", "#0f172a", "#bbf7d0"), m(true, true, false, 1)],
      ["Rocha", "Guardião: joelhos de pedra.", sp("JOELHADA", "knee"), c("#4a2c17", "#0a0a0a", "#14532d", "#000000", "#fde047"), m(true, true, true, 1)],
    ]),
  },
  {
    id: "clinch", name: "Reino do Clinch", icon: "🤼", weapon: "clinch", stage: "kingdom", goal: 20,
    tip: "Conta cada clinch e cada queda que ganhas. Usa o AGARRAR de perto.",
    foes: foes({ aggr: 0.55, kickBias: 0.3, combo: 0.3, grab: 0.45 }, [
      ["Abraço", "Quer agarrar-te a toda a hora.", sp("JOELHADA", "knee"), c("#f1c27d", "#78350f", "#f59e0b", "#451a03", "#fcd34d"), m(false, true, true)],
      ["Varredor", "Deita-te ao chão com a perna.", sp("TEEP", "teep"), c("#c68642", "#0a0a0a", "#d97706", "#1c1917", "#fbbf24"), m(true, true, false)],
      ["Polvo", "Braços por todo o lado.", sp("JOELHADA", "knee"), c("#8d5524", "#111827", "#b45309", "#0f172a", "#fde68a"), m(false, true, true, 1)],
      ["Muralha", "Guardião: ninguém o tira do sítio.", sp("JOELHADA", "knee"), c("#5c3a21", "#0a0a0a", "#92400e", "#000000", "#fde047"), m(true, true, true, 1)],
    ]),
  },
];

export const getReino = (id: string) => REINOS.find((r) => r.id === id);
export const reinoFoe = (id: string, n: number) => getReino(id)?.foes.find((f) => f.n === n);

/** Atributos do lutador à volta dos do aluno (sempre entre 1 e 10). */
export function foeAttrs(player: ArenaAttributes, n: 1 | 2 | 3 | 4): ArenaAttributes {
  const avg = (player.tecnico + player.tatico + player.fisico + player.mental + player.teorico) / 5;
  const v = Math.max(1, Math.min(10, avg + ATTR_OFFSET[n]));
  return { tecnico: v, tatico: v, fisico: v, mental: v, teorico: v };
}

/** Aspeto do lutador (reaproveita o desenho dos sparrings da CPU). */
export function foeAsTier(f: ReinoFoe): CpuTier {
  return { tier: 0, name: f.name, style: f.style, attrs: { tecnico: 5, tatico: 5, fisico: 5, mental: 5, teorico: 5 }, ai: f.ai, special: f.special, colors: f.colors, morph: f.morph };
}

/** Pontos de um combate num reino (vencer o guardião vale mais). */
export function reinoPoints(won: boolean, n: number): number {
  if (!won) return 3;
  return n === 4 ? 30 : 10 + n * 3;
}

// ------------------------------------------------------------------ progresso

export type ReinoProgress = {
  id: ReinoId;
  /** Vitórias contra cada lutador (1–4). */
  wins: Record<1 | 2 | 3 | 4, number>;
  /** Golpes certeiros com a arma do reino (nos combates deste reino). */
  hits: number;
  guardianOpen: boolean;
  conquered: boolean;
};

export function reinoProgress(id: ReinoId, matches: { realmFoe: number; won: boolean; weaponHits: number }[]): ReinoProgress {
  const r = getReino(id)!;
  const wins: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let hits = 0;
  for (const x of matches) {
    if (x.won && x.realmFoe >= 1 && x.realmFoe <= 4) wins[x.realmFoe as 1 | 2 | 3 | 4]++;
    hits += Math.max(0, x.weaponHits || 0);
  }
  const guardianOpen = wins[1] >= REINO_WINS_PER_FOE && wins[2] >= REINO_WINS_PER_FOE && wins[3] >= REINO_WINS_PER_FOE;
  const conquered = guardianOpen && wins[4] >= REINO_GUARDIAN_WINS && hits >= r.goal;
  return { id, wins, hits, guardianOpen, conquered };
}

// ------------------------------------------------------------------ calendário

/**
 * Meses (dia 1, ex.: "2027-02-01") em que o torneio é «Os 5 Reinos» em vez da chave por fases.
 * Vazio: estava marcado para janeiro de 2027 e foi adiado até a narração estar pronta (2026-12-30).
 */
export const REINOS_MONTHS: ReadonlySet<string> = new Set<string>();
/** Meses (dia 1) sem torneio nenhum: não abrem inscrições no fim do mês anterior. */
export const NO_TOURNAMENT_MONTHS: ReadonlySet<string> = new Set(["2027-01-01"]);
export const reinosMonthKey = (y: number, m0: number) => new Date(Date.UTC(y, m0, 1)).toISOString().slice(0, 10);
export const isNoTournamentMonth = (y: number, m0: number) => NO_TOURNAMENT_MONTHS.has(reinosMonthKey(y, m0));
export const isReinosMonth = (y: number, m0: number) => REINOS_MONTHS.has(reinosMonthKey(y, m0));
