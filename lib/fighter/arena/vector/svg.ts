/**
 * O boneco em vetor em SVG, para os avatares (perfil, início, coach, cartões da Arena).
 * Usa o mesmo desenho do combate: um «canvas» que, em vez de pintar, guarda as formas. Sem estado e
 * sem browser, por isso serve no servidor e no cliente.
 */
import type { FighterLook } from "../../pixel-fighter";
import { drawSignature, drawVectorFighter, vectorLook } from "./draw";
import { GUARD, solve, type Pose } from "./rig";

type Matrix = [number, number, number, number, number, number];
export type SvgShape = {
  d: string; transform?: string; opacity?: number;
  /** Cor, ou o número do gradiente. */ fill?: string | number;
  stroke?: string; width?: number; cap?: "round" | "butt" | "square"; join?: "round" | "bevel" | "miter";
  /** Número do recorte. */ clip?: number;
};
export type SvgGradient = { cx: number; cy: number; r: number; stops: { offset: number; color: string; opacity: number }[] };
export type SvgDrawing = { shapes: SvgShape[]; clips: { d: string; transform?: string }[]; gradients: SvgGradient[] };

/** Duas casas chegam e dão o mesmo texto no servidor e no browser. */
const n = (v: number) => { const r = Math.round(v * 100) / 100; return Object.is(r, -0) ? 0 : r; };

class Gradient {
  stops: SvgGradient["stops"] = [];
  constructor(readonly index: number, private r0: number, private r1: number) {}
  addColorStop(at: number, color: string) {
    const alpha = color.length === 9 ? parseInt(color.slice(7), 16) / 255 : 1;
    this.stops.push({ offset: n((this.r0 + (this.r1 - this.r0) * at) / this.r1), color: color.slice(0, 7), opacity: n(alpha) });
  }
}

/** Só as operações do canvas que o desenho do boneco usa. */
class SvgCanvas {
  readonly out: SvgDrawing = { shapes: [], clips: [], gradients: [] };
  fillStyle: string | Gradient = "#000000"; strokeStyle = "#000000"; lineWidth = 1; globalAlpha = 1;
  lineCap: "round" | "butt" | "square" = "butt"; lineJoin: "round" | "bevel" | "miter" = "miter";
  private m: Matrix = [1, 0, 0, 1, 0, 0];
  private clipId: number | undefined;
  private stack: { m: Matrix; clipId: number | undefined; state: Pick<SvgCanvas, "fillStyle" | "strokeStyle" | "lineWidth" | "globalAlpha" | "lineCap" | "lineJoin"> }[] = [];
  private d = "";

  save() {
    const { fillStyle, strokeStyle, lineWidth, globalAlpha, lineCap, lineJoin } = this;
    this.stack.push({ m: this.m, clipId: this.clipId, state: { fillStyle, strokeStyle, lineWidth, globalAlpha, lineCap, lineJoin } });
  }
  restore() { const s = this.stack.pop(); if (s) { this.m = s.m; this.clipId = s.clipId; Object.assign(this, s.state); } }
  private mul([a, b, c, d, e, f]: Matrix) {
    const [A, B, C, D, E, F] = this.m;
    this.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  }
  translate(x: number, y: number) { this.mul([1, 0, 0, 1, x, y]); }
  scale(x: number, y: number) { this.mul([x, 0, 0, y, 0, 0]); }
  rotate(a: number) { this.mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); }

  beginPath() { this.d = ""; }
  closePath() { this.d += "Z"; }
  moveTo(x: number, y: number) { this.d += `M${n(x)} ${n(y)}`; }
  lineTo(x: number, y: number) { this.d += `${this.d ? "L" : "M"}${n(x)} ${n(y)}`; }
  quadraticCurveTo(a: number, b: number, x: number, y: number) { this.d += `Q${n(a)} ${n(b)} ${n(x)} ${n(y)}`; }
  arc(x: number, y: number, r: number, from: number, to: number) { this.ellipse(x, y, r, r, 0, from, to); }
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, from: number, to: number) {
    const p = (t: number) => {
      const u = rx * Math.cos(t), v = ry * Math.sin(t);
      return `${n(x + u * Math.cos(rot) - v * Math.sin(rot))} ${n(y + u * Math.sin(rot) + v * Math.cos(rot))}`;
    };
    const arc = (t: number, large: 0 | 1) => `A${n(rx)} ${n(ry)} ${n((rot * 180) / Math.PI)} ${large} 1 ${p(t)}`;
    this.d += `${this.d ? "L" : "M"}${p(from)}`;
    if (to - from >= Math.PI * 2) this.d += `${arc(from + Math.PI, 0)}${arc(from, 0)}Z`;
    else this.d += arc(to, to - from > Math.PI ? 1 : 0);
  }

  private transform() { const m = this.m.map((v) => Math.round(v * 1e4) / 1e4 || 0); return m.join() === "1,0,0,1,0,0" ? undefined : `matrix(${m.join(" ")})`; }
  private push(s: Omit<SvgShape, "transform" | "opacity" | "clip">) {
    this.out.shapes.push({ ...s, transform: this.transform(), opacity: this.globalAlpha < 1 ? n(this.globalAlpha) : undefined, clip: this.clipId });
  }
  fill() { this.push({ d: this.d, fill: typeof this.fillStyle === "string" ? this.fillStyle : this.fillStyle.index }); }
  stroke() { this.push({ d: this.d, stroke: this.strokeStyle, width: n(this.lineWidth), cap: this.lineCap, join: this.lineJoin }); }
  fillRect(x: number, y: number, w: number, h: number) {
    const keep = this.d;
    this.d = `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}Z`; this.fill(); this.d = keep;
  }
  /** Um recorte de cada vez: o desenho nunca os encaixa. */
  clip() { this.clipId = this.out.clips.push({ d: this.d, transform: this.transform() }) - 1; }
  createRadialGradient(cx: number, cy: number, r0: number, _x: number, _y: number, r: number) {
    const g = new Gradient(this.out.gradients.length, r0, r);
    this.out.gradients.push({ cx: n(cx), cy: n(cy), r: n(r), stops: g.stops });
    return g;
  }
}

/** Zona visível: pés em baixo, espaço para o cabelo e o chapéu mais altos. Mesma proporção (24×25) do avatar em píxeis. */
export const AVATAR_VIEW = { x: -79.2, y: -158, w: 158.4, h: 165 };
const STANCE = solve(GUARD, 0, 1, "H");
/** Pose do armário: braços baixos, para se verem a cara, a barba e o peito. */
export const SHOW: Pose = { ...GUARD, lean: 1, head: 0, uF: 24, fF: 84, uB: -46, fB: -14, tF: 22, sF: -2, tB: -14, sB: -26, ftB: 76, tw: 0.25 };
const SHOWN = solve(SHOW, 0, 1, "H");
/** Recortes das miniaturas do armário (24 × 25, como o avatar). */
export type AvatarCrop = "full" | "head" | "torso" | "arms" | "shorts";
const crop = (x: number, y: number, w: number) => ({ x: x - w / 2, y: y - (w * 25) / 48, w, h: (w * 25) / 24 });
export const AVATAR_CROPS: Record<AvatarCrop, typeof AVATAR_VIEW> = {
  full: AVATAR_VIEW,
  head: crop(SHOWN.head.x - 1, SHOWN.head.y + 6, 66),
  torso: crop(SHOWN.sh.x + 2, SHOWN.sh.y + 17, 76),
  arms: crop(SHOWN.sh.x + 4, SHOWN.sh.y + 14, 72),
  shorts: crop(SHOWN.hip.x + 3, SHOWN.hip.y + 16, 66),
};

/** O lutador em guarda (ou de braços baixos), com as marcas das técnicas de assinatura. */
export function fighterDrawing(look: FighterLook, relaxed = false): SvgDrawing {
  const canvas = new SvgCanvas(), c = canvas as unknown as CanvasRenderingContext2D;
  const rig = relaxed ? SHOWN : STANCE;
  drawVectorFighter(c, rig, vectorLook(look), 0, "calm", 0);
  drawSignature(c, rig, look.limbs);
  return canvas.out;
}
