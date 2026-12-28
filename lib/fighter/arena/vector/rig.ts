/**
 * Boneco em vetor da Arena: esqueleto e poses (vindos do mockup H, 2026-12-28).
 * Cada pose são ângulos em graus: 0 = para baixo, 90 = para a frente, 180 = para cima.
 * F = lado da frente, B = lado de trás. Unidades = píxeis de jogo (o boneco mede ~140). Sem DOM.
 */
export type Pose = {
  lean: number; head: number;
  /** Braços: u = braço, f = antebraço. */ uF: number; fF: number; uB: number; fB: number;
  /** Pernas: t = coxa, s = canela, ft = pé. */ tF: number; sF: number; ftF: number; tB: number; sB: number; ftB: number;
  /** Desvio horizontal e altura do chão. */ dx: number; air: number;
  /** Rotação do corpo: 0 de perfil, 1 anca toda virada (a anca que chuta passa para a frente). */ tw: number;
  /** Antebraço da frente encurtado (perspetiva). */ xF: number;
  /** Giratórios, em graus: volta do corpo e da cabeça (que roda primeiro, para ver o alvo). */ spin: number; hs: number;
};
export type Pt = { x: number; y: number };
/** Pé de apoio (H = anca: os dois pés podem mexer). */
export type Anchor = "F" | "B" | "H";

export const GUARD: Pose = { lean: 7, head: 4, uF: 58, fF: 152, uB: 42, fB: 162, tF: 30, sF: 0, ftF: 90, tB: -14, sB: -38, ftB: 68, dx: 0, air: 0, tw: 0, xF: 1, spin: 0, hs: 0 };
export const POSE_KEYS = Object.keys(GUARD) as (keyof Pose)[];
const P = (o: Partial<Pose>): Pose => ({ ...GUARD, ...o });

const DOWN = P({ lean: -90, head: -4, uF: -105, fF: -88, uB: -96, fB: -84, tF: 128, sF: 38, ftF: 92, tB: 91, sB: 88, ftB: 165, dx: -16 });

export const VPOSES = {
  guard: GUARD,
  // Socos e cotovelo
  jab0: P({ lean: 2, uF: 40, fF: 150, tF: 24, sF: -6 }),
  jab: P({ lean: 10, head: -4, uF: 109, fF: 112, uB: 48, fB: 164, tF: 40, sF: 4, tB: -24, sB: -42, ftB: 55 }),
  dir0: P({ lean: 3, tw: -0.15, uB: 22, fB: 150, tB: -10, sB: -42 }),
  dir: P({ lean: 13, head: -6, tw: 0.85, uF: 66, fF: 164, uB: 109, fB: 112, tF: 40, sF: 4, tB: -26, sB: -36, ftB: 38 }),
  hook0: P({ lean: 5, tw: 0.3, uF: 8, fF: 105 }),
  hook: P({ lean: 5, head: -4, tw: -0.75, uF: 120, fF: 92, xF: 0.8, uB: 46, fB: 166, tF: 34, sF: -4, ftF: 62, tB: -18, sB: -34 }),
  upper0: P({ lean: 18, tw: -0.1, tF: 52, sF: -16, tB: 0, sB: -62, uB: 4, fB: 72 }),
  upper: P({ lean: 0, head: -4, tw: 0.6, uF: 62, fF: 160, uB: 56, fB: 160, tF: 26, sF: 0, tB: -20, sB: -24, ftB: 42 }),
  elbow0: P({ lean: 3, tw: -0.1, uB: 36, fB: 170, tB: -10, sB: -44 }),
  elbow: P({ lean: 9, head: -6, tw: 0.95, uF: 58, fF: 158, uB: 126, fB: 264, tF: 38, sF: 2, tB: -28, sB: -42, ftB: 40 }),
  upElbow0: P({ lean: 16, tw: -0.05, tF: 50, sF: -14, tB: 0, sB: -60, uB: 8, fB: 150 }),
  upElbow: P({ lean: 0, head: -6, tw: 0.7, uF: 58, fF: 158, uB: 142, fB: 308, tF: 44, sF: -16, tB: -22, sB: -26, ftB: 42 }),
  // Giratórios: a volta completa vai de 0 a -360
  spin0: P({ lean: -4, spin: -95, hs: -120, uF: 36, fF: 140, uB: 18, fB: 125, tF: 14, sF: -8, ftF: 30, tB: 8, sB: -22, ftB: 30 }),
  spinArm: P({ lean: 3, spin: -150, hs: -265, uF: 42, fF: 158, uB: 34, fB: 165, tF: 18, sF: -10, ftF: -30, tB: 2, sB: -26, ftB: 40 }),
  backfist: P({ lean: 4, spin: -240, hs: -350, uF: 36, fF: 158, uB: 110, fB: 113, tF: 32, sF: -2, ftF: -20, tB: -18, sB: -32, ftB: 50 }),
  spinElbow: P({ lean: 7, spin: -238, hs: -350, uF: 36, fF: 158, uB: 120, fB: 262, tF: 38, sF: 0, ftF: -20, tB: -22, sB: -36, ftB: 50 }),
  spinLeg: P({ lean: -30, head: 12, spin: -165, hs: -260, uF: 20, fF: 195, uB: 0, fB: 190, tF: -4, sF: 8, ftF: -70, tB: 12, sB: 82, ftB: 10 }),
  spinBody: P({ lean: -50, head: 24, spin: -190, hs: -345, uF: 15, fF: 200, uB: 0, fB: 200, tF: -6, sF: 10, ftF: -75, tB: 88, sB: 92, ftB: 14 }),
  spinHead: P({ lean: -56, head: 28, spin: -205, hs: -345, uF: 30, fF: 170, uB: -20, fB: 150, tF: -4, sF: 6, ftF: -65, tB: 130, sB: 136, ftB: 70 }),
  spinOut: P({ lean: -8, spin: -285, hs: -360, uF: 40, fF: 150, uB: 20, fB: 140, tF: 16, sF: -6, ftF: 40, tB: 14, sB: -30, ftB: 40 }),
  spinEnd: P({ spin: -360, hs: -360 }),
  // Pernas
  low0: P({ lean: 0, uB: 20, fB: 120, tF: 12, sF: -4, ftF: 80, tB: 28, sB: -55, ftB: 0, tw: 0.25 }),
  low: P({ lean: -20, head: 14, uF: 80, fF: 158, uB: -38, fB: -18, tF: 8, sF: -10, ftF: 55, tB: 60, sB: 70, ftB: 88, tw: 0.9 }),
  high0: P({ lean: -14, head: 8, uB: 0, fB: 70, tF: 8, sF: -6, ftF: 70, tB: 88, sB: -5, ftB: 30, tw: 0.45 }),
  mid: P({ lean: -30, head: 20, tw: 0.95, uF: 80, fF: 158, uB: -45, fB: -25, tF: 3, sF: -10, ftF: 50, tB: 98, sB: 104, ftB: 122 }),
  high: P({ lean: -40, head: 26, uF: 85, fF: 160, uB: -48, fB: -28, tF: 2, sF: -12, ftF: 45, tB: 128, sB: 136, ftB: 152, tw: 1 }),
  /** Chute da perna da frente, à coxa (não existe no mockup). */
  front0: P({ lean: -4, head: 4, tF: 68, sF: -14, ftF: 50, tB: -4, sB: -18, ftB: 72, tw: -0.2 }),
  front: P({ lean: -16, head: 12, tw: -0.6, uF: 24, fF: 96, uB: 54, fB: 162, tF: 64, sF: 72, ftF: 96, tB: 0, sB: -14, ftB: 62 }),
  teep0: P({ lean: -8, tF: 112, sF: 8, ftF: 80, tB: -2, sB: -14, ftB: 78 }),
  teep: P({ lean: -34, head: 22, tw: -0.4, uF: 8, fF: 55, uB: 52, fB: 160, tF: 92, sF: 95, ftF: 152, tB: 2, sB: -14, ftB: 64 }),
  knee0: P({ lean: 8, uF: 88, fF: 112, uB: 78, fB: 112, tF: 20, sF: -6, tB: -6, sB: -70, ftB: 20 }),
  knee: P({ lean: -22, head: 16, tw: 0.55, uF: 62, fF: 92, uB: -15, fB: 25, tF: 2, sF: -8, ftF: 50, tB: 110, sB: -6, ftB: 22 }),
  sweep0: P({ lean: 4, tw: 0.15, tF: 34, sF: -22, tB: 8, sB: -58, ftB: 20 }),
  sweep: P({ lean: -16, head: 12, tw: 0.8, uF: 72, fF: 156, uB: -30, fB: -5, tF: 36, sF: -36, ftF: 72, tB: 42, sB: 47, ftB: 84 }),
  // No ar: `air` compensa as pernas encolhidas (a altura do salto vem do motor)
  jump: P({ lean: 10, air: 20, tF: 74, sF: -34, ftF: 40, tB: 26, sB: -66, ftB: 10 }),
  jumpKnee: P({ lean: -6, head: 4, tw: 0.4, air: 12, uF: 84, fF: 150, uB: 0, fB: 95, tF: -16, sF: -62, ftF: 10, tB: 124, sB: 12, ftB: 22 }),
  jumpElbow: P({ lean: 18, head: -10, tw: 0.8, air: 20, uF: 50, fF: 150, uB: 134, fB: 275, tF: 66, sF: -40, ftF: 40, tB: 10, sB: -70, ftB: 0 }),
  jumpKick: P({ lean: -30, head: 22, tw: -0.4, air: 22, uF: 6, fF: 50, uB: 50, fB: 158, tF: 94, sF: 95, ftF: 150, tB: 52, sB: -64, ftB: 0 }),
  // Clinch
  clinch: P({ lean: 10, uF: 100, fF: 112, uB: 92, fB: 116, tF: 22, sF: -2, tB: -20, sB: -34 }),
  clinchKnee: P({ lean: -10, head: 10, tw: 0.4, uF: 94, fF: 100, uB: 90, fB: 98, tF: 6, sF: -8, ftF: 58, tB: 106, sB: -8, ftB: 20 }),
  clinchHurt: P({ lean: 24, head: 16, uF: 78, fF: 114, uB: 66, fB: 116, tF: 32, sF: -8 }),
  // Defesa, impactos e quedas
  block: P({ lean: -4, head: 12, uF: 98, fF: 174, uB: 82, fB: 170, tF: 28, sF: -2 }),
  parry: P({ lean: 3, head: 4, uF: 112, fF: 168, uB: 78, fB: 166, tF: 34, sF: 0 }),
  shin: P({ lean: -7, head: 8, uF: 46, fF: 150, tF: 86, sF: 6, ftF: 55, tB: 2, sB: -10, ftB: 84 }),
  dodgeBack: P({ lean: -32, head: 22, uF: 52, fF: 146, uB: 36, fB: 156, tF: 12, sF: 6, tB: -6, sB: -50 }),
  dodgeDuck: P({ lean: 38, head: -22, uF: 72, fF: 166, uB: 52, fB: 168, tF: 76, sF: -46, ftF: 80, tB: 16, sB: -80, ftB: 30, dx: -16 }),
  // Agarrar a perna: segura, puxa e varre; e quem fica com a perna presa
  catch0: P({ lean: 3, head: 8, uF: 30, fF: 92, uB: 34, fB: 84, tF: 26, sF: -2 }),
  catch1: P({ lean: -6, head: 10, uF: 44, fF: 104, uB: 44, fB: 96, tF: 30, sF: -4 }),
  catch2: P({ lean: -14, head: 14, tw: 0.6, uF: 56, fF: 108, uB: 50, fB: 100, tF: 34, sF: -34, ftF: 72, tB: 42, sB: 48, ftB: 84 }),
  caught: P({ lean: -18, head: 16, tw: 0.9, uF: 74, fF: 128, uB: -60, fB: -35, tF: 4, sF: -8, ftF: 52, tB: 94, sB: 98, ftB: 128 }),
  // Jiu-Jitsu: pegada, empurrão, entrada às pernas, projeção e finalizações (feitas no chão)
  grip0: P({ lean: 4, uF: 60, fF: 120, uB: 50, fB: 118, tF: 34, sF: -6 }),
  grip: P({ lean: 14, head: -8, uF: 96, fF: 92, uB: 84, fB: 98, tF: 42, sF: 2, tB: -22, sB: -42 }),
  push0: P({ lean: 0, uF: 34, fF: 140, uB: 26, fB: 138, tF: 26, sF: -6 }),
  push: P({ lean: 20, head: -12, uF: 98, fF: 95, uB: 88, fB: 93, tF: 44, sF: 2, tB: -28, sB: -44, ftB: 50 }),
  shoot0: P({ lean: 34, head: -22, uF: 50, fF: 120, uB: 40, fB: 118, tF: 70, sF: -40, ftF: 80, tB: 10, sB: -72, ftB: 30 }),
  shoot: P({ lean: 66, head: -44, uF: 58, fF: 82, uB: 50, fB: 76, tF: 92, sF: -8, tB: -24, sB: -84, ftB: -20 }),
  throw0: P({ lean: -4, tw: -0.5, uF: 100, fF: 112, uB: 94, fB: 114, tF: 38, sF: -26, tB: 4, sB: -44 }),
  throw: P({ lean: 72, head: 16, tw: 0.8, uF: 44, fF: 18, uB: 54, fB: 28, tF: 22, sF: -16, tB: -4, sB: -20 }),
  pulled: P({ lean: 20, head: 10, uF: 78, fF: 118, uB: 66, fB: 120, tF: 34, sF: -8, dx: 4 }),
  footlock: P({ lean: -48, head: 26, uF: 52, fF: 98, uB: 44, fB: 92, tF: 100, sF: 74, ftF: 120, tB: 86, sB: 80, ftB: 120 }),
  armbar: P({ lean: -74, head: 34, uF: 78, fF: 118, uB: 70, fB: 112, tF: 104, sF: 84, ftF: 140, tB: 96, sB: 78, ftB: 130 }),
  mount: P({ lean: 58, head: -10, uF: 20, fF: 44, uB: 12, fB: 38, tF: 62, sF: -84, ftF: -80, tB: 34, sB: -88, ftB: -80 }),
  hitHead: P({ lean: -13, head: -22, uF: 48, fF: 135, uB: 34, fB: 145, tF: 22, sF: 2, dx: -5 }),
  hitHigh: P({ lean: -24, head: -34, uF: 35, fF: 95, uB: 5, fB: 60, tF: 20, sF: 4, tB: -26, sB: -30, dx: -8 }),
  hitUp: P({ lean: -18, head: -40, uF: 40, fF: 115, uB: 20, fB: 110, tF: 20, sF: 2, tB: -20, sB: -30, dx: -6 }),
  hitBody: P({ lean: 34, head: 16, uF: 42, fF: 112, uB: 34, fB: 118, tF: 42, sF: -14, dx: -7 }),
  hitLeg: P({ lean: 20, head: 14, uF: 40, fF: 130, tF: 52, sF: -42, ftF: 60, tB: -4, sB: -46, dx: -3 }),
  hitTeep: P({ lean: 26, head: 8, uF: 82, fF: 96, uB: 62, fB: 92, tF: 44, sF: 14, tB: -14, sB: -30, dx: -12 }),
  fly: P({ lean: -52, head: 26, air: 9, uF: 96, fF: 112, uB: -62, fB: -50, tF: 90, sF: 70, ftF: 120, tB: 62, sB: 46, ftB: 100, dx: -6 }),
  fall: P({ lean: -50, head: -22, uF: 30, fF: 75, uB: -25, fB: 20, tF: 62, sF: 4, tB: 30, sB: -40, dx: -14 }),
  down: DOWN,
  /** Caído mas consciente (queda): cabeça levantada. */ sit: { ...DOWN, head: 12, sF: 52 },
  kneel: P({ lean: 24, head: 10, uF: 35, fF: 95, uB: 10, fB: 60, tF: 88, sF: -4, tB: 4, sB: -84, ftB: -60, dx: -8 }),
  win: P({ lean: -4, head: -6, uF: 142, fF: 170, uB: 212, fB: 188, tF: 16, sF: 0, tB: -14, sB: -20 }),
} satisfies Record<string, Pose>;
export type VPoseName = keyof typeof VPOSES;

const rad = (a: number) => (a * Math.PI) / 180;
const along = (p: Pt, l: number, a: number): Pt => ({ x: p.x + l * Math.sin(rad(a)), y: p.y + l * Math.cos(rad(a)) });
export const mix = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Articulações: s ombro, e cotovelo, h mão, p anca, k joelho, a tornozelo, t dedos do pé (F frente, B trás). */
const JOINTS = ["hip", "sh", "head", "sF", "eF", "hF", "pF", "kF", "aF", "tF", "sB", "eB", "hB", "pB", "kB", "aB", "tB"] as const;
export type JointName = (typeof JOINTS)[number];
export type Rig = Record<JointName, Pt> & { dir: 1 | -1; /** Inclinação da cabeça (graus). */ ha: number; /** Rotação do corpo (radianos). */ yaw: number; /** Volta da cabeça (radianos). */ hs: number };

function local(p: Pose): Record<JointName, Pt> & { ha: number } {
  const yaw = rad(p.tw * 90 + p.spin), sn = Math.sin(yaw), cs = Math.cos(yaw), la = rad(p.lean);
  const across = (q: Pt, d: number, m: number): Pt => ({ x: q.x + d * Math.cos(la * m), y: q.y + d * Math.sin(la * m) });
  const hip: Pt = { x: 0, y: 0 };
  const sh = along(hip, 40, 180 - p.lean);
  const ha = p.lean * 0.55 + p.head;
  const head = along(sh, 20, 180 - ha);
  const limb = (k: 1 | -1, u: number, f: number, x: number, t: number, s: number, ft: number, toe: number) => {
    const S = across({ x: sh.x, y: sh.y + 3 }, k * (5 * cs - 12 * sn), 1), e = along(S, 21, u), h = along(e, 21 * x, f);
    const H = across({ x: 0, y: 2 }, k * (3 * cs - 8 * sn), 0.7), n = along(H, 32, t), a = along(n, 32, s);
    return { S, e, h, H, n, a, t: along(a, toe, ft) };
  };
  const F = limb(1, p.uF, p.fF, p.xF, p.tF, p.sF, p.ftF, 5 + 6 * Math.abs(cs));
  const B = limb(-1, p.uB, p.fB, 1, p.tB, p.sB, p.ftB, 11);
  return { hip, sh, head, ha, sF: F.S, eF: F.e, hF: F.h, pF: F.H, kF: F.n, aF: F.a, tF: F.t, sB: B.S, eB: B.e, hB: B.h, pB: B.H, kB: B.n, aB: B.a, tB: B.t };
}

/** Grossura de cada articulação: a mais baixa toca no chão. */
const RADIUS: Partial<Record<JointName, number>> = { hip: 12, sh: 13, head: 14, kF: 9, kB: 9, aF: 7, aB: 7, tF: 5, tB: 5, hF: 9, hB: 9, eF: 6, eB: 6 };
const REST = local(GUARD);

/** Pose → posições no jogo: `x` = centro do lutador na guarda, chão em y = 0 (para cima é negativo). */
export function solve(p: Pose, x: number, dir: 1 | -1, anchor: Anchor, height = 0): Rig {
  const j = local(p);
  let low = -Infinity;
  for (const k of JOINTS) { const r = RADIUS[k]; if (r) low = Math.max(low, j[k].y + r); }
  const foot = anchor === "F" ? "aF" : "aB";
  const ox = (anchor === "H" ? 0 : REST[foot].x - j[foot].x) + p.dx;
  const out = { dir, ha: j.ha, yaw: rad(p.tw * 90 + p.spin), hs: rad(p.hs) } as Rig;
  for (const k of JOINTS) out[k] = { x: x + dir * (ox + j[k].x), y: j[k].y - low - p.air - height };
  return out;
}

export type Striker = "hF" | "hB" | "eB" | "kB" | "aF" | "aB" | "shinF" | "shinB";
export const strikePoint = (w: Rig, k: Striker): Pt => (k === "shinB" ? mix(w.kB, w.aB, 0.8) : k === "shinF" ? mix(w.kF, w.aF, 0.8) : w[k]);
export type Target = "head" | "chin" | "body" | "thigh" | "ankle";
export function targetPoint(w: Rig, k: Target): Pt {
  const at = (q: Pt, d: number, y: number): Pt => ({ x: q.x + w.dir * d, y: q.y + y });
  if (k === "ankle") return at(w.aF, 11, -3);
  if (k === "thigh") return at(mix(w.pF, w.kF, 0.65), 13, 0);
  if (k === "body") return at(mix(w.hip, w.sh, 0.4), 17, 0);
  return k === "chin" ? at(w.head, 9, 17) : at(w.head, 17, 6);
}
