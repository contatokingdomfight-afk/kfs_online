/**
 * Motor da Arena (sem DOM): golpes, energia, ⚡, combos, CPU e rounds. Corre a 60 passos por segundo.
 * O desenho e os controlos vivem em components/fighter/arena/ArenaGame.tsx.
 */
import { drawFighter, FIGHTER_VIEW_H, FIGHTER_VIEW_Y, type FighterLook } from "../pixel-fighter";
import { LEGEND_BONUS, type ArenaAiProfile, type ArenaAttributes, type ArenaFighterSetup, type ArenaModality, type ArenaMoveName, type ArenaSpecial, type SpecialPose } from "./config";
import {
  CATCH_DAMAGE, CATCH_FRAMES, COUNTER_BONUS, COUNTER_FRAMES, DODGE_COST, DODGE_FRAMES, DODGE_SAFE, PERFECT_FRAMES, PERFECT_REST,
  VARIANTS, catchable, evades, pickVariant, type DodgeKind, type MoveDir, type VariantName,
} from "./story-moves";
import type { FoeStyle, StyleMove } from "./story-styles";
import { engineTechLevels, type EngineTechKey, type TechLevel } from "./techniques";

// ---------------------------------------------------------------- Poses (grelhas de cor)

export const POSE_W = 32;
export const POSE_H = FIGHTER_VIEW_H;
export type PoseName =
  | "idle" | "walk" | "block" | "hit" | "victory"
  | "jab" | "jabW" | "cross" | "crossW" | "hook" | "hookW" | "upper" | "upperW" | "elbow" | "elbowW"
  | "kickF" | "kickFW" | "kickChamber" | "kickLow" | "kickMid" | "kickHigh" | "teep" | "teepW" | "knee" | "kneeW"
  | "jump" | "jumpKnee" | "jumpElbow" | "jumpKick" | "sweep" | "sweepW"
  | "grip" | "shoot" | "shootW" | "submit"
  | "throw" | "throwW" | "submitLeg" | "submitChoke";
export type PoseGrid = (string | null)[][];

function shade(hex: string, f: number): string {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/**
 * Gera as poses a partir do lutador de frente (virado para a direita: x 16–19 = mão/perna da frente,
 * x 4–11 = de trás). Cada técnica tem preparação (…W / Chamber) e golpe. A altura (alto/baixo) desloca o
 * tronco; as pernas fortes engrossam os chutes.
 */
export function buildPoses(look: FighterLook): Record<PoseName, PoseGrid> {
  const clean: FighterLook = { ...look, aura: null, limbs: [] };
  const baseGrid: PoseGrid = Array.from({ length: POSE_H }, () => Array<string | null>(POSE_W).fill(null));
  for (const r of drawFighter(clean)) for (let i = 0; i < r.w; i++) baseGrid[r.y - FIGHTER_VIEW_Y][r.x + i] = r.fill;
  const base = () => baseGrid.map((row) => [...row]);
  const h = look.morph.height;
  const u = (y: number) => y - h; // linhas do tronco para cima
  const legTop = 18 - h;
  const clr = (g: PoseGrid, x0: number, x1: number, y0: number, y1: number) => {
    for (let y = Math.max(0, y0); y <= Math.min(POSE_H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(POSE_W - 1, x1); x++) g[y][x] = null;
  };
  const box = (g: PoseGrid, x0: number, x1: number, y0: number, y1: number, c: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (y >= 0 && y < POSE_H && x >= 0 && x < POSE_W) g[y][x] = c;
  };
  /** Segmento grosso entre dois pontos (membros em ângulo). */
  const line = (g: PoseGrid, x0: number, y0: number, x1: number, y1: number, c: string, t = 2) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      box(g, x, x + t - 1, y, y + t - 1, c);
    }
  };
  /** Inclina o tronco (tudo acima das pernas) dx colunas: negativo = para trás. */
  const lean = (g: PoseGrid, dx: number) => {
    for (let y = 0; y < legTop; y++) {
      const row = g[y];
      g[y] = dx < 0 ? [...row.slice(-dx), ...Array<string | null>(-dx).fill(null)] : [...Array<string | null>(dx).fill(null), ...row.slice(0, POSE_W - dx)];
    }
  };
  const skin = look.skin, dark = shade(skin, -0.25), glove = look.gloves, gd = shade(glove, -0.3), wrap = "#f1f1f1";
  const lt = 2 + (look.morph.legs ? 1 : 0); // grossura das pernas
  const legCol = look.outfit === "gi" ? (look.outfitColor ?? skin) : skin; // calças do kimono
  const at = 2 + (look.morph.arms ? 1 : 0); // grossura dos braços
  const frontArm = (g: PoseGrid) => clr(g, 15, 20, u(9), u(14));
  const rearArm = (g: PoseGrid) => clr(g, 3, 7, u(9), u(14));
  const frontLeg = (g: PoseGrid) => clr(g, 13, 16, legTop, 23);
  const rearLeg = (g: PoseGrid) => clr(g, 7, 11, legTop, 23);
  const gloveAt = (g: PoseGrid, x: number, y: number, w = 3, hh = 3) => { box(g, x, x + w - 1, y, y + hh - 1, glove); box(g, x, x + w - 1, y + hh - 1, y + hh - 1, gd); };
  /** Perna de chute: coxa do quadril ao joelho, canela do joelho ao pé, ligadura e pé. */
  const leg = (g: PoseGrid, hip: [number, number], knee: [number, number], foot: [number, number]) => {
    line(g, hip[0], hip[1], knee[0], knee[1], legCol, lt);
    line(g, knee[0], knee[1], foot[0], foot[1], legCol, lt);
    box(g, foot[0] - 1, foot[0], foot[1], foot[1] + lt - 1, wrap);
    box(g, foot[0] + 1, foot[0] + 2, foot[1] - 1, foot[1] + lt, dark);
  };

  // Base
  const idle = base();
  const walk = base(); frontLeg(walk); box(walk, 14, 15 + lt - 1, legTop, 21, legCol); box(walk, 14, 15 + lt - 1, 22, 22, wrap); box(walk, 14, 16, 23, 23, dark);
  const block = base(); rearArm(block); frontArm(block);
  gloveAt(block, 9, u(6)); gloveAt(block, 12, u(6)); box(block, 10, 10, u(9), u(10), skin); box(block, 13, 13, u(9), u(10), skin);
  const hit = base().map((r) => [null, null, ...r.slice(0, POSE_W - 2)]);
  for (let y = 0; y < u(11); y++) hit[y] = [null, ...hit[y].slice(0, POSE_W - 1)];
  const victory = base(); rearArm(victory); frontArm(victory);
  box(victory, 7, 7 + at - 2, u(3), u(10), skin); box(victory, 15, 15 + at - 2, u(3), u(10), skin);
  gloveAt(victory, 5, u(0), 4, 3); gloveAt(victory, 14, u(0), 4, 3);

  // Socos
  const jab = base(); frontArm(jab); box(jab, 16, 21, u(11), u(10) + at, skin); box(jab, 16, 21, u(10) + at, u(10) + at, dark); gloveAt(jab, 22, u(10));
  const jabW = base(); frontArm(jabW); box(jabW, 16, 18, u(11), u(12), skin); gloveAt(jabW, 18, u(10));
  const cross = base(); rearArm(cross); frontArm(cross);
  gloveAt(cross, 14, u(7)); box(cross, 8, 22, u(11), u(10) + at, skin); box(cross, 8, 22, u(10) + at, u(10) + at, dark); gloveAt(cross, 23, u(10));
  const crossW = base(); rearArm(crossW); gloveAt(crossW, 7, u(8));
  // Gancho: braço da frente dobrado na horizontal, punho a entrar à altura da cabeça
  const hookW = base(); frontArm(hookW); box(hookW, 16, 18, u(10), u(11), skin); gloveAt(hookW, 14, u(8));
  const hook = base(); frontArm(hook); line(hook, 16, u(11), 21, u(10), skin, at); line(hook, 21, u(10), 22, u(7), skin, at); gloveAt(hook, 19, u(4), 4, 3);
  // Uppercut: o punho de trás desce à cintura e sobe a direito por baixo do queixo
  const upperW = base(); rearArm(upperW); line(upperW, 8, u(12), 12, u(14), skin, at); gloveAt(upperW, 12, u(13));
  const upper = base(); rearArm(upper); line(upper, 9, u(12), 18, u(13), skin, at); line(upper, 19, u(13), 19, u(7), skin, at); gloveAt(upper, 18, u(3), 4, 4);
  // Cotovelada: braço de trás dobrado, mão junto à cara e o cotovelo a cortar à frente
  const elbowW = base(); rearArm(elbowW); line(elbowW, 7, u(11), 6, u(8), skin, at); gloveAt(elbowW, 5, u(5));
  const elbow = base(); rearArm(elbow); line(elbow, 9, u(10), 20, u(9), skin, at); line(elbow, 20, u(9), 14, u(7), skin, 2); gloveAt(elbow, 12, u(6));
  box(elbow, 21, 22, u(8), u(11), dark); box(elbow, 23, 23, u(9), u(10), dark);

  // Chutes circulares (perna de trás): preparação com o joelho dobrado, depois a canela entra na horizontal
  const kickChamber = base(); rearLeg(kickChamber); lean(kickChamber, -1);
  leg(kickChamber, [9, legTop - 1], [16, legTop - 3], [13, legTop + 2]);
  const kickLow = base(); rearLeg(kickLow); lean(kickLow, -2); leg(kickLow, [8, legTop - 1], [14, legTop], [25, legTop + 1]);
  const kickMid = base(); rearLeg(kickMid); lean(kickMid, -2); leg(kickMid, [8, legTop - 2], [15, u(14)], [26, u(13)]);
  const kickHigh = base(); rearLeg(kickHigh); lean(kickHigh, -3); leg(kickHigh, [7, legTop - 2], [15, u(12)], [25, u(5)]);
  // Chute de frente (perna da frente, rápido e baixo)
  const kickFW = base(); frontLeg(kickFW); leg(kickFW, [14, legTop - 1], [18, legTop - 1], [16, 21]);
  const kickF = base(); frontLeg(kickF); leg(kickF, [14, legTop - 1], [18, legTop], [25, legTop + 1]);
  // Teep: joelho ao peito, depois a perna estica a direito e o corpo inclina para trás
  const teepW = base(); frontLeg(teepW); leg(teepW, [14, legTop - 1], [19, u(14)], [19, legTop + 1]);
  const teep = base(); frontLeg(teep); lean(teep, -2); line(teep, 13, u(16), 24, u(15), skin, lt); box(teep, 23, 24, u(15), u(15) + lt - 1, wrap); box(teep, 25, 26, u(12), u(17), dark);
  // Joelhada: agarra a cabeça do adversário (clinch) e sobe o joelho de trás
  const clinchArms = (g: PoseGrid) => { rearArm(g); frontArm(g); line(g, 9, u(11), 18, u(9), skin, at); line(g, 15, u(11), 20, u(8), skin, at); gloveAt(g, 19, u(6)); gloveAt(g, 21, u(7)); };
  const kneeW = base(); rearLeg(kneeW); clinchArms(kneeW); leg(kneeW, [9, legTop - 1], [15, legTop - 2], [14, 21]);
  const knee = base(); rearLeg(knee); clinchArms(knee); line(knee, 9, legTop - 1, 19, u(13), skin, lt + 1); box(knee, 20, 21, u(12), u(14), dark);
  line(knee, 18, u(14), 17, u(19), skin, lt); box(knee, 16, 18, u(19), u(19), wrap); box(knee, 15, 17, u(20), u(20), dark);

  // Saltos: pernas encolhidas; no ar, joelhada, cotovelada e chute voadores
  const tuck = (g: PoseGrid) => { clr(g, 7, 16, legTop, 23); leg(g, [9, legTop - 1], [13, legTop + 1], [10, legTop + 4]); leg(g, [14, legTop - 1], [18, legTop], [16, legTop + 4]); };
  const jump = base(); tuck(jump);
  const jumpKnee = base(); clinchArms(jumpKnee); clr(jumpKnee, 7, 16, legTop, 23);
  leg(jumpKnee, [14, legTop - 1], [16, legTop + 2], [13, legTop + 4]);
  line(jumpKnee, 9, legTop - 1, 20, u(13), skin, lt + 1); box(jumpKnee, 21, 22, u(12), u(14), dark);
  line(jumpKnee, 19, u(14), 18, u(18), skin, lt); box(jumpKnee, 17, 19, u(18), u(18), wrap);
  const jumpElbow = base(); rearArm(jumpElbow); lean(jumpElbow, 1); tuck(jumpElbow);
  line(jumpElbow, 9, u(10), 19, u(5), skin, at); line(jumpElbow, 19, u(5), 13, u(5), skin, 2); gloveAt(jumpElbow, 11, u(4)); box(jumpElbow, 20, 21, u(4), u(6), dark);
  const jumpKick = base(); lean(jumpKick, -2); clr(jumpKick, 7, 16, legTop, 23);
  leg(jumpKick, [9, legTop - 1], [12, legTop + 1], [8, legTop + 3]);
  line(jumpKick, 13, legTop - 1, 26, legTop - 3, skin, lt); box(jumpKick, 25, 26, legTop - 3, legTop - 3 + lt - 1, wrap); box(jumpKick, 27, 28, legTop - 6, legTop, dark);

  // Queda (rasteira): agarra o adversário e varre-lhe a perna à altura do tornozelo
  const sweepW = base(); clinchArms(sweepW); lean(sweepW, 1);
  const sweep = base(); clinchArms(sweep); lean(sweep, 2); rearLeg(sweep); leg(sweep, [9, legTop - 1], [15, 21], [26, 22]);

  // Jiu-Jitsu: pegada na gola, entrada de queda (double-leg) e finalização no chão
  const grip = base(); rearArm(grip); frontArm(grip);
  line(grip, 9, u(11), 20, u(10), skin, at); line(grip, 15, u(11), 21, u(11), skin, at); gloveAt(grip, 21, u(9));
  const shootW = base(); rearArm(shootW); frontArm(shootW); lean(shootW, 1);
  line(shootW, 9, u(12), 17, u(14), skin, at); line(shootW, 15, u(12), 19, u(15), skin, at); gloveAt(shootW, 18, u(14));
  const shoot = base(); rearArm(shoot); frontArm(shoot); lean(shoot, 3);
  line(shoot, 11, u(12), 22, u(16), skin, at); line(shoot, 17, u(12), 24, u(17), skin, at); gloveAt(shoot, 23, u(16));
  const submit = base(); rearArm(submit); frontArm(submit); lean(submit, 4);
  line(submit, 12, u(12), 21, u(19), skin, at); line(submit, 18, u(12), 25, u(20), skin, at); gloveAt(submit, 20, u(19), 6, 2);

  // Projeção (por cima do ombro): agarra, roda a anca e puxa para baixo
  const throwW = base(); rearArm(throwW); frontArm(throwW); lean(throwW, 1);
  line(throwW, 9, u(11), 19, u(9), skin, at); line(throwW, 15, u(11), 21, u(10), skin, at); gloveAt(throwW, 20, u(8));
  const throwP = base(); rearArm(throwP); frontArm(throwP); lean(throwP, 3);
  line(throwP, 11, u(11), 20, u(7), skin, at); line(throwP, 17, u(11), 22, u(6), skin, at); gloveAt(throwP, 20, u(4), 4, 3);
  // Chave de pé / armbar: perna esticada por cima do adversário; estrangulamento: braços a fechar em baixo
  const submitLeg = base(); rearArm(submitLeg); frontArm(submitLeg); lean(submitLeg, 3); rearLeg(submitLeg);
  line(submitLeg, 12, u(12), 21, u(18), skin, at); gloveAt(submitLeg, 20, u(18));
  line(submitLeg, 9, legTop - 1, 27, legTop + 3, legCol, lt); box(submitLeg, 28, 29, legTop + 1, legTop + 4, dark);
  const submitChoke = base(); rearArm(submitChoke); frontArm(submitChoke); lean(submitChoke, 4);
  line(submitChoke, 12, u(12), 24, u(18), skin, at); line(submitChoke, 18, u(12), 20, u(19), skin, at);
  line(submitChoke, 24, u(18), 20, u(20), skin, at); gloveAt(submitChoke, 19, u(19), 3, 2);

  return {
    throw: throwP, throwW, submitLeg, submitChoke,
    grip, shoot, shootW, submit,
    sweep, sweepW,
    jump, jumpKnee, jumpElbow, jumpKick,
    idle, walk, block, hit, victory, jab, jabW, cross, crossW, hook, hookW, upper, upperW, elbow, elbowW,
    kickF, kickFW, kickChamber, kickLow, kickMid, kickHigh, teep, teepW, knee, kneeW,
  };
}

// ---------------------------------------------------------------- Golpes

export type MoveDef = {
  label: string; s: number; a: number; r: number; dmg: number; st: number; stun: number; push: number; launch?: number;
  reach: number; pose: PoseName; wind: PoseName; hy: number; chain: ArenaMoveName[]; word?: string; cost?: number; heavy?: boolean;
  /** Golpe no ar: acaba quando o lutador aterra e fura mais a defesa. */
  air?: boolean;
  /** Queda: derruba quem estiver de pé (não se defende com a guarda; evita-se a saltar). */
  sweep?: boolean;
  /** Finalização (Jiu-Jitsu): só funciona com o adversário no chão e acaba o round. */
  submission?: boolean;
  /** Quanto enche o ⚡ ao acertar (omissão 1). */
  charge?: number;
  /** Animação própria do boneco em vetor (omissão: a da pose). */
  anim?: string;
  /** Giratório: apanha quem se esquiva para trás. */
  spin?: boolean;
  /** Contra-ataque: logo a seguir a uma defesa perfeita ou esquiva. */
  counter?: boolean;
  /** Projeção: o adversário voa por cima e cai do outro lado. */
  throw?: boolean;
};

const BASE_MOVES: Record<Exclude<ArenaMoveName, "special">, MoveDef> = {
  jab: { label: "JAB", s: 4, a: 3, r: 9, dmg: 4, st: 7, stun: 12, push: 4, reach: 62, pose: "jab", wind: "jabW", hy: 128, chain: ["cross", "kickR", "kickF"] },
  cross: { label: "DIRETO", s: 7, a: 3, r: 13, dmg: 8, st: 11, stun: 16, push: 7, reach: 66, pose: "cross", wind: "crossW", hy: 128, chain: ["kickR", "kickF"] },
  kickF: { label: "CHUTE FRENTE", s: 8, a: 4, r: 14, dmg: 8, st: 13, stun: 16, push: 8, reach: 64, pose: "kickF", wind: "kickFW", hy: 196, chain: ["cross"], heavy: true },
  sweep: { label: "QUEDA", s: 6, a: 4, r: 18, dmg: 7, st: 16, stun: 70, push: 2, reach: 50, pose: "sweep", wind: "sweepW", hy: 228, chain: [], heavy: true, sweep: true },
  kickR: { label: "CHUTE TRÁS", s: 13, a: 4, r: 20, dmg: 13, st: 19, stun: 22, push: 12, reach: 70, pose: "kickMid", wind: "kickChamber", hy: 162, chain: [], heavy: true },
};

/** Golpe especial com o movimento da técnica: cada uma tem a sua preparação, alcance e altura. */
const SPECIAL_BASE: Record<SpecialPose, Omit<MoveDef, "label" | "word" | "cost" | "chain">> = {
  teep: { s: 8, a: 5, r: 14, dmg: 9, st: 12, stun: 26, push: 0, launch: 7, reach: 70, pose: "teep", wind: "teepW", hy: 176, heavy: true },
  kickLow: { s: 10, a: 4, r: 16, dmg: 14, st: 16, stun: 24, push: 10, reach: 70, pose: "kickLow", wind: "kickChamber", hy: 200, heavy: true },
  kickMid: { s: 11, a: 4, r: 17, dmg: 16, st: 17, stun: 24, push: 14, reach: 72, pose: "kickMid", wind: "kickChamber", hy: 162, heavy: true },
  kickHigh: { s: 13, a: 4, r: 19, dmg: 19, st: 19, stun: 28, push: 14, reach: 72, pose: "kickHigh", wind: "kickChamber", hy: 122, heavy: true },
  knee: { s: 7, a: 5, r: 14, dmg: 16, st: 14, stun: 26, push: 9, reach: 56, pose: "knee", wind: "kneeW", hy: 150, heavy: true },
  elbow: { s: 6, a: 4, r: 13, dmg: 16, st: 13, stun: 26, push: 8, reach: 54, pose: "elbow", wind: "elbowW", hy: 124 },
  jab: { s: 3, a: 3, r: 8, dmg: 9, st: 8, stun: 18, push: 8, reach: 64, pose: "jab", wind: "jabW", hy: 128 },
  cross: { s: 6, a: 3, r: 12, dmg: 13, st: 11, stun: 22, push: 11, reach: 68, pose: "cross", wind: "crossW", hy: 128 },
  hook: { s: 6, a: 4, r: 13, dmg: 14, st: 12, stun: 24, push: 9, reach: 58, pose: "hook", wind: "hookW", hy: 122 },
  upper: { s: 7, a: 4, r: 13, dmg: 15, st: 12, stun: 26, push: 8, reach: 54, pose: "upper", wind: "upperW", hy: 116 },
  submit: { s: 8, a: 6, r: 20, dmg: 4, st: 10, stun: 10, push: 0, reach: 56, pose: "submit", wind: "shootW", hy: 228, submission: true },
};

/** No ar: soco → cotovelada voadora, chute de frente → joelhada voadora, chute de trás/especial → chute voador. */
type AirMove = "jumpElbow" | "jumpKnee" | "jumpKick";
const AIR_MOVES: Record<AirMove, MoveDef> = {
  jumpElbow: { label: "COTOVELADA VOADORA", s: 4, a: 8, r: 8, dmg: 15, st: 14, stun: 26, push: 8, reach: 56, pose: "jumpElbow", wind: "jump", hy: 118, chain: [], air: true, heavy: true, word: "VOADORA!" },
  jumpKnee: { label: "JOELHADA VOADORA", s: 4, a: 8, r: 8, dmg: 15, st: 14, stun: 26, push: 10, reach: 60, pose: "jumpKnee", wind: "jump", hy: 140, chain: [], air: true, heavy: true, word: "JOELHADA!" },
  jumpKick: { label: "CHUTE VOADOR", s: 5, a: 9, r: 10, dmg: 16, st: 15, stun: 26, push: 14, reach: 76, pose: "jumpKick", wind: "jump", hy: 150, chain: [], air: true, heavy: true, word: "VOADOR!" },
};
const AIR_FOR: Record<ArenaMoveName, AirMove> = { jab: "jumpElbow", cross: "jumpElbow", kickF: "jumpKnee", kickR: "jumpKick", special: "jumpKick", sweep: "jumpKnee" };
const JUMP_V = 5.4;
/** Lendas: dano recebido ×0,4, dano dado ×1,35, energia gasta ×0,4 (e recuperada ao dobro). */
const LEGEND_DAMAGE_TAKEN = 0.4;
const LEGEND_DAMAGE_DEALT = 1.35;
const LEGEND_STAMINA_COST = 0.4;
const GRAVITY = 0.36;

/** Botões por modalidade: os mesmos 5 botões, golpes diferentes (o especial é à parte). */
type MoveSet = Record<Exclude<ArenaMoveName, "special">, MoveDef>;
const BOXE_MOVES: MoveSet = {
  jab: { ...BASE_MOVES.jab, chain: ["cross", "kickF", "kickR"] },
  cross: { ...BASE_MOVES.cross, chain: ["kickF", "kickR", "jab"] },
  kickF: { label: "GANCHO", s: 6, a: 3, r: 12, dmg: 9, st: 10, stun: 16, push: 6, reach: 58, pose: "hook", wind: "hookW", hy: 122, chain: ["cross", "kickR"] },
  kickR: { label: "UPPERCUT", s: 7, a: 3, r: 13, dmg: 10, st: 11, stun: 18, push: 6, reach: 54, pose: "upper", wind: "upperW", hy: 116, chain: ["kickF", "jab"] },
  sweep: { ...BASE_MOVES.jab, chain: ["cross", "kickF"] },
};
const BJJ_MOVES: MoveSet = {
  jab: { label: "PEGADA", s: 4, a: 4, r: 8, dmg: 2, st: 5, stun: 12, push: 0, reach: 54, pose: "grip", wind: "jabW", hy: 132, chain: ["kickF", "kickR"], charge: 2.2 },
  cross: { label: "EMPURRÃO", s: 5, a: 3, r: 10, dmg: 3, st: 7, stun: 14, push: 22, reach: 56, pose: "cross", wind: "crossW", anim: "push", hy: 130, chain: ["kickF"] },
  kickF: { label: "QUEDA", s: 9, a: 5, r: 18, dmg: 8, st: 15, stun: 95, push: 2, reach: 56, pose: "shoot", wind: "shootW", hy: 200, chain: [], heavy: true, sweep: true },
  kickR: { label: "RASPAGEM", s: 7, a: 4, r: 16, dmg: 7, st: 14, stun: 85, push: 2, reach: 50, pose: "sweep", wind: "sweepW", hy: 228, chain: [], heavy: true, sweep: true },
  sweep: { label: "PROJEÇÃO", s: 10, a: 5, r: 20, dmg: 12, st: 18, stun: 115, push: 0, reach: 50, pose: "throw", wind: "throwW", hy: 160, chain: [], heavy: true, sweep: true, throw: true },
};
const MOVESETS: Record<ArenaModality, MoveSet> = { muaythai: BASE_MOVES, boxe: BOXE_MOVES, bjj: BJJ_MOVES };

/** Nomes dos botões por modalidade (null = o botão não existe nessa modalidade). */
export const MOVESET_UI: Record<ArenaModality, { jab: string; cross: string; kickF: string; kickR: string; sweep: string | null; jump: boolean }> = {
  muaythai: { jab: "JAB", cross: "DIRETO", kickF: "FRENTE", kickR: "TRÁS", sweep: "AGARRAR", jump: true },
  boxe: { jab: "JAB", cross: "DIRETO", kickF: "GANCHO", kickR: "UPPER", sweep: null, jump: false },
  bjj: { jab: "PEGADA", cross: "EMPURRA", kickF: "QUEDA", kickR: "RASPA", sweep: "PROJETA", jump: false },
};

function specialMove(sp: ArenaSpecial): MoveDef {
  const b = SPECIAL_BASE[sp.pose] ?? SPECIAL_BASE.teep;
  return { ...b, label: sp.label, word: sp.word, cost: 50, chain: [] };
}

// ---------------------------------------------------------------- Estado

const mod = (v: number) => ((Math.max(0, Math.min(10, v)) - 5) / 5) * 0.15;
type Mods = Record<keyof ArenaAttributes, number>;
const toMods = (a: ArenaAttributes): Mods => ({ tecnico: mod(a.tecnico), tatico: mod(a.tatico), fisico: mod(a.fisico), mental: mod(a.mental), teorico: mod(a.teorico) });

/** As armas do Muay Thai (Reinos): socos, chutes, cotovelos, joelhos e clinch. */
export type ArenaWeapon = "socos" | "chutes" | "cotovelos" | "joelhos" | "clinch";
export type FighterStats = {
  thrown: number; landed: number; blocked: number; specials: number; dmg: number; bestCombo: number;
  /** Golpes que entraram, por arma (no clinch: entradas e quedas ganhas). */
  weapons?: Partial<Record<ArenaWeapon, number>>;
};
/** Arma de um golpe pela pose. */
function weaponOfPose(pose: string): ArenaWeapon | null {
  if (["jab", "cross", "hook", "upper"].includes(pose)) return "socos";
  if (pose === "elbow" || pose === "jumpElbow") return "cotovelos";
  if (pose === "knee" || pose === "jumpKnee") return "joelhos";
  if (pose.startsWith("kick") || pose === "teep" || pose === "jumpKick") return "chutes";
  if (pose === "sweep") return "clinch";
  return null;
}
/** Muito perto, o jab e o direto do Muay Thai saem como cotovelada. */
const ELBOW_RANGE = 48;
const CLOSE_ELBOW: MoveDef = { label: "COTOVELADA", s: 5, a: 3, r: 12, dmg: 10, st: 10, stun: 20, push: 6, reach: 50, pose: "elbow", wind: "elbowW", hy: 124, chain: ["cross", "kickF"] };
/** Reinos: a arma do reino faz +50% de dano. */
const FOCUS_BONUS = 1.5;
type FState = "idle" | "walk" | "attack" | "block" | "hit" | "ko" | "win" | "air" | "down" | "clinch"
  /** Regras avançadas (Modo História): a esquivar-se, a agarrar a perna, com a perna agarrada. */ | "dodge" | "catch" | "caught";

/** Clinch (Muay Thai): agarrados, cada toque é uma joelhada; quem der mais joelhadas atira o outro ao chão. */
const CLINCH_FRAMES = 150;
const CLINCH_RANGE = 60;
const CLINCH_KNEE_DMG = 2.4;
/** Modo treino: o saco fica sempre neste sítio. */
const BAG_X = 330;

export type Fighter = {
  side: "p" | "c"; x: number; vx: number; face: 1 | -1; hp: number; hpLag: number; st: number; sp: number;
  state: FState; t: number; move: MoveDef | null; moveName: ArenaMoveName | null; hitDone: boolean; stunFor: number;
  /** Lenda da escola: quase imbatível (ver LEGEND_*). */ legend: boolean;
  /** Boxe e Jiu-Jitsu não têm salto. */ noJump: boolean;
  /** Altura do salto (px) e velocidade vertical. */ h: number; vh: number; airUsed: boolean;
  flash: number; walkT: number; exhausted: boolean;
  /** Nível de cada golpe (0 = trancado; ver techniques.ts). */ tech: Partial<Record<EngineTechKey, TechLevel>>; air: Record<AirMove, MoveDef>;
  /** Frames que faltam da joelhada no clinch (para a pose). */ kneeT: number; combo: number; comboT: number;
  /** Regras avançadas (ver story-moves.ts). Golpes por distância e direção: */ variants: Partial<Record<VariantName | "elbow", MoveDef>>;
  /** Quadro em que tocou em DEFENDER e em que o largou. */ blockAt: number; blockOff: number; wasBlock: boolean; wasDodge: boolean;
  dodge: DodgeKind; dodgeCd: number;
  /** Quadros que restam para contra-atacar. */ counterT: number;
  /** Última defesa no tempo certo (para o desenho). */ guard: "perfect" | "shin" | null; guardT: number;
  /** Comandos por gestos: esquiva a entrar, canela levantada e quadros da parada. */ slip?: boolean; shinUp?: boolean; parryT?: number;
  mods: Mods; moves: Record<ArenaMoveName, MoveDef>; stats: FighterStats;
};

export type Fx =
  | { kind: "spark"; x: number; y: number; vx: number; vy: number; color: string; t: number }
  | { kind: "text"; x: number; y: number; text: string; color: string; size: number; t: number }
  | { kind: "confetti"; x: number; y: number; vx: number; vy: number; color: string; t: number }
  /** Faísca em estrela no ponto do golpe (só a desenha o boneco HD do Modo História). */
  | { kind: "star"; x: number; y: number; big: boolean; t: number };

export type ArenaInput = { /** Direção premida com o golpe. */ dir?: MoveDir; left?: boolean; right?: boolean; block?: boolean; want?: ArenaMoveName | null; used?: () => void; jump?: boolean; jumped?: () => void };

export type ArenaPhase = "intro" | "fight" | "ko" | "victory" | "end";
/** Sons que o motor pede ao ecrã (o som em si vive em sound.ts). */
export type SfxName = "whoosh" | "special" | "hit" | "heavy" | "block" | "bell" | "ko" | "win" | "lose" | "crack" | "smash" | "perfect";

/** Finalizações do Jiu-Jitsu: cada tentativa sai uma (com a sua pose). */
const SUBMISSIONS: { word: string; pose: PoseName; /** No boneco em vetor (ver SUBMITS em vector/animator.ts). */ anim: string }[] = [
  { word: "ARMBAR!", pose: "submitLeg", anim: "armbar" },
  { word: "TRIÂNGULO!", pose: "submitChoke", anim: "armbar" },
  { word: "KIMURA!", pose: "submit", anim: "mount" },
  { word: "MATA-LEÃO!", pose: "submitChoke", anim: "mount" },
  { word: "CHAVE DE PÉ!", pose: "submitLeg", anim: "footlock" },
];
export type ArenaResult = { won: boolean; roundsWon: number; roundsLost: number; durationSec: number; stats: FighterStats; /** Modalidade com que o jogador lutou. */ modality?: ArenaModality };
export type ArenaEngineOpts = {
  training?: boolean;
  /** Reinos: arma em foco (+50% de dano). */ focus?: ArenaWeapon | null;
  /** Modo História: o mestre fica furioso a partir do segundo round (mais rápido e agressivo). */ rage?: boolean;
  /** Regras novas (por agora só admins): golpes por distância e direção, defesa perfeita, esquivas e contra-ataque. */ advanced?: boolean;
};
export type ArenaHooks = {
  message?: (title: string, sub: string) => void;
  buzz?: (pattern: number | number[]) => void;
  sfx?: (name: SfxName) => void;
  /** Fim da celebração: o combate acabou mesmo. */
  end?: (r: ArenaResult) => void;
};

/** Golpe exato dentro do botão; "base" = o normal. */
export type MoveForce = VariantName | "elbow" | "base";

export const ARENA_W = 480;
export const ARENA_FLOOR = 246;

export class ArenaEngine {
  frame = 0;
  t = 0;
  phase: ArenaPhase = "intro";
  round = 1;
  wins = { p: 0, c: 0 };
  timer = 45 * 60;
  fx: Fx[] = [];
  shake = 0;
  paused = false;
  /** Congela o combate uns frames no impacto do especial (hit-stop). */
  hitStop = 0;
  /** Flash branco no ecrã (frames restantes). */
  flashT = 0;
  p!: Fighter;
  c!: Fighter;
  keys: { left?: boolean; right?: boolean; block?: boolean } = {};
  protected buf: { name: ArenaMoveName; t: number; dir: MoveDir; /** Golpe exato pedido (gestos); sem ele, escolhe-se pela distância e direção. */ force?: MoveForce; /** Quando foi pedido (gestos). */ born?: number } | null = null;
  protected jumpBuf: number | null = null;
  protected ai: { cd: number; plan: "left" | "right" | null; blockT: number; sawAttack: boolean; next: ArenaMoveName | null; /** Esta defesa sai perfeita. */ perfect: boolean;
    /** Golpe exato que escolheu (estilo do adversário); "base" = o normal do botão. */ force?: MoveForce } = { cd: 0, plan: null, blockT: 0, sawAttack: false, next: null, perfect: false };
  private roundWinner: "p" | "c" = "p";
  /** «KO!» ou «TEMPO!» (o boneco HD desenha o K.O. grande no ecrã). */
  koType = "KO!";
  private fightFrames = 0;
  private lastMsg = "";
  /** Clinch em curso (os dois lutadores agarrados). */
  clinch: { t: number; taps: { p: number; c: number } } | null = null;
  /** Perna agarrada em curso: quem agarra (`by`) e quem chutou (`of`). */
  hold: { t: number; by: Fighter; of: Fighter } | null = null;
  /** Modo treino: o adversário é um saco (não ataca, não cai, recupera; sem tempo nem resultado). */
  readonly training: boolean;
  /** Balanço do saco (ângulo e velocidade). */
  bag = { a: 0, v: 0, hits: 0, best: 0 };
  /** Reinos: arma em foco. */
  readonly focus: ArenaWeapon | null;
  /** Modo História: mestre furioso no segundo round. */
  readonly rage: boolean;
  /** Regras avançadas do Modo História. */
  readonly advanced: boolean;
  /** Estilo do adversário no Modo História: golpes preferidos e ponto fraco. */
  protected readonly style: FoeStyle | null;
  /** 0 (aprendiz) a 1 (mestre): quanto a CPU usa as regras avançadas. */
  protected readonly skill: number;

  constructor(
    private player: ArenaFighterSetup,
    private opponent: ArenaFighterSetup & { ai: ArenaAiProfile },
    protected hooks: ArenaHooks = {},
    opts: ArenaEngineOpts = {}
  ) {
    this.training = !!opts.training;
    this.focus = opts.focus ?? null;
    this.rage = !!opts.rage;
    this.advanced = !!opts.advanced;
    this.style = this.advanced ? opponent.fight ?? null : null;
    this.skill = Math.max(0, Math.min(1, (26 - opponent.ai.react) / 18));
    this.resetRound(true);
  }

  private makeFighter(side: "p" | "c", setup: ArenaFighterSetup, stats?: FighterStats): Fighter {
    const modality = setup.moveset ?? "muaythai";
    const tech = engineTechLevels(setup.techniques, modality);
    // Prata: +8% de dano; ouro: +15% e um frame mais rápido a sair.
    const tune = (m: MoveDef, key: EngineTechKey): MoveDef => {
      const lv = tech[key] ?? 1;
      return lv < 2 ? m : { ...m, dmg: m.dmg * (lv === 3 ? 1.15 : 1.08), s: lv === 3 ? Math.max(2, m.s - 1) : m.s };
    };
    const base = MOVESETS[modality];
    const moves = { jab: tune(base.jab, "jab"), cross: tune(base.cross, "cross"), kickF: tune(base.kickF, "kickF"), kickR: tune(base.kickR, "kickR"), sweep: tune(base.sweep, "sweep") };
    const air = { jumpElbow: tune(AIR_MOVES.jumpElbow, "jumpElbow"), jumpKnee: tune(AIR_MOVES.jumpKnee, "jumpKnee"), jumpKick: tune(AIR_MOVES.jumpKick, "jumpKick") };
    const variants: Fighter["variants"] = {};
    if (this.advanced && modality === "muaythai") {
      variants.elbow = tune(CLOSE_ELBOW, "jab");
      for (const [k, { button, ...m }] of Object.entries(VARIANTS) as [VariantName, (typeof VARIANTS)[VariantName]][]) variants[k] = tune(m, button);
    }
    return {
      variants, blockAt: -999, blockOff: -999, wasBlock: false, wasDodge: false, dodge: "back", dodgeCd: 0, counterT: 0, guard: null, guardT: 0,
      tech, air,
      legend: !!setup.legend,
      noJump: (setup.moveset ?? "muaythai") !== "muaythai",
      side, x: side === "p" ? 170 : 310, vx: 0, face: side === "p" ? 1 : -1, hp: 100, hpLag: 100, st: 100, sp: 0,
      state: "idle", t: 0, move: null, moveName: null, hitDone: false, stunFor: 0, h: 0, vh: 0, airUsed: false, flash: 0, walkT: 0, exhausted: false, combo: 0, comboT: 0, kneeT: 0,
      mods: setup.legend ? { tecnico: LEGEND_BONUS, tatico: LEGEND_BONUS, fisico: LEGEND_BONUS, mental: LEGEND_BONUS, teorico: LEGEND_BONUS } : toMods(setup.attrs), moves: { ...moves, special: specialMove(setup.special) },
      stats: stats ?? { thrown: 0, landed: 0, blocked: 0, specials: 0, dmg: 0, bestCombo: 0, weapons: {} },
    };
  }

  private resetRound(first = false) {
    this.p = this.makeFighter("p", this.player, first ? undefined : this.p.stats);
    this.c = this.makeFighter("c", this.opponent, first ? undefined : this.c.stats);
    this.phase = "intro"; this.t = 0; this.timer = 45 * 60; this.fx = []; this.buf = null; this.clinch = null; this.hold = null;
    if (this.advanced) this.ai = { cd: 0, plan: null, blockT: 0, sawAttack: false, next: null, perfect: false };
    if (this.training) this.c.x = BAG_X;
    if (this.rage && !first && this.round >= 2) this.float(this.c.x, 96, "FÚRIA!", "#f87171", 14);
  }

  // ---------- entrada
  press(k: ArenaMoveName | "left" | "right" | "block" | "jump") {
    if (k === "jump") { this.jumpBuf = this.frame; return; }
    if (k === "left" || k === "right" || k === "block") this.keys[k] = true;
    else this.buf = { name: k, t: this.frame, dir: this.dirOf(this.p, this.keys) };
  }
  release(k: ArenaMoveName | "left" | "right" | "block" | "jump") {
    if (k === "left" || k === "right" || k === "block") this.keys[k] = false;
  }
  /** Direção premida, em relação ao adversário. */
  private dirOf(f: Fighter, i: ArenaInput): MoveDir {
    const d = (i.right ? 1 : 0) - (i.left ? 1 : 0);
    return !this.advanced || d === 0 ? null : d === f.face ? "forward" : "back";
  }
  clearKeys() { this.keys = {}; this.buf = null; }
  togglePause() { if (this.phase === "fight") this.paused = !this.paused; }

  private msg(title: string, sub = "") {
    const k = `${title}|${sub}`;
    if (k === this.lastMsg) return;
    this.lastMsg = k;
    this.hooks.message?.(title, sub);
  }
  protected float(x: number, y: number, text: string, color: string, size = 12) { this.fx.push({ kind: "text", x, y, text, color, size, t: 0 }); }
  private burst(x: number, y: number, color: string, big = false) {
    this.fx.push({ kind: "star", x, y, big, t: 0 });
    for (let i = 0; i < 6; i++) this.fx.push({ kind: "spark", x, y, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 3 - 0.5, color, t: 0 });
  }

  // ---------- regras
  protected canAct(f: Fighter) { return f.state === "idle" || f.state === "walk" || f.state === "block"; }
  private canChain(f: Fighter, name: ArenaMoveName) { return f.state === "attack" && !!f.move && f.t > f.move.s + f.move.a && f.move.chain.includes(name); }

  /** Golpe trancado no livro de técnicas: avisa o jogador. */
  private locked(f: Fighter, key: EngineTechKey): boolean {
    if ((f.tech[key] ?? 1) > 0) return false;
    if (f.side === "p") this.float(f.x, 120, "🔒 treina para desbloquear", "#94a3b8", 8);
    return true;
  }

  private startAir(f: Fighter, name: AirMove) {
    if (this.locked(f, name)) { f.airUsed = true; return; }
    const m = f.air[name];
    if (f.exhausted || f.st < m.st * 0.5) return;
    f.st = Math.max(0, f.st - m.st * (f.legend ? LEGEND_STAMINA_COST : 1)); if (f.st <= 0) f.exhausted = true;
    f.state = "attack"; f.move = m; f.moveName = null; f.t = 0; f.hitDone = false; f.airUsed = true; f.stats.thrown++;
    this.hooks.sfx?.("whoosh");
  }

  /** Muay Thai: agarrar para o clinch (só de perto e com o adversário de pé). quiet = sem aviso se não der. */
  private tryClinch(f: Fighter, quiet = false): boolean {
    const o = f === this.p ? this.c : this.p;
    const standing = o.state === "idle" || o.state === "walk" || o.state === "block" || o.state === "hit" || (o.state === "attack" && !o.move?.air);
    if (this.training || Math.abs(o.x - f.x) > CLINCH_RANGE || !standing || o.h > 0 || f.exhausted || f.st < 10) {
      if (f.side === "p" && !quiet) this.float(f.x, 120, this.training ? "só em combate" : "chega-te mais!", "#94a3b8", 8);
      return false;
    }
    f.st -= 6;
    for (const x of [this.p, this.c]) { x.state = "clinch"; x.t = 0; x.move = null; x.moveName = null; x.vx = 0; x.kneeT = 0; }
    const mid = (this.p.x + this.c.x) / 2, dir = Math.sign(this.c.x - this.p.x) || 1;
    this.p.x = Math.max(54, Math.min(ARENA_W - 54, mid - dir * 20)); this.c.x = this.p.x + dir * 40;
    this.p.face = dir as 1 | -1; this.c.face = -dir as 1 | -1;
    this.clinch = { t: 0, taps: { p: 0, c: 0 } };
    this.countWeapon(f, "clinch");
    this.float(mid, 104, "CLINCH!", "#fde047", 14);
    if (f.side === "p" || o.side === "p") this.float(mid, 122, "toca nos golpes depressa!", "#ffffff", 8);
    this.hooks.sfx?.("block");
    return true;
  }

  private countWeapon(f: Fighter, w: ArenaWeapon | null) {
    if (!w) return;
    const ws = (f.stats.weapons ??= {});
    ws[w] = (ws[w] ?? 0) + 1;
  }

  /** Uma joelhada dentro do clinch. */
  private clinchKnee(a: Fighter, d: Fighter) {
    a.kneeT = 8; a.stats.thrown++; a.stats.landed++;
    this.countWeapon(a, "joelhos");
    let dmg = CLINCH_KNEE_DMG * (1 + a.mods.tecnico + a.mods.fisico);
    if (this.focus === "joelhos" || this.focus === "clinch") dmg *= FOCUS_BONUS;
    if (a.legend) dmg *= LEGEND_DAMAGE_DEALT;
    if (d.legend) dmg *= LEGEND_DAMAGE_TAKEN;
    d.hp = Math.max(0, d.hp - dmg); d.flash = 4; a.stats.dmg += dmg;
    a.sp = Math.min(100, a.sp + 3 * (1 + a.mods.teorico));
    this.burst(d.x - a.face * 8, 150, "#fca5a5");
    this.shake = Math.max(this.shake, 3);
    this.hooks.sfx?.("hit");
    if (a.side === "c") this.hooks.buzz?.(15);
  }

  /** Um passo do clinch: joelhadas por toque; no fim, quem ganhou a disputa atira o outro ao chão. */
  private stepClinch() {
    const cl = this.clinch!, p = this.p, c = this.c;
    cl.t++;
    for (const f of [p, c]) { if (f.kneeT > 0) f.kneeT--; if (f.flash > 0) f.flash--; f.hpLag += (f.hp - f.hpLag) * 0.04; }
    // Jogador: cada golpe carregado é uma joelhada (com um pequeno intervalo).
    if (this.buf && this.frame - this.buf.t <= 10 && p.kneeT === 0) { this.buf = null; cl.taps.p++; this.clinchKnee(p, c); }
    // CPU: ritmo conforme a agressividade (as Lendas são rapidíssimas).
    const rate = this.c.legend ? 0.3 : 0.07 + this.opponent.ai.aggr * 0.1 + c.mods.fisico * 0.1 + ((this.style?.power ?? 1) - 1) * 0.12;
    if (c.kneeT === 0 && Math.random() < rate) { cl.taps.c++; this.clinchKnee(c, p); }
    const ko = p.hp <= 0 ? p : c.hp <= 0 ? c : null;
    if (ko) {
      this.clinch = null;
      for (const f of [p, c]) { f.state = "idle"; f.kneeT = 0; }
      ko.state = "ko"; ko.t = 0; ko.vx = (ko === p ? -1 : 1) * Math.sign(c.x - p.x) * 3; this.hooks.sfx?.("ko");
      return;
    }
    if (cl.t < CLINCH_FRAMES) return;
    const pWins = cl.taps.p > cl.taps.c || (cl.taps.p === cl.taps.c && p.st >= c.st);
    const w = pWins ? p : c, l = pWins ? c : p;
    this.clinch = null;
    for (const f of [p, c]) { f.state = "idle"; f.kneeT = 0; f.t = 0; }
    if (l.legend) { l.state = "hit"; l.stunFor = 18; l.vx = w.face * 3; this.float(l.x, 120, "AGUENTA!", "#fde047", 12); }
    else {
      l.state = "down"; l.stunFor = 60; l.vx = w.face * 3.2;
      this.countWeapon(w, "clinch");
      this.float(l.x, 110, "QUEDA!", "#fde047", 14); this.shake = 10; this.hooks.sfx?.("heavy");
      this.hooks.buzz?.(30);
    }
    this.float((p.x + c.x) / 2, 90, `${cl.taps.p}–${cl.taps.c}`, "#ffffff", 10);
  }

  /** Agarra a perna de um chute ao corpo que vem a caminho. */
  private tryCatch(f: Fighter, o: Fighter): boolean {
    if (o.state !== "attack" || !o.move || o.hitDone || o.h > 0 || !catchable(o.move) || o.t > o.move.s + 1 || Math.abs(o.x - f.x) > o.move.reach + 8) return false;
    this.hold = { t: 0, by: f, of: o };
    f.state = "catch"; o.state = "caught"; o.hitDone = true; o.move = null; o.moveName = null; o.combo = 0; f.stats.blocked++;
    for (const x of [f, o]) { x.t = 0; x.vx = 0; }
    this.float(f.x, 104, "APANHOU A PERNA!", "#7dd3fc", 11);
    this.hooks.sfx?.("block");
    return true;
  }

  /** Golpe que o adversário escolheu: qual é, e o botão que lhe corresponde. */
  private styleInput(k: StyleMove): { name: ArenaMoveName; dir: MoveDir; force?: MoveForce; reach: number } {
    const c = this.c;
    if (k === "clinch") return { name: "sweep", dir: null, reach: CLINCH_RANGE };
    if (k === "sweep") return { name: k, dir: "forward", reach: c.moves.sweep.reach };
    if (k === "elbow") return { name: "jab", dir: null, force: "elbow", reach: CLOSE_ELBOW.reach };
    if (k in VARIANTS) { const v = VARIANTS[k as VariantName]; return { name: v.button, dir: null, force: k as VariantName, reach: v.reach }; }
    return { name: k as ArenaMoveName, dir: null, force: k === "special" ? undefined : "base", reach: c.moves[k as ArenaMoveName].reach };
  }
  /** Escolhe um golpe do estilo que chegue ao adversário (null = nenhum chega). */
  private pickStyle(dist: number): StyleMove | null {
    const s = this.style!, list: [StyleMove, number][] = [];
    const add = (w: FoeStyle["moves"]) => { for (const [k, v] of Object.entries(w) as [StyleMove, number][]) if (dist <= this.styleInput(k).reach) list.push([k, v]); };
    add(s.moves);
    if (this.raging && s.rageMoves) add(s.rageMoves);
    let r = Math.random() * list.reduce((t, [, v]) => t + v, 0);
    for (const [k, v] of list) if ((r -= v) <= 0) return k;
    return null;
  }
  /** Mestre em fúria (a partir do segundo round). */
  get raging() { return this.rage && this.round >= 2; }
  /** O golpe `m` apanha o adversário no ponto fraco? (ver antes de lhe mudar o estado) */
  private weakSpot(d: Fighter, m: MoveDef): number {
    const w = d === this.c ? this.style?.weak : undefined;
    if (!w) return 1;
    const late = d.state === "attack" && !!d.move && d.t > d.move.s + d.move.a;
    const open = w.kind === "move" ? !!w.poses?.includes(m.pose) : w.kind === "recover" ? late : w.kind === "spin" ? late && !!d.move?.spin
      : w.kind === "tired" ? d.exhausted : w.kind === "counter" ? !!m.counter : false;
    return open ? w.bonus : 1;
  }

  /** Perna agarrada: segura, puxa e varre a perna de apoio. */
  private stepHold() {
    const h = this.hold!, { by, of } = h;
    h.t++;
    for (const f of [by, of]) { f.t = h.t; if (f.flash > 0) f.flash--; if (f.guardT > 0) f.guardT--; f.hpLag += (f.hp - f.hpLag) * 0.04; }
    // Afasta-os até à distância da perna esticada.
    const want = 82, d = Math.abs(of.x - by.x), dir = Math.sign(of.x - by.x) || by.face, move = Math.max(-2, Math.min(2, (want - d) / 2));
    by.x = Math.max(34, Math.min(ARENA_W - 34, by.x - dir * move)); of.x = Math.max(34, Math.min(ARENA_W - 34, of.x + dir * move));
    if (h.t < CATCH_FRAMES) return;
    this.hold = null;
    let dmg = CATCH_DAMAGE * (1 + by.mods.tecnico);
    const weak = of === this.c ? this.style?.weak : undefined;
    if (weak?.kind === "catch") { dmg *= weak.bonus; this.float(of.x, 86, "PONTO FRACO!", "#fbbf24", 13); }
    if (by.legend) dmg *= LEGEND_DAMAGE_DEALT;
    if (of.legend) dmg *= LEGEND_DAMAGE_TAKEN;
    of.hp = Math.max(0, of.hp - dmg); of.flash = 6; by.stats.dmg += dmg; by.sp = Math.min(100, by.sp + 12 * (1 + by.mods.teorico));
    this.countWeapon(by, "clinch");
    by.state = "idle"; by.t = 0; of.t = 0; of.vx = by.face * 2.6;
    this.burst(of.x, 214, "#fde047", true); this.float(of.x, 110, "QUEDA!", "#fde047", 14); this.shake = 10;
    this.hooks.sfx?.(of.hp <= 0 ? "ko" : "heavy"); this.hooks.buzz?.(30);
    if (of.hp <= 0) of.state = "ko";
    else if (of.legend) { of.state = "hit"; of.stunFor = 18; }
    else { of.state = "down"; of.stunFor = 64; }
  }

  /** Começa uma esquiva (devolve false se não der). */
  protected startDodge(f: Fighter, kind: DodgeKind): boolean {
    if (f.dodgeCd > 0 || f.exhausted || f.st < DODGE_COST) return false;
    f.st -= DODGE_COST; f.state = "dodge"; f.dodge = kind; f.t = 0; f.dodgeCd = DODGE_FRAMES + 14;
    this.hooks.sfx?.("whoosh");
    return true;
  }

  protected startMove(f: Fighter, name: ArenaMoveName, dir: MoveDir = null): boolean {
    if (name !== "special" && this.locked(f, name)) return false;
    // Regras avançadas: o jogador escolhe entre agarrar (clinch) e a rasteira (para a frente).
    if (this.advanced && name === "sweep" && !f.noJump) {
      if (this.tryCatch(f, f === this.p ? this.c : this.p)) return true;
      if (dir !== "forward") return this.tryClinch(f);
    } else
    // Muay Thai: AGARRAR sorteia entre o clinch e a queda (se o clinch não der, sai a queda).
    if (name === "sweep" && !f.noJump) {
      if (this.training) return this.tryClinch(f);
      if (Math.random() < 0.5 && this.tryClinch(f, true)) return true;
    }
    const o = f === this.p ? this.c : this.p;
    const elbow = !f.noJump && (name === "jab" || name === "cross") && !this.training && Math.abs(o.x - f.x) < ELBOW_RANGE && o.h === 0;
    const force = f === this.c ? this.ai.force : this.buf?.name === name ? this.buf.force : undefined;
    if (f === this.c) this.ai.force = undefined;
    const variant = this.advanced && !f.noJump ? force ? (force === "base" ? null : force) : pickVariant(name, dir, Math.abs(o.x - f.x) < ELBOW_RANGE && o.h === 0) : null;
    let m = variant && f.variants[variant] ? f.variants[variant] : elbow && !force ? { ...CLOSE_ELBOW, dmg: CLOSE_ELBOW.dmg * (f.moves[name].dmg / BASE_MOVES[name].dmg) } : f.moves[name];
    if (this.advanced) {
      // A CPU mais fraca avisa mais: os golpes dela demoram mais uns quadros a sair.
      if (f === this.c) m = { ...m, s: m.s + Math.round((1 - this.skill) * 3) };
      const st = f === this.c ? this.style : null;
      if (st && (st.power || st.stamina || st.recovery || (m.spin && st.weak?.kind === "spin"))) m = { ...m, dmg: m.dmg * (st.power ?? 1), st: m.st * (st.stamina ?? 1), r: Math.round(m.r * (st.recovery ?? 1) * (m.spin && st.weak?.kind === "spin" ? 1.5 : 1)) };
      if (f.counterT > 0) m = { ...m, dmg: m.dmg * COUNTER_BONUS, s: Math.max(2, m.s - 3), counter: true };
    }
    if (m.cost && f.sp < m.cost) { if (f.side === "p") this.float(f.x, 120, "sem ⚡", "#94a3b8", 9); return false; }
    if (f.exhausted || f.st < m.st * 0.5) { if (f.side === "p") this.float(f.x, 120, "sem energia", "#38bdf8", 9); return false; }
    if (m.cost) { f.sp -= m.cost; f.stats.specials++; }
    f.st = Math.max(0, f.st - m.st * (f.legend ? LEGEND_STAMINA_COST : 1)); if (f.st <= 0) f.exhausted = true;
    if (f.exhausted && f === this.c && this.style?.weak?.kind === "tired") this.float(f.x, 96, "SEM FÔLEGO!", "#38bdf8", 12);
    f.counterT = 0;
    f.state = "attack"; f.move = m; f.moveName = name; f.t = 0; f.hitDone = false; f.stats.thrown++;
    if (m.submission) { const sub = SUBMISSIONS[Math.floor(Math.random() * SUBMISSIONS.length)]; f.move = { ...m, pose: sub.pose, word: sub.word, anim: sub.anim }; }
    this.hooks.sfx?.(m.cost ? "special" : "whoosh");
    return true;
  }

  /** Defesa perfeita: tocou em DEFENDER mesmo antes do impacto (o Tático alarga a janela). */
  private isPerfect(d: Fighter): boolean {
    if (!this.advanced) return false;
    if (d === this.c) return this.ai.perfect;
    return this.frame - d.blockAt <= this.perfectFrames(d);
  }
  perfectFrames(f: Fighter) { return Math.round(PERFECT_FRAMES * (1 + f.mods.tatico * 2)); }
  private perfectBlock(a: Fighter, d: Fighter, m: MoveDef) {
    const shin = m.pose === "kickLow";
    d.guard = shin ? "shin" : "perfect"; d.guardT = 18; d.counterT = COUNTER_FRAMES; d.blockAt = -999; d.stats.blocked++;
    d.sp = Math.min(100, d.sp + 8 * (1 + d.mods.teorico));
    if (shin) { a.hp = Math.max(1, a.hp - 4); a.flash = 5; }
    a.state = "hit"; a.t = 0; a.stunFor = 26; a.vx = d.face * 2.2; a.move = null; a.moveName = null; a.combo = 0;
    if (d === this.c) { this.ai.perfect = false; this.ai.blockT = 0; this.ai.cd = 0; }
    const x = d.x + d.face * 14;
    this.burst(x, m.hy, "#7dd3fc", true); this.float(x, 100, shin ? "CANELA!" : "PERFEITO!", "#7dd3fc", 13);
    this.hitStop = 5; this.shake = Math.max(this.shake, 4);
    this.hooks.sfx?.("perfect"); if (d === this.p) this.hooks.buzz?.([15, 20, 15]);
  }

  protected resolveHit(a: Fighter, d: Fighter) {
    const m = a.move!;
    // Esquiva no tempo certo: o golpe passa e abre-se o contra-ataque (quem recua sai do alcance, mas conta na mesma).
    if (d.state === "dodge" && d.t >= DODGE_SAFE[0] && d.t <= DODGE_SAFE[1] && Math.abs(d.x - a.x) <= m.reach + (d.dodge === "back" ? 30 : 0) && evades(d.dodge, m)) {
      a.hitDone = true; a.combo = 0; d.counterT = COUNTER_FRAMES; d.stats.blocked++;
      this.float(d.x, 104, "ESQUIVA!", "#7dd3fc", 11); this.hooks.sfx?.("perfect");
      return;
    }
    if (Math.abs(d.x - a.x) > m.reach) return;
    if (m.submission && d.state !== "down") { a.hitDone = true; if (a.side === "p") this.float(a.x, 120, "derruba primeiro!", "#94a3b8", 8); return; }
    if ((d.state === "down" && !m.submission) || (m.sweep && d.h > 0)) { a.hitDone = true; return; }
    a.hitDone = true;
    const blocked = !m.sweep && d.state === "block" && Math.sign(a.x - d.x) === d.face;
    if (blocked && this.isPerfect(d)) { this.perfectBlock(a, d, m); return; }
    const weak = blocked ? 1 : this.weakSpot(d, m);
    let dmg = m.dmg * (1 + a.mods.tecnico) * weak;
    const weapon = weaponOfPose(m.pose);
    if (this.focus && weapon === this.focus) dmg *= FOCUS_BONUS;
    if (d.hp < 30) dmg *= 1 - d.mods.mental;
    // Lendas: batem mais e aguentam muito mais (entre duas Lendas, anula-se).
    if (a.legend) dmg *= LEGEND_DAMAGE_DEALT;
    if (d.legend) dmg *= LEGEND_DAMAGE_TAKEN;
    // Finalização com o adversário no chão: acaba o round.
    if (m.submission) dmg = d.hp;
    const hx = d.x - a.face * 10, hy = m.hy;
    if (blocked) {
      dmg *= m.air ? 0.45 : 0.15; d.st = Math.max(0, d.st - (m.air ? 12 : 6)); a.sp = Math.min(100, a.sp + 4 * (1 + a.mods.teorico));
      d.vx = a.face * 2.5; d.stats.blocked++; a.combo = 0;
      this.burst(hx, hy, "#93c5fd"); this.float(hx, hy - 16, "DEF", "#93c5fd", 9);
      this.hooks.sfx?.("block");
    } else {
      a.stats.landed++;
      this.countWeapon(a, weapon);
      a.combo = a.comboT > 0 ? a.combo + 1 : 1; a.comboT = 50; a.stats.bestCombo = Math.max(a.stats.bestCombo, a.combo);
      if (a.combo >= 2) dmg *= 1 + Math.min(0.3, (a.combo - 1) * 0.1);
      a.stats.dmg += dmg;
      a.sp = Math.min(100, a.sp + 9 * (1 + a.mods.teorico) * (m.charge ?? 1));
      d.state = m.sweep && !d.legend ? "down" : "hit"; d.t = 0; d.stunFor = m.stun;
      if (m.sweep && !m.throw) { this.float(hx, hy - 30, "QUEDA!", "#fde047", 14); this.shake = 8; } d.vx = a.face * (m.launch ?? m.push / 6); d.flash = 6; d.combo = 0;
      if (m.throw) {
        // Voa por cima de quem projeta e cai do outro lado.
        d.vh = 5.6; d.h = 0.01; d.vx = -a.face * 3.4;
        this.float(hx, hy - 34, "PROJEÇÃO!", "#fde047", 14); this.shake = 12;
      }
      // Especial carregado: o adversário voa até ao outro lado, com congelamento e flash.
      if (m.cost && !m.submission && !m.throw) {
        d.state = "down"; d.t = 0; d.stunFor = d.legend ? 40 : 75;
        d.vh = 4.2; d.h = Math.max(d.h, 0.01); d.vx = a.face * 7.5;
        this.hitStop = 10; this.flashT = 8; this.shake = 18;
        this.hooks.sfx?.("smash"); this.hooks.buzz?.([40, 30, 60]);
      }
      if (m.submission) {
        this.shake = 16; this.float(d.x, 150, "CRACK!", "#ffffff", 16);
        for (let i = 0; i < 10; i++) this.fx.push({ kind: "spark", x: d.x, y: 214, vx: (Math.random() - 0.5) * 6, vy: -Math.random() * 4 - 1, color: i % 2 ? "#ffffff" : "#e5e7eb", t: 0 });
        this.hooks.sfx?.("crack");
      }
      this.burst(hx, hy, m.word ? "#fde047" : "#fca5a5", !!(m.heavy || m.word || m.cost));
      this.float(hx, hy - 18, `-${Math.round(dmg)}`, "#ffffff", 9);
      if (weak > 1) {
        this.float(d.x, 72, "PONTO FRACO!", "#fbbf24", 13); this.shake = Math.max(this.shake, 8);
        // Golpe que o afasta ou lhe tira a base: fica mais tempo aberto.
        if (this.style?.weak?.kind === "move" && d.state === "hit") { d.stunFor += 6; d.vx *= 1.5; }
      }
      if (m.counter) { this.float(a.x, 88, "CONTRA-ATAQUE!", "#7dd3fc", 11); this.shake = Math.max(this.shake, 8); if (!m.cost) this.hitStop = 4; }
      if (m.word) { this.float(hx, hy - 34, m.word, "#fde047", 14); this.shake = 10; }
      else this.shake = Math.max(this.shake, m.dmg >= 10 ? 6 : m.dmg >= 8 ? 4 : 2);
      this.hooks.buzz?.(a.side === "p" ? (m.dmg >= 10 ? 25 : 12) : 30);
      this.hooks.sfx?.(m.heavy || m.word ? "heavy" : "hit");
    }
    d.hp = Math.max(0, d.hp - dmg);
    if (this.training && d === this.c) {
      // O saco só balança: não cai, não voa e enche outra vez quando fica vazio.
      d.state = "hit"; d.t = 0; d.stunFor = 6; d.vx = 0; d.h = 0; d.vh = 0; d.x = BAG_X;
      if (!blocked) { this.bag.v += a.face * Math.min(0.09, 0.012 + m.dmg * 0.004); this.bag.hits++; this.bag.best = Math.max(this.bag.best, Math.round(dmg)); }
      if (d.hp <= 0) { d.hp = 100; d.hpLag = 100; this.float(BAG_X, 90, "SACO NOVO!", "#fde047", 12); }
      return;
    }
    if (d.hp <= 0) { d.state = "ko"; d.t = 0; if (!(m.cost && !m.submission)) d.vx = a.face * 3; this.hooks.sfx?.("ko"); this.hooks.buzz?.([80, 40, 120]); }
  }

  protected updateFighter(f: Fighter, o: Fighter, input: ArenaInput) {
    if (f.state !== "attack") f.face = (Math.sign(o.x - f.x) || f.face) as 1 | -1;
    if (f.state !== "attack") f.st = Math.min(100, f.st + (f.state === "block" ? 0.12 : 0.32) * (1 + f.mods.fisico) * (f.legend ? 2 : 1));
    if (f.exhausted && f.st >= 30) f.exhausted = false;
    if (f.flash > 0) f.flash--;
    if (f.comboT > 0 && --f.comboT === 0) f.combo = 0;
    f.hpLag += (f.hp - f.hpLag) * 0.04;
    // Física do salto: sobe, cai e aterra (um golpe no ar acaba ao tocar no chão).
    if (f.h > 0 || f.vh > 0) {
      f.h += f.vh; f.vh -= GRAVITY;
      if (f.h <= 0) {
        f.h = 0; f.vh = 0; f.airUsed = false;
        if (f.state === "air" || (f.state === "attack" && f.move?.air)) { f.state = "idle"; f.move = null; f.vx = 0; }
      }
    }
    const want = input.want ?? null;
    // Regras avançadas: toque em DEFENDER (defesa perfeita) e DEFENDER + direção (esquiva), contados no momento em que se carrega.
    const moveDir = input.dir ?? null, dodgeDir = this.advanced && input.block ? this.dirOf(f, input) : null, newDodge = dodgeDir && !f.wasDodge ? dodgeDir : null;
    if (this.advanced) {
      if (input.block && !f.wasBlock) f.blockAt = this.frame - f.blockOff > PERFECT_REST ? this.frame : -999;
      if (!input.block && f.wasBlock) f.blockOff = this.frame;
      f.wasBlock = !!input.block; f.wasDodge = !!dodgeDir;
      if (f.counterT > 0) f.counterT--;
      if (f.dodgeCd > 0) f.dodgeCd--;
      if (f.guardT > 0 && --f.guardT === 0) f.guard = null;
    }
    switch (f.state) {
      case "catch": case "caught": break; // ver stepHold
      case "dodge": {
        f.t++;
        f.vx = f.dodge === "back" ? (f.t < 11 ? -f.face * 1.7 : 0) : f.face * 0.3;
        // Desviou-se: pode responder logo.
        if (want && f.counterT > 0 && f.t >= 6 && this.startMove(f, want, moveDir)) { input.used?.(); break; }
        if (f.t >= DODGE_FRAMES) { f.state = "idle"; f.vx = 0; }
        break;
      }
      case "air": {
        if (want && !f.airUsed) { this.startAir(f, AIR_FOR[want]); input.used?.(); }
        break;
      }
      case "ko": f.t++; f.vx *= 0.9; break;
      case "down": {
        // Projetado: voa sem travar até cair; no chão vai abrandando e levanta-se no fim.
        f.t++; f.vx *= f.h > 0 ? 1 : 0.85;
        if (f.t >= f.stunFor && f.h === 0) { f.state = "idle"; f.vx = 0; }
        break;
      }
      case "hit": f.t++; f.vx *= 0.82; if (f.t >= f.stunFor) { f.state = "idle"; f.vx = 0; } break;
      case "attack": {
        f.t++;
        const m = f.move!;
        const rec = Math.round(m.r * (1 - f.mods.tatico));
        if (f.t > m.s && f.t <= m.s + m.a && !f.hitDone) this.resolveHit(f, o);
        if (this.advanced && !f.move) break; // levou uma defesa perfeita
        if (want && this.canChain(f, want)) { if (this.startMove(f, want, moveDir)) input.used?.(); break; }
        if (f.t > m.s + m.a + rec) { f.state = f.h > 0 ? "air" : "idle"; f.move = null; break; }
        if (!m.air) f.vx = f.t <= m.s ? f.face * 0.4 : 0;
        break;
      }
      default: {
        if (input.jump && !f.noJump && f.h === 0 && !f.exhausted && f.st >= 8) {
          const jdir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
          f.state = "air"; f.vh = JUMP_V; f.h = 0.01; f.st -= 6; f.vx = jdir * 1.9; input.jumped?.();
          break;
        }
        if (newDodge && !(want && f.counterT > 0) && this.startDodge(f, newDodge === "back" ? "back" : "duck")) break;
        if (want && this.canAct(f)) { const started = this.startMove(f, want, moveDir); input.used?.(); if (started) break; }
        if (input.block) { f.state = "block"; f.vx = 0; break; }
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir) { f.state = "walk"; f.vx = dir * (dir === f.face ? 1.6 : 1.25); f.walkT++; }
        else { f.state = "idle"; f.vx = 0; }
      }
    }
    const nx = f.x + f.vx;
    if ((nx < 34 || nx > ARENA_W - 34) && Math.abs(f.vx) > 3 && (f.state === "down" || f.state === "ko")) {
      f.vx = -f.vx * 0.35;
      this.shake = Math.max(this.shake, 10);
      this.burst(nx < 34 ? 36 : ARENA_W - 36, ARENA_FLOOR - 50 - f.h, "#ffffff");
      this.hooks.sfx?.("heavy");
    }
    f.x = Math.max(34, Math.min(ARENA_W - 34, f.x + f.vx));
  }

  private separate() {
    const a = this.p, b = this.c, d = b.x - a.x;
    if (Math.abs(d) < 40 && a.h === 0 && b.h === 0) {
      const push = ((40 - Math.abs(d)) / 2) * (Math.sign(d) || 1);
      a.x = Math.max(34, Math.min(ARENA_W - 34, a.x - push));
      b.x = Math.max(34, Math.min(ARENA_W - 34, b.x + push));
    }
  }

  protected cpuInput(): ArenaInput {
    const c = this.c, p = this.p, ai = this.ai;
    ai.force = undefined;
    const base = this.opponent.ai;
    const style = this.style;
    const D = this.raging ? { ...base, react: Math.max(5, Math.round(base.react * 0.7)), aggr: Math.min(0.95, base.aggr + 0.12) } : base;
    const inp: ArenaInput = {};
    const dist = Math.abs(p.x - c.x);
    const toward = p.x > c.x ? "right" : "left", away = toward === "right" ? "left" : "right";
    if (c.state === "air") {
      if (!c.airUsed && dist < 82 && c.vh < 2) inp.want = Math.random() < 0.45 ? "kickR" : Math.random() < 0.5 ? "kickF" : "jab";
      return inp;
    }
    if (p.state === "down" && dist < 60 && c.sp >= 50 && c.moves.special.submission) { inp.want = "special"; return inp; }
    if (ai.next && this.canChain(c, ai.next)) {
      inp.want = ai.next;
      const more = style?.flow?.[ai.next];
      ai.next = more && Math.random() < D.combo ? more : null; ai.force = undefined;
      return inp;
    }
    if (ai.blockT > 0) { ai.blockT--; inp.block = true; return inp; }
    ai.perfect = false;
    // Abriu-se o contra-ataque: responde, tanto mais vezes quanto melhor for.
    if (this.advanced && c.counterT > 0 && c.state !== "attack" && dist < 66 && Math.random() < 0.03 + this.skill * 0.09) {
      const r = style?.reply ? this.styleInput(style.reply) : null;
      if (r && dist <= r.reach) { inp.want = r.name; inp.dir = r.dir; ai.force = r.force; } else inp.want = Math.random() < 0.6 ? "cross" : "kickR";
      return inp;
    }
    if (p.state === "attack" && p.move && p.t < p.move.s && dist < p.move.reach + 6 && !ai.sawAttack) {
      ai.sawAttack = true;
      if (this.advanced) {
        const m = p.move, smart = this.skill;
        if (style?.weak?.kind === "move" && style.weak.poses?.includes(m.pose) && Math.random() < 0.8) return inp;
        if (style?.reads?.pose === m.pose && evades("duck", m) && Math.random() < style.reads.chance) { inp.block = true; inp[toward] = true; return inp; }
        if (!c.noJump && catchable(m) && dist <= m.reach && Math.random() < 0.05 + smart * 0.15) { inp.want = "sweep"; return inp; }
        if (Math.random() < D.block) {
          const kind: DodgeKind | null = evades("duck", m) && Math.random() < 0.5 ? "duck" : evades("back", m) ? "back" : null;
          if (kind && Math.random() < 0.08 + smart * 0.22) { inp.block = true; inp[kind === "duck" ? toward : away] = true; return inp; }
          ai.perfect = Math.random() < 0.04 + smart * 0.18;
          ai.blockT = 14 + Math.random() * 10; inp.block = true; return inp;
        }
      } else if (Math.random() < D.block) { ai.blockT = 14 + Math.random() * 10; inp.block = true; return inp; }
    }
    if (p.state !== "attack") ai.sawAttack = false;
    if (ai.cd > 0) { ai.cd--; if (ai.plan) inp[ai.plan] = true; return inp; }
    ai.cd = D.react + Math.floor(Math.random() * 10); ai.plan = null;
    if (c.exhausted || (c.st < 15 && style?.weak?.kind !== "tired")) { ai.plan = away; return inp; }
    if (D.jump && dist > 58 && dist < 115 && p.state !== "attack" && Math.random() < D.jump) { inp.jump = true; inp[toward] = true; ai.cd = 6; return inp; }
    if (style?.range === "far" && dist < 52 && Math.random() < 0.35) { ai.plan = away; return inp; }
    // Quem luta colado entra com um golpe comprido (ou a agarrar) em vez de vir só a andar.
    const entering = style?.range === "close" && dist > 50 && dist <= 68;
    if (entering && Math.random() < D.aggr * 0.85) {
      const q = this.styleInput(dist <= CLINCH_RANGE && style.moves.clinch && Math.random() < 0.4 ? "clinch" : Math.random() < 0.5 ? "cross" : "kickR");
      inp.want = q.name; inp.dir = q.dir; ai.force = q.force; ai.cd = Math.floor(D.react / 3); ai.plan = toward;
      return inp;
    }
    if (entering || dist > (D.close ? 46 : 68)) ai.plan = toward;
    else if (Math.random() < D.aggr) {
      const r = Math.random(), pick = style && r >= 0.2 && Math.random() < 0.85 ? this.pickStyle(dist) : null;
      if (pick) {
        const q = this.styleInput(pick), next = style?.flow?.[q.name];
        inp.want = q.name; inp.dir = q.dir; ai.force = q.force;
        if (next && Math.random() < D.combo) ai.next = next;
        ai.cd = Math.floor(D.react / 2);
        return inp;
      }
      if (c.sp >= 50 && r < 0.2) inp.want = "special";
      else if (Math.random() < D.kickBias) inp.want = Math.random() < 0.55 ? "kickF" : "kickR";
      else inp.want = Math.random() < 0.55 ? "jab" : "cross";
      if (dist < 50 && Math.random() < (D.grab ?? 0.15)) inp.want = "sweep";
      if (inp.want === "jab" && Math.random() < D.combo) ai.next = "cross";
      else if (inp.want === "cross" && Math.random() < D.combo / 2) ai.next = "kickR";
      if (this.advanced && inp.want && !c.noJump) inp.dir = this.aiDir(inp.want);
      ai.cd = Math.floor(D.react / 2);
    } else ai.plan = Math.random() < 0.5 ? away : null;
    return inp;
  }

  /** Regras avançadas: direção com que a CPU carrega no golpe (altos, giratórios e rasteiras). */
  private aiDir(name: ArenaMoveName): MoveDir {
    const r = Math.random(), spin = 0.03 + this.skill * 0.09;
    if (name === "sweep") return r < 0.5 ? "forward" : null;
    if (name === "special") return null;
    if (r < spin) return "back";
    return name === "kickR" && r < 0.35 ? "forward" : null;
  }

  protected playerInput(): ArenaInput {
    const want = this.buf && this.frame - this.buf.t <= 10 ? this.buf.name : null;
    const jump = this.jumpBuf != null && this.frame - this.jumpBuf <= 8;
    return { ...this.keys, want, dir: want ? this.buf?.dir ?? null : null, used: () => { this.buf = null; }, jump, jumped: () => { this.jumpBuf = null; } };
  }

  /** Um passo de 1/60 s. */
  step() {
    this.frame++;
    if (this.paused || this.phase === "end") return;
    if (this.flashT > 0) this.flashT--;
    if (this.hitStop > 0) { this.hitStop--; return; }
    this.t++;
    if (this.shake > 0) this.shake--;
    this.fx = this.fx.filter((e) => {
      e.t++;
      if (e.kind === "spark") { e.x += e.vx; e.y += e.vy; e.vy += 0.18; return e.t < 26; }
      if (e.kind === "star") return e.t < 12;
      if (e.kind === "confetti") { e.x += e.vx + Math.sin((e.t + e.x) * 0.15) * 0.6; e.y += e.vy; e.vy = Math.min(1.6, e.vy + 0.03); return e.t < 160; }
      e.y -= 0.5; return e.t < 50;
    });
    if (this.phase === "intro" && this.training) {
      this.msg(this.t < 80 ? "TREINO" : "", this.t < 80 ? "Bate no saco à vontade" : "");
      if (this.t > 80) { this.phase = "fight"; this.buf = null; }
      return;
    }
    if (this.phase === "intro") {
      this.msg(this.t < 70 ? `ROUND ${this.round}` : "LUTEM!", this.t < 70 && this.round === 3 ? "Round decisivo" : "");
      if (this.t === 70) this.hooks.sfx?.("bell");
      if (this.t > 110) { this.phase = "fight"; this.msg(""); this.buf = null; }
      return;
    }
    if (this.phase === "fight") {
      this.fightFrames++;
      if (this.clinch) this.stepClinch();
      else if (this.hold) this.stepHold();
      else {
        this.updateFighter(this.p, this.c, this.playerInput());
        this.updateFighter(this.c, this.p, this.training ? {} : this.cpuInput());
        this.separate();
      }
      if (this.training) {
        // O saco não sai do sítio: quem estiver encostado fica do lado de fora.
        this.c.x = BAG_X;
        if (Math.abs(this.p.x - BAG_X) < 40 && this.p.h === 0) this.p.x = this.p.x < BAG_X ? BAG_X - 40 : Math.min(ARENA_W - 34, BAG_X + 40);
        this.bag.a += this.bag.v; this.bag.v = (this.bag.v - this.bag.a * 0.02) * 0.96;
        return;
      }
      this.timer--;
      const ko = this.p.state === "ko" || this.c.state === "ko";
      if (ko || this.timer <= 0) {
        const pw = ko ? this.c.state === "ko" : this.p.hp >= this.c.hp;
        this.roundWinner = pw ? "p" : "c"; this.wins[this.roundWinner]++;
        this.phase = "ko"; this.t = 0; this.koType = ko ? "KO!" : "TEMPO!";
        if (this.clinch) { this.clinch = null; for (const f of [this.p, this.c]) if (f.state === "clinch") f.state = "idle"; }
        if (this.hold) { this.hold = null; for (const f of [this.p, this.c]) if (f.state === "catch" || f.state === "caught") f.state = "idle"; }
      }
      return;
    }
    if (this.phase === "ko") {
      this.updateFighter(this.p, this.c, {}); this.updateFighter(this.c, this.p, {});
      this.msg(this.koType, this.roundWinner === "p" ? `${this.player.name} ganha o round` : `${this.opponent.name} ganha o round`);
      if (this.t > 150) {
        this.msg("");
        if (this.wins.p === 2 || this.wins.c === 2) {
          // Celebração: o vencedor ergue os braços; confettis se ganhaste.
          const won = this.wins.p === 2;
          const winner = won ? this.p : this.c;
          winner.state = "win"; winner.t = 0; winner.vx = 0;
          this.phase = "victory"; this.t = 0;
          this.msg(won ? "VITÓRIA!" : "DERROTA", won ? `${this.wins.p}–${this.wins.c} · ${this.player.name} vence!` : `${this.opponent.name} vence ${this.wins.c}–${this.wins.p}`);
          this.hooks.sfx?.(won ? "win" : "lose");
        } else { this.round++; this.resetRound(); }
      }
      return;
    }
    if (this.phase === "victory") {
      for (const f of [this.p, this.c]) { f.t++; f.vx *= 0.9; f.x = Math.max(34, Math.min(ARENA_W - 34, f.x + f.vx)); }
      if (this.wins.p === 2 && this.t % 2 === 0 && this.t < 120) {
        const colors = ["#fde047", "#f97316", "#22c55e", "#38bdf8", "#f472b6", "#ffffff"];
        for (let i = 0; i < 3; i++) {
          this.fx.push({ kind: "confetti", x: Math.random() * ARENA_W, y: -6, vx: (Math.random() - 0.5) * 1.2, vy: 0.6 + Math.random(), color: colors[Math.floor(Math.random() * colors.length)], t: 0 });
        }
      }
      if (this.t > 190) {
        this.phase = "end";
        this.msg("");
        this.hooks.end?.({ won: this.wins.p === 2, roundsWon: this.wins.p, roundsLost: this.wins.c, durationSec: Math.round(this.fightFrames / 60), stats: this.p.stats, modality: this.player.moveset ?? "muaythai" });
      }
    }
  }

  /** Pose a desenhar para cada lutador neste passo. */
  poseOf(f: Fighter): PoseName {
    if (f.state === "win") return "victory";
    if (f.state === "dodge") return "block";
    if (f.state === "catch") return "grip";
    if (f.state === "caught") return "kickMid";
    if (f.state === "clinch") return f.kneeT > 0 ? "knee" : "grip";
    if (f.state === "air") return "jump";
    if (f.state === "down") return "hit";
    if (f.state === "walk") return Math.floor(f.walkT / 9) % 2 ? "walk" : "idle";
    if (f.state === "block") return "block";
    if (f.state === "hit") return "hit";
    if (f.state === "attack" && f.move) return f.t <= f.move.s ? f.move.wind : f.t <= f.move.s + f.move.a + 3 ? f.move.pose : f.move.wind;
    return "idle";
  }
}
