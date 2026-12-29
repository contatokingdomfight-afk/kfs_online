/**
 * Altura e peso da ficha → corpo do lutador na Arena. Só muda o desenho, nunca o dano nem o alcance.
 * O servidor faz esta conta: para o browser vão só as proporções, não as medidas do aluno.
 */
import type { MoveDef, Fighter } from "./engine";
import type { BodyShape } from "../pixel-fighter";
import { STRIKES } from "./vector/animator";
import { strikePoint, targetPoint, type JointName, type Pt, type Rig } from "./vector/rig";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const HEIGHT_CM = { min: 90, max: 215 };
export const WEIGHT_KG = { min: 15, max: 200 };
/** Altura escrita em metros ou em centímetros → centímetros (0 = não serve). */
export function toCm(v: unknown): number {
  const n = Number(v) || 0, cm = n > 0 && n < 3 ? Math.round(n * 100) : n;
  return cm >= HEIGHT_CM.min && cm <= HEIGHT_CM.max ? cm : 0;
}

/** Proporções a partir das medidas; sem altura, null (corpo normal). */
export function bodyOf(heightCm: unknown, weightKg: unknown): BodyShape | null {
  const h = toCm(heightCm), kg = Number(weightKg) || 0;
  if (!h) return null;
  // Peso de referência para a altura (as crianças têm um índice mais baixo).
  const ref = h >= 165 ? 22.5 : 15.5 + 7 * clamp((h - 110) / 55, 0, 1);
  const d = kg >= WEIGHT_KG.min && kg <= WEIGHT_KG.max ? clamp((kg / (h / 100) ** 2 - ref) / ref, -0.25, 0.4) : 0;
  const r = (v: number) => Math.round(v * 100) / 100;
  return { scale: r(clamp(h / 173, 0.74, 1.15)), wide: r(d * 15), arm: r(1 + d * 0.55), leg: r(1 + d * 0.5) };
}

const JOINTS: JointName[] = ["hip", "sh", "head", "sF", "eF", "hF", "pF", "kF", "aF", "tF", "sB", "eB", "hB", "pB", "kB", "aB", "tB"];
/** O adversário (em `x0`, escala `s0`) visto na escala de quem bate (em `x1`, escala `s1`). */
export function inScaleOf(r: Rig, x0: number, s0: number, x1: number, s1: number): Rig {
  const o = { ...r };
  for (const j of JOINTS) o[j] = { x: x1 + (x0 + (r[j].x - x0) * s0 - x1) / s1, y: (r[j].y * s0) / s1 };
  return o;
}

const LEG_B: JointName[] = ["pB", "kB", "aB", "tB"], LEG_F: JointName[] = ["pF", "kF", "aF", "tF"], ARM_B: JointName[] = ["sB", "eB", "hB"], ARM_F: JointName[] = ["sF", "eF", "hF"];
const CHAIN: Record<string, JointName[]> = { hF: ARM_F, hB: ARM_B, eB: ARM_B, kB: LEG_B, aB: LEG_B, shinB: LEG_B, aF: LEG_F, shinF: LEG_F };
function rotate(r: Rig, chain: JointName[], tip: Pt, y: number, w: number) {
  const o = r[chain[0]], dx = (tip.x - o.x) * r.dir, dy = tip.y - o.y, L = Math.hypot(dx, dy);
  if (dx <= 0 || !L) return;
  const a = clamp(Math.asin(clamp((y - o.y) / L, -0.95, 0.95)) - Math.atan2(dy, dx), -0.7, 0.7) * w, c = Math.cos(a), s = Math.sin(a);
  for (const j of chain.slice(1)) { const X = (r[j].x - o.x) * r.dir, Y = r[j].y - o.y; r[j] = { x: o.x + r.dir * (X * c - Y * s), y: o.y + X * s + Y * c }; }
}
/** Tamanhos diferentes: o braço ou a perna sobe ou desce para o golpe bater mesmo no alvo. */
export function aimAt(r: Rig, f: Pick<Fighter, "state" | "t"> & { move: MoveDef | null }, foe: Rig) {
  if (f.state === "clinch") { rotate(r, ARM_F, r.hF, foe.head.y + 8, 1); rotate(r, ARM_B, r.hB, foe.head.y + 8, 1); return; }
  const m = f.move, k = m && STRIKES[m.anim ?? m.pose];
  if (f.state !== "attack" || !m || m.submission || !k || k.target === "ankle") return;
  const hit = m.s + 1, wind = m.s * 0.5, hold = m.s + m.a + 2;
  const w = f.t < hit ? clamp((f.t - wind) / (hit - wind), 0, 1) ** 2 : f.t <= hold ? 1 : clamp(1 - (f.t - hold) / 8, 0, 1);
  if (w > 0 && CHAIN[k.pt]) rotate(r, CHAIN[k.pt], strikePoint(r, k.pt), targetPoint(foe, k.target).y, w);
}
