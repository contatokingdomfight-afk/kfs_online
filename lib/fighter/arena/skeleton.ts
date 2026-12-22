/**
 * Lutadores da Arena desenhados por «esqueleto» (2026-12-07): cada pose é uma lista de articulações
 * (cabeça, ombros, cotovelos, mãos, anca, joelhos, pés) e o desenho junta membros arredondados com sombra,
 * tronco, calções, cabeça com cara, cabelo, acessórios e contorno preto. Grelha 64×50 desenhada a ×2
 * (o mesmo tamanho no ecrã que o boneco antigo de 32×25 a ×4, com o dobro do detalhe).
 * Sem dependências do browser: devolve grelhas de cores (serve no jogo e para gerar galerias).
 */
import type { FighterLook } from "../pixel-fighter";
import type { PoseGrid, PoseName } from "./engine";

export const SK_W = 64;
export const SK_H = 50;
/** Coluna do centro do corpo e linha dos pés (âncora do desenho no ecrã). */
export const SK_CX = 31;
export const SK_FOOT = 48;
/** Píxeis de jogo por píxel do sprite. */
export const SK_SCALE = 2;

type Pt = [number, number];
export type Joints = { head: Pt; neck: Pt; sB: Pt; sF: Pt; eB: Pt; hB: Pt; eF: Pt; hF: Pt; hip: Pt; kB: Pt; fB: Pt; kF: Pt; fF: Pt };

// ---------------------------------------------------------------- poses (virado para a direita)

const IDLE: Joints = { head: [33, 10], neck: [32, 17], sB: [27, 19], sF: [36, 19], eB: [27, 26], hB: [37, 16], eF: [40, 26], hF: [43, 14], hip: [31, 31], kB: [25, 39], fB: [22, 47], kF: [37, 39], fF: [40, 47] };
const j = (o: Partial<Joints>): Joints => ({ ...IDLE, ...o });
/** Pernas agachadas e base larga (quedas e chão). */
const LOW_LEGS = { kB: [24, 41] as Pt, fB: [19, 47] as Pt, kF: [39, 41] as Pt, fF: [44, 47] as Pt };
const TUCK = { kB: [27, 37] as Pt, fB: [23, 42] as Pt, kF: [37, 36] as Pt, fF: [37, 43] as Pt };

export const POSES: Record<PoseName, Joints> = {
  idle: IDLE,
  walk: j({ kB: [27, 39], fB: [26, 47], kF: [35, 39], fF: [36, 47], head: [33, 11] }),
  block: j({ head: [32, 12], neck: [31, 18], eB: [31, 23], hB: [35, 12], eF: [38, 23], hF: [39, 13] }),
  hit: j({ head: [27, 12], neck: [28, 18], sB: [23, 20], sF: [32, 20], eB: [24, 26], hB: [31, 20], eF: [36, 26], hF: [38, 21], kB: [26, 39], fB: [23, 47], kF: [38, 39], fF: [42, 47] }),
  victory: j({ head: [32, 9], neck: [31, 16], sB: [27, 18], sF: [36, 18], eB: [24, 10], hB: [25, 2], eF: [40, 10], hF: [40, 2], kB: [27, 39], fB: [25, 47], kF: [35, 39], fF: [37, 47] }),
  jab: j({ head: [35, 10], neck: [34, 17], sB: [29, 19], sF: [38, 19], eB: [29, 25], hB: [39, 15], eF: [46, 18], hF: [55, 17], fB: [21, 47], fF: [41, 47] }),
  jabW: j({ head: [34, 10], neck: [33, 17], sB: [28, 19], sF: [37, 19], eF: [40, 24], hF: [42, 16] }),
  cross: j({ head: [37, 10], neck: [35, 17], sB: [31, 19], sF: [39, 19], eB: [44, 18], hB: [56, 16], eF: [38, 24], hF: [39, 14], hip: [32, 31], kB: [25, 39], fB: [21, 47], kF: [38, 39], fF: [42, 47] }),
  crossW: j({ head: [32, 10], neck: [31, 17], sB: [26, 19], sF: [35, 19], eB: [24, 25], hB: [30, 18], eF: [40, 25], hF: [41, 14] }),
  hook: j({ head: [35, 11], neck: [34, 17], sB: [29, 19], sF: [38, 18], eF: [45, 15], hF: [50, 11], eB: [29, 25], hB: [38, 16] }),
  hookW: j({ head: [31, 11], neck: [31, 17], sB: [26, 19], sF: [35, 19], eF: [37, 24], hF: [36, 15] }),
  upper: j({ head: [34, 12], neck: [33, 18], sB: [28, 20], sF: [37, 20], eF: [43, 23], hF: [47, 9], hip: [31, 32], kB: [25, 40], kF: [38, 40] }),
  upperW: j({ head: [33, 14], neck: [32, 20], sB: [27, 22], sF: [36, 22], eF: [40, 29], hF: [42, 25], hip: [31, 33], kB: [24, 41], kF: [38, 41] }),
  elbow: j({ head: [35, 11], neck: [34, 17], sB: [29, 19], sF: [38, 19], eF: [47, 13], hF: [40, 10], eB: [29, 25], hB: [38, 16] }),
  elbowW: j({ head: [33, 11], neck: [32, 17], eF: [39, 20], hF: [37, 11] }),
  kickF: j({ head: [28, 11], neck: [28, 18], sB: [23, 20], sF: [32, 20], eB: [22, 26], hB: [30, 16], eF: [37, 25], hF: [38, 15], hip: [30, 31], kB: [27, 40], fB: [25, 47], kF: [41, 30], fF: [53, 27] }),
  kickFW: j({ head: [30, 11], neck: [30, 18], sB: [25, 20], sF: [34, 20], hip: [30, 31], kB: [27, 40], fB: [25, 47], kF: [39, 31], fF: [38, 40] }),
  kickChamber: j({ head: [29, 11], neck: [29, 18], sB: [24, 20], sF: [33, 20], eB: [23, 26], hB: [31, 16], hip: [30, 31], kB: [28, 40], fB: [26, 47], kF: [40, 29], fF: [34, 37] }),
  kickLow: j({ head: [28, 11], neck: [28, 18], sB: [23, 20], sF: [32, 20], hip: [30, 31], kB: [27, 40], fB: [24, 47], kF: [41, 37], fF: [51, 43] }),
  kickMid: j({ head: [25, 11], neck: [26, 18], sB: [21, 20], sF: [30, 20], eB: [22, 26], hB: [29, 16], eF: [35, 25], hF: [36, 15], hip: [30, 31], kB: [27, 40], fB: [25, 47], kF: [42, 28], fF: [55, 26] }),
  kickHigh: j({ head: [23, 13], neck: [24, 19], sB: [19, 21], sF: [28, 21], eB: [20, 28], hB: [27, 18], eF: [33, 26], hF: [34, 17], hip: [30, 31], kB: [28, 40], fB: [26, 47], kF: [41, 22], fF: [52, 11] }),
  teep: j({ head: [27, 11], neck: [27, 18], sB: [22, 20], sF: [31, 20], eB: [22, 26], hB: [29, 16], eF: [36, 25], hF: [37, 15], hip: [30, 31], kB: [27, 40], fB: [25, 47], kF: [40, 31], fF: [54, 31] }),
  teepW: j({ head: [29, 11], neck: [29, 18], sB: [24, 20], sF: [33, 20], hip: [30, 31], kB: [27, 40], fB: [25, 47], kF: [39, 29], fF: [38, 38] }),
  knee: j({ head: [35, 11], neck: [34, 17], sB: [29, 19], sF: [38, 19], eB: [38, 20], hB: [46, 15], eF: [44, 21], hF: [49, 17], hip: [31, 31], kB: [27, 40], fB: [25, 47], kF: [43, 24], fF: [38, 33] }),
  kneeW: j({ head: [34, 11], neck: [33, 17], eB: [37, 21], hB: [45, 16], eF: [43, 22], hF: [48, 17], kB: [27, 40], fB: [25, 47], kF: [38, 33], fF: [35, 42] }),
  jump: j({ ...TUCK, head: [33, 9], neck: [32, 16], sB: [27, 18], sF: [36, 18], eB: [27, 25], hB: [37, 15], eF: [40, 25], hF: [43, 13], hip: [31, 30] }),
  jumpKnee: j({ head: [34, 9], neck: [33, 16], sB: [28, 18], sF: [37, 18], eB: [38, 19], hB: [45, 14], eF: [44, 20], hF: [48, 16], hip: [31, 30], kB: [27, 37], fB: [23, 43], kF: [43, 23], fF: [39, 32] }),
  jumpElbow: j({ ...TUCK, head: [35, 10], neck: [34, 16], sB: [29, 18], sF: [38, 18], eF: [47, 11], hF: [40, 8], eB: [30, 24], hB: [38, 15], hip: [31, 30] }),
  jumpKick: j({ head: [26, 11], neck: [27, 17], sB: [22, 19], sF: [31, 19], eB: [21, 25], hB: [28, 15], eF: [35, 24], hF: [37, 14], hip: [30, 30], kB: [27, 37], fB: [23, 42], kF: [43, 29], fF: [57, 28] }),
  sweep: j({ head: [32, 14], neck: [32, 20], sB: [27, 22], sF: [36, 22], eB: [38, 24], hB: [45, 22], eF: [43, 25], hF: [49, 20], hip: [30, 33], kB: [25, 40], fB: [21, 47], kF: [42, 41], fF: [55, 46] }),
  sweepW: j({ head: [34, 12], neck: [33, 18], sB: [28, 20], sF: [37, 20], eB: [38, 21], hB: [45, 18], eF: [43, 22], hF: [49, 16], hip: [31, 32], ...LOW_LEGS }),
  grip: j({ head: [35, 11], neck: [34, 17], sB: [29, 19], sF: [38, 19], eB: [38, 22], hB: [46, 16], eF: [43, 20], hF: [49, 14] }),
  shoot: j({ head: [43, 22], neck: [40, 26], sB: [35, 26], sF: [42, 28], eB: [44, 32], hB: [50, 34], eF: [48, 30], hF: [54, 32], hip: [30, 34], kB: [24, 42], fB: [19, 47], kF: [38, 41], fF: [44, 47] }),
  shootW: j({ head: [37, 16], neck: [35, 21], sB: [30, 22], sF: [38, 23], eB: [36, 28], hB: [43, 26], eF: [42, 28], hF: [47, 25], hip: [30, 33], ...LOW_LEGS }),
  submit: j({ head: [40, 22], neck: [37, 26], sB: [32, 26], sF: [40, 27], eB: [42, 32], hB: [48, 35], eF: [46, 31], hF: [52, 34], hip: [29, 38], kB: [23, 45], fB: [16, 47], kF: [36, 45], fF: [44, 47] }),
  submitLeg: j({ head: [18, 37], neck: [22, 37], sB: [24, 35], sF: [25, 39], eB: [30, 33], hB: [36, 32], eF: [31, 37], hF: [37, 35], hip: [31, 41], kB: [38, 36], fB: [46, 33], kF: [40, 42], fF: [50, 40] }),
  submitChoke: j({ head: [32, 13], neck: [32, 19], sB: [27, 21], sF: [36, 21], eB: [37, 23], hB: [44, 19], eF: [43, 24], hF: [46, 21], hip: [30, 32], ...LOW_LEGS }),
  throw: j({ head: [29, 12], neck: [30, 18], sB: [25, 20], sF: [34, 20], eB: [30, 12], hB: [33, 4], eF: [38, 12], hF: [40, 4], hip: [33, 31], kB: [27, 39], fB: [24, 47], kF: [39, 39], fF: [43, 47] }),
  throwW: j({ head: [35, 12], neck: [34, 18], sB: [29, 20], sF: [38, 20], eB: [38, 22], hB: [46, 18], eF: [44, 21], hF: [50, 17], hip: [31, 32], ...LOW_LEGS }),
};

// ---------------------------------------------------------------- pintura

type Grid = (string | null)[][];
const shade = (hex: string, f: number): string => {
  const h = hex.startsWith("#") ? hex.slice(1, 7) : "000000";
  const n = parseInt(h, 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `#${((1 << 24) | (ch((n >> 16) & 255) << 16) | (ch((n >> 8) & 255) << 8) | ch(n & 255)).toString(16).slice(1)}`;
};

/**
 * Pinta numa grelha `R` vezes mais fina que a das poses (R = 1: o boneco de sempre; R = 2: o boneco HD do
 * Modo História). As coordenadas são sempre as da grelha 64×50: formas (discos, polígonos, membros) ficam
 * mais lisas, e os píxeis de detalhe (olhos, sobrancelhas, abdominais) passam a blocos R×R.
 */
class Painter {
  readonly w: number; readonly h: number; g: Grid;
  constructor(readonly R = 1) { this.w = SK_W * R; this.h = SK_H * R; this.g = Array.from({ length: this.h }, () => Array<string | null>(this.w).fill(null)); }
  private fine(x: number, y: number, c: string) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.g[y][x] = c; }
  set(x: number, y: number, c: string) { x = Math.round(x) * this.R; y = Math.round(y) * this.R; for (let dy = 0; dy < this.R; dy++) for (let dx = 0; dx < this.R; dx++) this.fine(x + dx, y + dy, c); }
  get(x: number, y: number) { x = Math.round(x) * this.R; y = Math.round(y) * this.R; return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.g[y][x] : null; }
  /** Centro de um píxel fino, em coordenadas da grelha das poses. */
  private at(f: number) { return (f + 0.5) / this.R - 0.5; }
  /** Traço fino de uma só cor (músculos, bainhas, madeixas no HD). */
  line(a: Pt, z: Pt, r: number, c: string) {
    const n = Math.ceil(Math.hypot(z[0] - a[0], z[1] - a[1]) * 2 * this.R) + 1;
    for (let i = 0; i <= n; i++) { const t = i / n; this.disc(a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t, r, c); }
  }
  /** Um píxel fino (detalhes do boneco HD: olhos, sobrancelhas, boca). */
  fineSet(fx: number, fy: number, c: string) { this.fine(Math.round(fx), Math.round(fy), c); }
  /** Pinta os píxeis finos da caixa (coordenadas da grelha) que passam no teste; liso no HD. */
  fill(x0: number, y0: number, x1: number, y1: number, test: (x: number, y: number) => boolean, c: (x: number, y: number) => string) {
    const R = this.R;
    for (let fy = Math.floor(y0 * R); fy < Math.ceil((y1 + 1) * R); fy++) for (let fx = Math.floor(x0 * R); fx < Math.ceil((x1 + 1) * R); fx++) {
      const x = this.at(fx), y = this.at(fy);
      if (test(x, y)) this.fine(fx, fy, c(x, y));
    }
  }
  disc(cx: number, cy: number, r: number, c: string) {
    const R = this.R;
    for (let fy = Math.floor((cy - r) * R); fy <= Math.ceil((cy + r + 1) * R); fy++) for (let fx = Math.floor((cx - r) * R); fx <= Math.ceil((cx + r + 1) * R); fx++) {
      const x = this.at(fx), y = this.at(fy);
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.fine(fx, fy, c);
    }
  }
  poly(pts: Pt[], c: string) {
    const R = this.R, ys = pts.map((p) => p[1]);
    for (let fy = Math.floor(Math.min(...ys) * R); fy <= Math.ceil((Math.max(...ys) + 1) * R); fy++) {
      const y = (fy + 0.5) / R, xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let fx = Math.ceil(xs[i] * R - 0.5); fx <= Math.floor(xs[i + 1] * R - 0.5); fx++) this.fine(fx, fy, c);
    }
  }
  /** Membro arredondado: sombra em baixo/à direita, cor, brilho em cima/à esquerda. */
  limb(a: Pt, z: Pt, r: number, c: string) {
    const n = Math.ceil(Math.hypot(z[0] - a[0], z[1] - a[1]) * 2 * this.R) + 1;
    const pass = (dx: number, dy: number, rr: number, col: string) => { for (let i = 0; i <= n; i++) { const t = i / n; this.disc(a[0] + (z[0] - a[0]) * t + dx, a[1] + (z[1] - a[1]) * t + dy, rr, col); } };
    pass(0.6, 0.6, r, shade(c, -0.32));
    pass(0, 0, r - 0.6, c);
    pass(-0.7, -0.7, Math.max(0.5, r - 2), shade(c, 0.2));
  }
  glove(p: Pt, r: number, c: string, back: boolean) {
    this.disc(p[0] + 0.6, p[1] + 0.6, r + 0.5, shade(c, back ? -0.45 : -0.35));
    this.disc(p[0], p[1], r, back ? shade(c, -0.12) : c);
    this.set(p[0] - 1, p[1] - 2, shade(c, 0.5)); this.set(p[0] - 2, p[1] - 1, shade(c, 0.5));
  }
  outline(): Grid {
    const o = this.g.map((r) => [...r]);
    const has = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h && !!this.g[y][x];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.g[y][x] && (has(x + 1, y) || has(x - 1, y) || has(x, y + 1) || has(x, y - 1))) o[y][x] = "#0b0b12";
    return o;
  }
}

/** Altura (morph.height): sobe ou desce o corpo acima das pernas. */
function withHeight(p: Joints, h: number): Joints {
  if (!h) return p;
  const up = (pt: Pt): Pt => [pt[0], pt[1] - h * 2];
  return { ...p, head: up(p.head), neck: up(p.neck), sB: up(p.sB), sF: up(p.sF), eB: up(p.eB), hB: up(p.hB), eF: up(p.eF), hF: up(p.hF), hip: [p.hip[0], p.hip[1] - h], kB: [p.kB[0], p.kB[1] - h * 0.5], kF: [p.kF[0], p.kF[1] - h * 0.5] };
}

/** Desenha um lutador numa pose. */
export type Expr = "calm" | "fight" | "hurt";
export function drawSkeletonFighter(look: FighterLook, pose: Joints, R = 1, expr: Expr = "calm"): PoseGrid {
  const b = new Painter(R);
  const p = withHeight(pose, look.morph.height);
  const skin = look.skin, skinB = shade(skin, -0.12);
  const gi = look.outfit === "gi", boxe = look.outfit === "boxe";
  const outfit = look.outfitColor ?? (gi ? "#f4f4f5" : "#dc2626");
  const arm = look.morph.arms ? 0.6 : 0, leg = look.morph.legs ? 0.6 : 0, wide = look.morph.shoulders ? 1.2 : 0;
  const extras = new Map((look.extras ?? []).map((e) => [e.kind, e]));
  const gloveR = gi ? 2.2 : boxe ? 3.8 : 3.3;
  const gloveC = gi ? skin : look.gloves;
  const legColor = (c: string) => (gi ? (c === skin ? outfit : shade(outfit, -0.12)) : c);
  const armColor = (c: string) => (gi ? (c === skin ? outfit : shade(outfit, -0.12)) : c);

  // Capa (por trás de tudo)
  const cape = extras.get("cape");
  if (cape) b.poly([[p.sB[0] - 1, p.sB[1]], [p.sF[0], p.sF[1]], [p.hip[0] + 2, 46], [p.hip[0] - 13, 48]], shade(cape.color ?? "#991b1b", -0.1));
  const lh = extras.get("longhair");
  if (lh) b.limb([p.head[0] - 4, p.head[1] - 2], [p.head[0] - 6, p.head[1] + 9], 2.2, lh.color ?? look.hairColor);
  // Arco às costas
  if (extras.get("bow")) for (let i = 0; i < 26; i++) b.set(p.sB[0] - 4 + i * 0.6, p.head[1] - 4 + i, extras.get("bow")!.color ?? "#6b3f1d");

  // Perna e braço de trás
  b.limb(p.hip, p.kB, 2.6 + leg, legColor(skinB)); b.limb(p.kB, p.fB, 2.2 + leg, legColor(skinB));
  b.disc(p.fB[0] + 1.5, p.fB[1], 2.2, shade(skinB, -0.1));
  if (!gi) b.limb([p.fB[0] - 1, p.fB[1] - 2], [p.fB[0] + 1, p.fB[1] - 2], 1.6, "#e7e5e4");
  b.limb(p.sB, p.eB, 2.3 + arm, armColor(skinB)); b.limb(p.eB, p.hB, 2.1 + arm, armColor(skinB));
  // Braçadeira do grau (prajied) no braço: a de trás fica por trás do tronco
  const band = (s0: Pt, e0: Pt, dark: boolean) => {
    if (!look.bandColors?.length || gi) return;
    const a = look.bandColors[0], c2 = look.bandColors[1] ?? a;
    const mx = s0[0] + (e0[0] - s0[0]) * 0.55, my = s0[1] + (e0[1] - s0[1]) * 0.55;
    b.disc(mx, my, 2.4 + arm, dark ? shade(a, -0.15) : a); b.set(mx, my + 1, c2); b.set(mx + 1, my + 1, c2); b.set(mx - 1, my + 3, a); b.set(mx - 1, my + 4, c2);
  };
  band(p.sB, p.eB, true);

  // Tronco
  const tw = 1 + wide;
  const top = gi || boxe ? outfit : null;
  const cx = (p.sB[0] + p.sF[0]) / 2, cy = p.sB[1] + 4;
  if (b.R > 1) {
    // HD: ombros largos, peito, cintura estreita e anca (V do lutador), com sombra do lado da frente.
    const [hx0, hy0] = p.hip, wy = hy0 - 5;
    const torso: Pt[] = [[p.sB[0] - 2 - tw, p.sB[1] - 0.5], [p.sB[0] + 1, p.sB[1] - 1.6], [p.sF[0] - 1, p.sF[1] - 1.6], [p.sF[0] + 2.2 + tw, p.sF[1] - 0.5],
      [p.sF[0] + 2 + tw * 0.8, p.sF[1] + 4.5], [hx0 + 3 + tw * 0.4, wy], [hx0 + 4.2 + tw, hy0], [hx0 - 4.2 - tw, hy0], [hx0 - 3.2 - tw * 0.4, wy], [p.sB[0] - 1.6 - tw, p.sB[1] + 5]];
    b.poly(torso, shade(top ?? skin, -0.3));
    b.poly(torso.map(([x, y], i): Pt => [x - (i >= 3 && i <= 6 ? 1.4 : 0), y]), top ?? skin);
    // deltoides
    b.disc(p.sF[0] + 0.4, p.sF[1] + 0.6, 2.9, shade(top ?? skin, -0.25)); b.disc(p.sF[0], p.sF[1] + 0.2, 2.5, top ?? skin);
    if (!top) {
      const mus = shade(skin, -0.2), lit = shade(skin, 0.22);
      b.disc(cx - 1.8, cy - 0.6, 2.2, lit);                                              // brilho do peito
      b.line([cx - 3.4, cy + 1.6], [cx + 3.4, cy + 1.2], 0.35, mus);                     // linha do peitoral
      b.line([cx + 0.2, cy + 2.6], [p.hip[0] + 0.6, p.hip[1] - 3], 0.3, mus);            // linha alba
      for (let i = 0; i < 3; i++) { const yy = cy + 4.4 + i * 2.6; b.line([cx - 2, yy], [cx + 2.4, yy - 0.2], 0.28, shade(skin, -0.14)); }
      b.line([cx + 3.6, cy + 3], [p.hip[0] + 3, p.hip[1] - 2], 0.3, shade(skin, -0.24)); // oblíquo
    } else if (gi) {
      for (let i = 0; i < 6; i++) { b.set(cx - 2 + i * 0.5, p.sB[1] + i, skin); b.set(cx + 2 - i * 0.5, p.sF[1] + i, shade(outfit, -0.22)); }
    } else { b.set(cx - 2, p.sB[1], skin); b.set(cx + 2, p.sF[1], skin); }
  } else {
  const torso: Pt[] = [[p.sB[0] - 1 - tw, p.sB[1] - 1], [p.sF[0] + 1 + tw, p.sF[1] - 1], [p.hip[0] + 4 + tw, p.hip[1]], [p.hip[0] - 4 - tw, p.hip[1]]];
  b.poly(torso, shade(top ?? skin, -0.28));
  b.poly(torso.map(([x, y], i): Pt => [x - (i === 1 || i === 2 ? 1.5 : 0), y]), top ?? skin);
  if (!top) {
    for (let i = 0; i < 3; i++) { b.set(cx - 1, cy + 3 + i * 3, shade(skin, -0.18)); b.set(cx + 1, cy + 3 + i * 3, shade(skin, -0.18)); }
    for (let x = -3; x <= 3; x++) if (x !== 0) b.set(cx + x, cy, shade(skin, -0.15));
    b.set(cx - 3, cy - 2, shade(skin, 0.25)); b.set(cx - 2, cy - 2, shade(skin, 0.25));
  } else if (gi) { // lapelas em V
    for (let i = 0; i < 6; i++) { b.set(cx - 2 + i * 0.5, p.sB[1] + i, skin); b.set(cx + 2 - i * 0.5, p.sF[1] + i, shade(outfit, -0.22)); }
  } else { // alças da camisola de boxe
    b.set(cx - 2, p.sB[1], skin); b.set(cx + 2, p.sF[1], skin);
  }
  }
  const sash = extras.get("sash");
  if (sash) for (let i = 0; i < 12; i++) { b.set(p.sB[0] + i * 0.8, p.sB[1] + i, sash.color ?? "#ea580c"); b.set(p.sB[0] + 1 + i * 0.8, p.sB[1] + i, sash.color ?? "#ea580c"); }
  const apron = extras.get("apron");
  if (apron) b.poly([[p.sB[0] + 1, p.sB[1] + 5], [p.sF[0] - 1, p.sF[1] + 5], [p.hip[0] + 3, p.hip[1] + 7], [p.hip[0] - 3, p.hip[1] + 7]], apron.color ?? "#b45309");

  // Perna da frente
  b.limb(p.hip, p.kF, 2.8 + leg, legColor(skin)); b.limb(p.kF, p.fF, 2.3 + leg, legColor(skin));
  b.disc(p.fF[0] + 1.5, p.fF[1], 2.3, shade(skin, -0.1));
  if (!gi) b.limb([p.fF[0] - 1, p.fF[1] - 2], [p.fF[0] + 1, p.fF[1] - 2], 1.6, "#f5f5f4");

  // Calções (largos no Muay Thai, até ao joelho no Boxe) ou faixa do kimono
  const [hx, hy] = p.hip;
  if (gi) {
    for (let x = hx - 6 - wide; x <= hx + 6 + wide; x++) { b.set(x, hy - 2, look.beltColor ?? "#f4f4f5"); b.set(x, hy - 1, look.beltColor ?? "#f4f4f5"); }
    b.set(hx + 5, hy, look.beltColor ?? "#f4f4f5"); b.set(hx + 6, hy + 1, look.beltColor ?? "#f4f4f5");
  } else {
    const k = boxe ? 0.75 : b.R > 1 ? 0.56 : 0.5;
    const tF: Pt = [hx + (p.kF[0] - hx) * k, hy + (p.kF[1] - hy) * k], tB: Pt = [hx + (p.kB[0] - hx) * k, hy + (p.kB[1] - hy) * k];
    if (b.R > 1) {
      // HD: assento + duas pernas largas separadas (abertas em baixo no Muay Thai), bainha na cor do cós.
      const fl = boxe ? 0 : 1.3;
      b.poly([[hx - 6 - wide, hy - 2], [hx + 6 + wide, hy - 2], [hx + 5.4 + wide, hy + 2.4], [hx - 5.4 - wide, hy + 2.4]], look.shorts);
      const legPiece = (t: Pt, side: 1 | -1, col: string) => {
        const c0: Pt = [hx + side * 2.2, hy + 1], dx = t[0] - c0[0], dy = t[1] - c0[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
        const wTop = 3.6 + wide * 0.4, wBot = 4 + fl;
        b.poly([[c0[0] + nx * wTop, c0[1] + ny * wTop], [t[0] + nx * wBot, t[1] + ny * wBot], [t[0] - nx * wBot, t[1] - ny * wBot], [c0[0] - nx * wTop, c0[1] - ny * wTop]], col);
        b.line([c0[0] + nx * (wTop - 0.6), c0[1] + ny * (wTop - 0.6)], [t[0] + nx * (wBot - 0.6), t[1] + ny * (wBot - 0.6)], 0.3, shade(col, 0.2));
        b.line([t[0] + nx * wBot, t[1] + ny * wBot], [t[0] - nx * wBot, t[1] - ny * wBot], 0.6, look.shortsTrim);
      };
      legPiece(tB, -1, shade(look.shorts, -0.18));
      legPiece(tF, 1, look.shorts);
    } else
    b.poly([[hx - 6 - wide, hy - 2], [hx + 6 + wide, hy - 2], [tF[0] + 4, tF[1] + 1], [tF[0] - 3, tF[1] + 2], [hx, hy + 2], [tB[0] + 3, tB[1] + 2], [tB[0] - 4, tB[1] + 1]], look.shorts);
    for (let x = hx - 6 - wide; x <= hx + 6 + wide; x++) { b.set(x, hy - 2, look.shortsTrim); b.set(x, hy - 1, look.shortsTrim); }
    for (let x = hx - 5; x <= hx + 5; x++) if (b.get(x, hy + 2) === look.shorts) b.set(x, hy + 2, shade(look.shorts, 0.18));
  }

  // Pescoço e cabeça
  b.limb(p.neck, [p.head[0] - 0.5, p.head[1] + 3], 2.2 + wide * 0.5, skin);
  const [hcx, hcy] = p.head;
  b.disc(hcx + 0.5, hcy + 0.5, 5.6, shade(skin, -0.3)); b.disc(hcx, hcy, 5.2, skin);
  b.poly([[hcx - 3, hcy + 3], [hcx + 5, hcy + 2], [hcx + 3, hcy + 6], [hcx - 1, hcy + 6]], skin);
  b.disc(hcx - 1.6, hcy - 1.6, 1.6, shade(skin, 0.18));
  // Cara
  const brow = shade(look.hairColor, -0.1);
  if (b.R === 1) {
    b.set(hcx + 3, hcy, "#111111"); b.set(hcx + 3, hcy + 1, "#111111"); b.set(hcx + 2, hcy, "#f5f5f4");
    b.set(hcx + 2, hcy - 2, brow); b.set(hcx + 3, hcy - 2, brow); b.set(hcx + 4, hcy - 1, brow);
    b.set(hcx + 5, hcy + 2, shade(skin, -0.25)); b.set(hcx + 3, hcy + 4, shade(skin, -0.35)); b.set(hcx + 4, hcy + 4, shade(skin, -0.35));
    b.set(hcx - 1, hcy + 1, shade(skin, -0.3)); b.set(hcx - 1, hcy + 2, shade(skin, -0.3));
  } else {
    // Cara do boneco HD em píxeis finos (2 por ponto da grelha): olho, sobrancelha, nariz, boca e orelha.
    const k = b.R / 2, ox = Math.round(hcx * b.R), oy = Math.round(hcy * b.R);
    const f = (dx: number, dy: number, c: string) => b.fineSet(ox + dx * k, oy + dy * k, c);
    // Expressão: calmo (guarda), a lutar (sobrancelha franzida, dentes cerrados), a sofrer (olho fechado, boca aberta).
    if (expr === "hurt") {
      for (let dx = 5; dx <= 8; dx++) f(dx, 1, "#111111");
      for (let dx = 4; dx <= 7; dx++) f(dx, -4, brow);
      for (const [dx, dy] of [[7, 7], [8, 7], [7, 8], [8, 8], [7, 9]]) f(dx, dy, "#3b0d0d");
    } else {
      for (const [dx, dy] of [[7, 0], [7, 1], [7, 2], [6, 1], [6, 2]]) f(dx, dy, "#111111");
      f(6, 0, "#f5f5f4");
      if (expr === "fight") { f(4, -4, brow); f(5, -4, brow); f(6, -3, brow); f(7, -3, brow); f(8, -2, brow); f(9, -1, brow); }
      else { for (let dx = 4; dx <= 7; dx++) f(dx, -3, brow); f(8, -2, brow); f(9, -2, brow); }
      if (expr === "fight") { for (let dx = 6; dx <= 8; dx++) { f(dx, 8, "#f5f5f4"); f(dx, 9, shade(skin, -0.4)); } f(9, 8, shade(skin, -0.4)); }
      else for (let dx = 6; dx <= 8; dx++) f(dx, 8, shade(skin, -0.35));
    }
    f(10, 4, shade(skin, -0.25)); f(10, 5, shade(skin, -0.25));
    for (const [dx, dy] of [[-2, 2], [-2, 3], [-2, 4], [-3, 3], [-3, 4]]) f(dx, dy, shade(skin, -0.3));
  }
  // Cabelo
  const hc = look.hairColor;
  const cap = (yMax: number) => {
    // Calote do cabelo: no HD sai com o contorno liso (mesma forma).
    b.fill(hcx - 6, hcy - 6, hcx + 5, yMax + 3, (x, y) => (x - hcx) ** 2 + (y - hcy) ** 2 <= 30 && y >= hcy - 6.5 && y <= yMax + 0.5 + (x < hcx - 2 ? 3 : 0), (x) => (x > hcx + 2 ? shade(hc, -0.2) : hc));
    b.set(hcx - 3, hcy - 5, shade(hc, 0.3)); b.set(hcx - 2, hcy - 5, shade(hc, 0.3));
  };
  switch (look.hairStyle) {
    case "curto": cap(hcy - 2); break;
    case "rapado": for (let x = hcx - 4; x <= hcx + 3; x++) { b.set(x, hcy - 5, shade(hc, 0.15)); b.set(x, hcy - 4, shade(hc, 0.15)); } break;
    case "careca": b.set(hcx - 2, hcy - 4, shade(skin, 0.35)); break;
    case "moicano": for (let y = hcy - 8; y <= hcy - 3; y++) { b.set(hcx - 1, y, hc); b.set(hcx, y, hc); } break;
    case "rabo": cap(hcy - 2); b.limb([hcx - 5, hcy - 2], [hcx - 9, hcy + 4], 1.6, hc); break;
    case "afro": b.disc(hcx - 0.5, hcy - 3, 6.8, hc); b.disc(hcx - 2, hcy - 5, 1.5, shade(hc, 0.25)); break;
  }
  if (lh) cap(hcy - 2);
  // HD: madeixas com pontas por cima da calote (cabelo curto / rabo de cavalo), com brilho.
  if (b.R > 1 && (look.hairStyle === "curto" || look.hairStyle === "rabo" || lh)) {
    for (let i = 0; i < 4; i++) {
      const x0 = hcx - 5.6 + i * 2.5, up = i % 2 ? 1.2 : 2.2;
      b.poly([[x0, hcy - 4.4], [x0 + 1.4 - (i === 0 ? 1.6 : 0), hcy - 5.8 - up], [x0 + 2.8, hcy - 4.6]], hc);
    }
    b.poly([[hcx + 1.4, hcy - 5], [hcx + 5.6, hcy - 3.2], [hcx + 2.6, hcy - 2.6]], hc);     // franja para a frente
    b.poly([[hcx - 5.6, hcy - 2], [hcx - 8, hcy + 0.6], [hcx - 5, hcy + 1.2]], hc);         // ponta na nuca
    b.line([hcx - 3.4, hcy - 5.6], [hcx + 0.6, hcy - 6.2], 0.35, shade(hc, 0.35));
    b.line([hcx - 0.6, hcy - 4.4], [hcx + 2.6, hcy - 4.8], 0.3, shade(hc, -0.25));
  }
  const tk = extras.get("topknot");
  if (tk) b.disc(hcx - 1, hcy - 7, 2, tk.color ?? hc);
  // Fitas da cabeça
  if (look.headgear?.kind === "faixa") {
    for (let x = hcx - 5; x <= hcx + 5; x++) b.set(x, hcy - 3, look.headgear.color);
    b.limb([hcx - 6, hcy - 3], [hcx - 10, hcy], 0.8, look.headgear.color);
  } else if (look.headgear?.kind === "mongkol") {
    const t = look.headgear.trim ?? "#dc2626";
    for (let x = hcx - 6; x <= hcx + 5; x++) { b.set(x, hcy - 3, (x % 2 === 0) ? look.headgear.color : t); b.set(x, hcy - 4, look.headgear.color); }
    b.limb([hcx - 6, hcy - 4], [hcx - 10, hcy - 9], 0.9, look.headgear.color); b.set(hcx - 10, hcy - 10, t);
  }
  // Acessórios da cara e da cabeça
  const beard = extras.get("beard");
  if (beard) { const bc = beard.color ?? "#d1d5db"; b.poly([[hcx - 1, hcy + 2], [hcx + 5, hcy + 2], [hcx + 4, hcy + 8], [hcx, hcy + 7]], bc); b.set(hcx + 3, hcy + 3, shade(bc, -0.4)); b.set(hcx + 4, hcy + 3, shade(bc, -0.4)); }
  if (extras.get("kasa")) { const st = extras.get("kasa")!.color ?? "#d4a24c"; b.poly([[hcx - 10, hcy - 3], [hcx + 10, hcy - 3], [hcx + 1, hcy - 10]], st); for (let x = hcx - 10; x <= hcx + 10; x++) b.set(x, hcy - 3, shade(st, -0.35)); for (let x = hcx - 6; x <= hcx + 6; x += 3) b.set(x, hcy - 5, shade(st, -0.2)); }
  if (extras.get("mask")) {
    const mc = extras.get("mask")!.color ?? "#dc2626";
    b.disc(hcx + 0.5, hcy + 0.5, 5.8, shade(mc, -0.4)); b.disc(hcx, hcy, 5.4, mc);
    for (let x = hcx + 2; x <= hcx + 4; x++) b.set(x, hcy - 1, "#fde047");
    for (let x = hcx; x <= hcx + 4; x++) b.set(x, hcy + 3, "#111111");
    b.set(hcx + 1, hcy + 3, "#f5f5f4"); b.set(hcx + 3, hcy + 3, "#f5f5f4");
    b.poly([[hcx - 4, hcy - 4], [hcx - 2, hcy - 5], [hcx - 6, hcy - 11]], "#eab308"); b.poly([[hcx + 2, hcy - 5], [hcx + 4, hcy - 4], [hcx + 6, hcy - 11]], "#eab308");
  }
  const sh = extras.get("shoulder");
  if (sh) { const sc = sh.color ?? "#10b981"; b.disc(p.sF[0] + 1, p.sF[1], 3.4, shade(sc, -0.3)); b.disc(p.sF[0] + 0.5, p.sF[1] - 0.5, 2.8, sc); }

  // Luva de trás à frente do queixo (por cima da cara, como na guarda)
  b.glove(p.hB, gloveR - 0.4 + arm * 0.5, gloveC, true);
  // Braço da frente, braçadeira do grau e luva
  b.limb(p.sF, p.eF, 2.5 + arm, armColor(skin)); b.limb(p.eF, p.hF, 2.3 + arm, armColor(skin));
  band(p.sF, p.eF, false);
  b.glove(p.hF, gloveR + arm * 0.5, gloveC, false);
  return b.outline();
}

/** Poses do boneco HD: golpes com mais peso (corpo a entrar no soco, anca a rodar no pontapé, braço de trás a equilibrar). */
export const HD_POSES: Record<PoseName, Joints> = {
  ...POSES,
  jab: j({ head: [36, 11], neck: [35, 17], sB: [30, 19], sF: [39, 19.5], eB: [30, 25], hB: [39, 15], eF: [47, 18], hF: [55, 17], hip: [32, 31], kB: [26, 39], fB: [21, 47], kF: [38, 39], fF: [42, 47] }),
  cross: j({ head: [38, 11], neck: [36, 17.5], sB: [32, 19], sF: [40, 19.5], eB: [45, 18], hB: [56, 16], eF: [38, 24], hF: [39, 14], hip: [33, 31], kB: [27, 40], fB: [22, 46], kF: [39, 39], fF: [43, 47] }),
  kickMid: j({ head: [23, 12], neck: [25, 18], sB: [20, 20], sF: [29, 20], eB: [16, 26], hB: [12, 31], eF: [35, 24], hF: [36, 15], hip: [30, 31], kB: [28, 40], fB: [26, 47], kF: [43, 27], fF: [56, 24] }),
  kickHigh: j({ head: [21, 14], neck: [23, 20], sB: [18, 22], sF: [27, 22], eB: [14, 28], hB: [10, 33], eF: [33, 26], hF: [34, 17], hip: [30, 31], kB: [28, 40], fB: [26, 47], kF: [42, 20], fF: [52, 8] }),
  kickLow: j({ head: [27, 12], neck: [27, 18.5], sB: [22, 20.5], sF: [31, 20.5], eB: [18, 27], hB: [15, 32], hip: [30, 31], kB: [27, 40], fB: [24, 47], kF: [42, 36], fF: [53, 42] }),
};
/** Guarda a «respirar»: peito e ombros sobem, joelhos fletem (alterna com a guarda). */
export const HD_IDLE_B: Joints = (() => {
  const up = (pt: Pt, d: number): Pt => [pt[0], pt[1] - d];
  const p = POSES.idle;
  return { ...p, head: up(p.head, 0.9), neck: up(p.neck, 0.9), sB: up(p.sB, 0.9), sF: up(p.sF, 0.9), eB: up(p.eB, 0.6), eF: up(p.eF, 0.6), hB: up(p.hB, 1.1), hF: up(p.hF, 1.3),
    hip: [p.hip[0], p.hip[1] + 0.4], kB: [p.kB[0] + 0.5, p.kB[1] + 0.3], kF: [p.kF[0] + 0.5, p.kF[1] + 0.3] };
})();
const FIGHT_POSES = new Set<PoseName>(["jab", "cross", "hook", "upper", "elbow", "kickF", "kickLow", "kickMid", "kickHigh", "teep", "knee", "jumpKnee", "jumpElbow", "jumpKick", "sweep", "shoot", "throw", "submit", "submitLeg", "submitChoke", "grip"]);
/** Expressão da cara em cada pose (boneco HD). */
export const exprOf = (name: PoseName): Expr => (name === "hit" ? "hurt" : FIGHT_POSES.has(name) ? "fight" : "calm");

/** Pose intermédia entre duas poses (quadros extra dos golpes no boneco HD). */
export function lerpJoints(a: Joints, z: Joints, t: number): Joints {
  const o = {} as Joints;
  for (const k of Object.keys(a) as (keyof Joints)[]) o[k] = [a[k][0] + (z[k][0] - a[k][0]) * t, a[k][1] + (z[k][1] - a[k][1]) * t];
  return o;
}

/** Boneco HD do Modo História (2026-12-13): grelha 2× mais fina, desenhada 1,5× maior que o boneco de esqueleto. */
export const SK_HD_R = 2;
export const SK_HD_SCALE = 3;

/** Todas as poses de um lutador (para o jogo). `R` = finura da grelha (1 normal, SK_HD_R no HD). */
export function buildSkeletonPoses(look: FighterLook, R = 1): Record<PoseName, PoseGrid> {
  const clean: FighterLook = { ...look, aura: null, limbs: [] };
  const out = {} as Record<PoseName, PoseGrid>;
  for (const name of Object.keys(POSES) as PoseName[]) out[name] = R > 1 ? drawSkeletonFighter(clean, HD_POSES[name], R, exprOf(name)) : drawSkeletonFighter(clean, POSES[name], R);
  return out;
}
