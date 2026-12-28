/**
 * Desenho do boneco em vetor no canvas da Arena. Lê o aspeto do lutador (o mesmo do boneco em píxeis):
 * pele, cabelo, luvas, calções, faixa/mongkol, braçadeira do grau, aura, traços e roupa de boxe.
 */
import type { FighterLook } from "../../pixel-fighter";
import { mix, type Pt, type Rig } from "./rig";

type C2D = CanvasRenderingContext2D;
type Side = "F" | "B";
const INK = "#17100f";

/** Mistura duas cores (#rrggbb): t = 0 dá a primeira. */
function blendHex(a: string, b: string, t: number): string {
  const ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16) || 0;
  return `#${[1, 3, 5].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, "0")).join("")}`;
}
const dark = (h: string, f: number) => (f >= 1 ? h : blendHex("#000000", h, f));

export type VectorLook = {
  skin: string; gloves: string; shorts: string; trim: string; hair: string; wraps: string;
  hairStyle: FighterLook["hairStyle"]; headgear: FighterLook["headgear"]; band: string[] | null;
  /** Camisola (boxe). */ shirt: string | null; boxe: boolean; aura: string | null;
  arm: number; leg: number; wide: number; scale: number;
  beard: string | null; topknot: string | null; longhair: string | null;
};

/** Aspeto do Fighter → cores e medidas do boneco. `flash` = versão clara, para quem leva o golpe. */
export function vectorLook(look: FighterLook, flash = false): VectorLook {
  const l = (c: string) => (flash ? blendHex(c, "#ffffff", 0.5) : c);
  const extra = (k: string) => { const e = look.extras?.find((x) => x.kind === k); return e ? l(e.color ?? look.hairColor) : null; };
  const boxe = look.outfit === "boxe";
  return {
    skin: l(look.skin), gloves: l(look.gloves), shorts: l(look.shorts), trim: l(look.shortsTrim), hair: l(look.hairColor), wraps: l("#ece7dd"),
    hairStyle: look.hairStyle, band: look.bandColors?.length ? look.bandColors.map(l) : null,
    headgear: look.headgear ? { ...look.headgear, color: l(look.headgear.color), trim: look.headgear.trim ? l(look.headgear.trim) : undefined } : null,
    shirt: boxe ? l(look.outfitColor ?? "#dc2626") : null, boxe, aura: look.aura,
    arm: look.morph.arms ? 1.16 : 1, leg: look.morph.legs ? 1.14 : 1, wide: look.morph.shoulders ? 2.5 : 0, scale: 1 + look.morph.height * 0.05,
    beard: extra("beard"), topknot: extra("topknot"), longhair: extra("longhair"),
  };
}

function line(c: C2D, a: Pt, b: Pt, w: number, col: string, cap: CanvasLineCap = "round") {
  c.lineCap = cap; c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
}
function dot(c: C2D, p: Pt, r: number, col: string) { c.fillStyle = col; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); }
function oval(c: C2D, x: number, y: number, rx: number, ry: number, rot: number, col: string) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7); c.fill(); }
/** Oval com contorno. */
function blob(c: C2D, x: number, y: number, rx: number, ry: number, rot: number, col: string) { oval(c, x, y, rx + 1.9, ry + 1.9, rot, INK); oval(c, x, y, rx, ry, rot, col); }
function quad(c: C2D, a: Pt, b: Pt, wa: number, wb: number, col: string, lw: number) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d;
  c.lineJoin = "round"; c.lineWidth = lw; c.strokeStyle = c.fillStyle = col; c.beginPath();
  c.moveTo(a.x + nx * wa, a.y + ny * wa); c.lineTo(b.x + nx * wb, b.y + ny * wb); c.lineTo(b.x - nx * wb, b.y - ny * wb); c.lineTo(a.x - nx * wa, a.y - ny * wa);
  c.closePath(); c.fill(); c.stroke();
}

/** Perna (`f` = luz: a do lado de lá é mais escura). */
function leg(c: C2D, w: Rig, s: Side, C: VectorLook, f: number) {
  const z = C.leg, p = w[`p${s}`], k = w[`k${s}`], a = w[`a${s}`], t = w[`t${s}`], skin = dark(C.skin, f), wrap = dark(C.wraps, f);
  line(c, p, k, 20 * z, INK); line(c, k, a, 17 * z, INK); line(c, a, t, 13 * z, INK);
  line(c, p, k, 16 * z, skin); line(c, k, a, 13 * z, skin); line(c, a, t, 9 * z, skin);
  if (C.boxe) { // bota
    const top = mix(k, a, 0.55);
    line(c, top, a, 13 * z, wrap, "butt"); line(c, a, t, 9.5 * z, wrap); dot(c, a, 6.5 * z, wrap); line(c, top, mix(k, a, 0.64), 13 * z, dark(C.trim, f), "butt");
  } else line(c, mix(k, a, 0.74), mix(k, a, 0.98), 13.5 * z, wrap, "butt"); // tornozeleira
  // Calções: até ao joelho no boxe, curtos no Muay Thai
  const len = C.boxe ? 0.72 : 0.55, e = mix(p, k, len);
  dot(c, p, 12 * z, INK); line(c, p, e, 24 * z, INK, "butt"); dot(c, p, 10 * z, dark(C.shorts, f)); line(c, p, e, 20 * z, dark(C.shorts, f), "butt");
  line(c, mix(p, k, len - 0.08), e, 20 * z, dark(C.trim, f), "butt"); line(c, e, mix(p, k, len + 0.04), 24 * z, INK, "butt");
}

function arm(c: C2D, w: Rig, s: Side, C: VectorLook, f: number) {
  const z = C.arm, a = w[`s${s}`], e = w[`e${s}`], h = w[`h${s}`], skin = dark(C.skin, f), g = dark(C.gloves, f);
  line(c, a, e, 15 * z, INK); line(c, e, h, 14 * z, INK); line(c, a, e, 11 * z, skin); line(c, e, h, 10 * z, skin);
  // Braçadeira com as cores do grau
  if (C.band) {
    const [c1, c2 = c1] = C.band;
    line(c, mix(a, e, 0.42), mix(a, e, 0.74), 12.5 * z, INK, "butt"); line(c, mix(a, e, 0.46), mix(a, e, 0.7), 11.5 * z, dark(c1, f), "butt"); line(c, mix(a, e, 0.55), mix(a, e, 0.62), 11.5 * z, dark(c2, f), "butt");
  }
  line(c, mix(e, h, 0.5), h, 15 * z, INK, "butt"); line(c, mix(e, h, 0.56), h, 11 * z, dark(C.wraps, f), "butt");
  const r = C.boxe ? 10 : 9;
  dot(c, h, r + 2, INK); dot(c, h, r, g);
  c.globalAlpha = 0.28; dot(c, { x: h.x - 2.5, y: h.y - 3 }, 3.2, "#ffffff"); c.globalAlpha = 1;
}

/** Cabeça a meio de um giratório: vista de trás ou de frente. */
function headTurned(c: C2D, C: VectorLook, back: boolean) {
  const bald = C.hairStyle === "careca" && !C.longhair, hair = C.longhair ?? C.hair;
  if (C.longhair) blob(c, 0, 9, 11, 16, 0, C.longhair);
  if (C.hairStyle === "afro") blob(c, 0, -5, 16.5, 15.5, 0, hair);
  if (C.topknot) blob(c, 0, -16, 5, 4.5, 0, C.topknot);
  if (C.hairStyle === "moicano") blob(c, 0, -15, 3.5, 8, 0, hair);
  dot(c, { x: 0, y: 0 }, 15, INK); dot(c, { x: 0, y: 0 }, 13, C.skin);
  c.save(); c.beginPath(); c.arc(0, 0, 13, 0, 7); c.clip();
  if (!bald) { c.fillStyle = C.hairStyle === "rapado" || C.hairStyle === "moicano" ? blendHex(hair, C.skin, 0.42) : hair; c.fillRect(-14, -14, 28, back ? 21 : 8); }
  if (C.beard && !back) { c.fillStyle = C.beard; c.fillRect(-14, 5, 28, 9); }
  if (C.headgear) { line(c, { x: -14, y: -6 }, { x: 14, y: -6 }, 6.5, INK, "butt"); line(c, { x: -14, y: -6 }, { x: 14, y: -6 }, 4, C.headgear.color, "butt"); }
  c.restore();
  if (back) { if (C.hairStyle === "rabo") blob(c, 0, 5, 4, 10, 0, hair); return; }
  c.strokeStyle = INK; c.lineWidth = 1.8; c.lineCap = "round"; c.beginPath();
  for (const q of [-1, 1]) { c.moveTo(q * 6, -3); c.lineTo(q * 2, -1.6); c.moveTo(q * 4, 0.4); c.lineTo(q * 4, 1.8); }
  c.moveTo(-2.5, 7); c.lineTo(2.5, 7); c.stroke();
}

function headOf(c: C2D, w: Rig, C: VectorLook, face: "calm" | "hurt" | "ko", near: Side) {
  c.save(); c.translate(w.head.x, w.head.y); c.scale(w.dir, 1); c.rotate((w.ha * Math.PI) / 180);
  // Giratórios: de nuca, de frente ou virada para trás.
  const turned = (near === "B" ? -1 : 1) * Math.sin(w.hs);
  if (Math.abs(turned) > 0.7) { headTurned(c, C, turned < 0); c.restore(); return; }
  if (Math.cos(w.hs) < 0) c.scale(-1, 1);
  const style = C.longhair ? "curto" : C.hairStyle, hair = C.longhair ?? C.hair;
  // Atrás da cabeça
  if (C.longhair) blob(c, -11, 9, 6, 17, 0.12, C.longhair);
  if (style === "afro") blob(c, -2, -5, 16.5, 15.5, 0, hair);
  if (style === "rabo") blob(c, -17, 3, 4, 10, 0.4, hair);
  if (C.headgear) { // pontas da faixa ou do mongkol
    const m = C.headgear.kind === "mongkol";
    line(c, { x: -12, y: -6 }, { x: -21, y: m ? -13 : 0 }, 5.5, INK); line(c, { x: -12, y: -6 }, { x: -21, y: m ? -13 : 0 }, 2.8, C.headgear.color);
    if (!m) { line(c, { x: -12, y: -6 }, { x: -18, y: 6 }, 5.5, INK); line(c, { x: -12, y: -6 }, { x: -18, y: 6 }, 2.8, C.headgear.color); }
  }
  dot(c, { x: 0, y: 0 }, 15, INK); dot(c, { x: 0, y: 0 }, 13, C.skin);
  if (style === "moicano") { // crista da testa à nuca
    c.beginPath(); c.moveTo(8, -10);
    for (const [x, y] of [[9, -19], [3, -16], [1, -23], [-4, -17], [-9, -21], [-10, -13], [-17, -13], [-13, -6], [-18, -2], [-11, 2]]) c.lineTo(x, y);
    c.closePath(); c.lineJoin = "round"; c.lineWidth = 3.8; c.strokeStyle = INK; c.stroke(); c.fillStyle = hair; c.fill();
    dot(c, { x: 0, y: 0 }, 13, C.skin);
  }
  if (C.topknot) blob(c, -4, -16, 5, 4.5, 0, C.topknot);
  c.save(); c.beginPath(); c.arc(0, 0, 13, 0, 7); c.clip();
  if (style === "careca") { c.globalAlpha = 0.35; oval(c, -1, -9, 5, 2.2, -0.2, "#ffffff"); c.globalAlpha = 1; }
  else {
    // Rapado (e os lados do moicano): o cabelo deixa ver a pele.
    const col = style === "rapado" || style === "moicano" ? blendHex(hair, C.skin, 0.42) : hair;
    oval(c, -4, -7, 13, style === "rapado" ? 7.5 : 9, -0.15, col); c.fillStyle = col; c.fillRect(-14, -8, 9, style === "rapado" ? 9 : 11);
    if (style === "moicano") { c.lineWidth = 5; c.strokeStyle = hair; c.beginPath(); c.arc(0, 0, 11.5, Math.PI * 0.95, Math.PI * 1.7); c.stroke(); }
  }
  if (C.beard) { oval(c, 3, 11, 10, 6.5, 0, C.beard); c.fillStyle = C.beard; c.fillRect(-4, 3, 4, 8); }
  if (C.headgear) {
    const m = C.headgear.kind === "mongkol";
    line(c, { x: -14, y: -6 }, { x: 14, y: -6 }, m ? 8 : 6.5, INK, "butt"); line(c, { x: -14, y: -6 }, { x: 14, y: -6 }, m ? 5.4 : 4, C.headgear.color, "butt");
    if (m) for (let x = -12; x <= 12; x += 6) line(c, { x: x - 1.2, y: -3.6 }, { x: x + 1.2, y: -8.4 }, 1.8, C.headgear.trim ?? "#dc2626", "butt");
  }
  c.restore();
  if (style === "afro") { oval(c, -6, -9, 5, 3, -0.5, blendHex(hair, "#ffffff", 0.14)); }
  dot(c, { x: -3, y: 1.5 }, 2.8, dark(C.skin, 0.8)); // orelha
  c.strokeStyle = INK; c.lineWidth = 1.8; c.lineCap = "round"; c.beginPath();
  if (face === "ko") { c.moveTo(5, -2); c.lineTo(9, 2); c.moveTo(9, -2); c.lineTo(5, 2); }
  else if (face === "hurt") { c.moveTo(5, -2.2); c.lineTo(9, 0); c.lineTo(5, 1.6); }
  else { c.moveTo(4.5, -2.8); c.lineTo(10, -1.2); c.moveTo(7.6, 0); c.lineTo(7.6, 1.6); }
  if (face === "calm") { c.moveTo(6, 7); c.lineTo(10, 6.4); }
  c.stroke();
  if (face !== "calm") oval(c, 8, 7, 2.4, 2, 0, INK);
  c.restore();
}

/** Costas ou peito, quando o corpo roda (as costas aparecem se a perna que chuta é a do nosso lado). */
function muscles(c: C2D, w: Rig, near: Side) {
  const d = Math.hypot(w.hip.x - w.sh.x, w.hip.y - w.sh.y) || 1, y = { x: (w.hip.x - w.sh.x) / d, y: (w.hip.y - w.sh.y) / d };
  const T = (a: number, b: number): Pt => ({ x: w.sh.x + y.x * b + y.y * a, y: w.sh.y + y.y * b - y.x * a });
  const L = (...q: [number, number][]) => {
    const p = q.map(([a, b]) => T(a, b));
    c.beginPath(); c.moveTo(p[0].x, p[0].y);
    if (p.length === 3) c.quadraticCurveTo(p[1].x, p[1].y, p[2].x, p[2].y); else c.lineTo(p[1].x, p[1].y);
    c.stroke();
  };
  c.save(); c.globalAlpha = 0.38 * Math.abs(Math.sin(w.yaw)); c.strokeStyle = INK; c.lineWidth = 1.8; c.lineCap = "round";
  if ((near === "B") === Math.sin(w.yaw) > 0) { L([0, 5], [0, 30]); for (const s of [-1, 1]) { L([s * 11, 7], [s * 3, 11], [s * 8, 18]); L([s * 11, 21], [s * 8, 26], [s * 4, 29]); } }
  else { L([0, 8], [0, 29]); for (const s of [-1, 1]) { L([s * 13, 13], [s * 8, 19], [s * 1, 15]); L([s * 2, 20], [s * 6, 20]); L([s * 2, 25], [s * 6, 25]); } }
  c.restore();
}

/** Brilho da aura, a pulsar, com faúlhas a subir. */
function aura(c: C2D, w: Rig, col: string, t: number) {
  const m = mix(w.hip, w.sh, 0.4), r = 78 + 5 * Math.sin(t * 0.09);
  const g = c.createRadialGradient(m.x, m.y, 12, m.x, m.y, r);
  g.addColorStop(0, `${col}99`); g.addColorStop(0.55, `${col}40`); g.addColorStop(1, `${col}00`);
  c.fillStyle = g; c.fillRect(m.x - r, m.y - r, r * 2, r * 2);
  for (let i = 0; i < 7; i++) {
    const q = ((t * 0.011 + i * 0.37) % 1), x = m.x + Math.sin(i * 2.4 + t * 0.03) * (18 + i * 4);
    c.globalAlpha = 0.8 * (1 - q); dot(c, { x, y: m.y + 50 - q * 110 }, 2.4 * (1 - q) + 0.6, col);
  }
  c.globalAlpha = 1;
}

/** Desenha o lutador. O chão é y = 0 e `x` o centro (para a altura do corpo). */
export function drawVectorFighter(c: C2D, w: Rig, C: VectorLook, x: number, face: "calm" | "hurt" | "ko", t: number) {
  // Os dois lutam com o pé esquerdo à frente: virado para a direita vê-se o lado de trás.
  // A meio de um giratório é o outro lado que fica à vista.
  const side: Side = w.dir === 1 ? "B" : "F", other: Side = side === "B" ? "F" : "B";
  const near: Side = Math.cos(w.yaw) > -0.05 ? side : other, far: Side = near === "B" ? "F" : "B";
  const tw = Math.abs(Math.sin(w.yaw)), light = 0.8 + 0.12 * tw;
  c.save();
  if (C.scale !== 1) { c.translate(x, 0); c.scale(C.scale, C.scale); c.translate(-x, 0); }
  if (C.aura) aura(c, w, C.aura, t);
  arm(c, w, far, C, light); leg(c, w, far, C, light);
  line(c, w.sh, w.head, 14, INK); line(c, w.sh, w.head, 10, dark(C.skin, 0.85));
  const top = mix(w.sh, w.hip, 0.12), W1 = 10 + 5 * tw + C.wide, W2 = 7 + 3 * tw + C.wide * 0.4;
  quad(c, top, w.hip, W1, W2, INK, 12); quad(c, top, w.hip, W1, W2, C.shirt ?? C.skin, 8);
  if (C.shirt) dot(c, mix(w.sh, w.head, 0.12), 6, C.skin);
  c.globalAlpha = 0.16 * (1 - tw); line(c, mix(w.sh, w.hip, 0.42), mix(w.sh, w.hip, 0.8), 3, "#000000"); c.globalAlpha = 1;
  if (tw > 0.05 && !C.shirt) muscles(c, w, side);
  headOf(c, w, C, face, side);
  const u = mix(w.hip, w.sh, 0.18), d = mix(w.hip, w.sh, -0.1);
  quad(c, u, d, 8 + 3 * tw, 9 + 4 * tw, INK, 10); quad(c, u, d, 8 + 3 * tw, 9 + 4 * tw, C.shorts, 6);
  quad(c, mix(w.hip, w.sh, 0.24), u, 9 + 3 * tw, 9 + 3 * tw, C.trim, 3);
  leg(c, w, near, C, 1); arm(c, w, near, C, 1);
  c.restore();
}

export function drawVectorShadow(c: C2D, w: Rig, height: number) {
  const xs = [w.hip.x, w.aF.x, w.sh.x, ...(w.aB.y > -25 - height ? [w.aB.x] : [])], l = Math.min(...xs), r = Math.max(...xs);
  const k = Math.max(0.5, 1 - height * 0.008);
  oval(c, (l + r) / 2, 2, ((r - l) / 2 + 14) * k, 5 * k, 0, "rgba(10,6,14,.42)");
}

/** Rasto claro do golpe. */
export function drawVectorTrail(c: C2D, pts: Pt[]) {
  for (let i = 1; i < pts.length; i++) { c.globalAlpha = (0.45 * i) / pts.length; line(c, pts[i - 1], pts[i], (14 * i) / pts.length + 2, "#fff3dc"); }
  c.globalAlpha = 1;
}

/** Estrela do impacto (`t` de 0 a 1). */
export function drawVectorStar(c: C2D, x: number, y: number, t: number, big: boolean) {
  const r = (big ? 18 : 11) + (big ? 30 : 18) * (1 - (1 - t) ** 2);
  c.save(); c.translate(x, y); c.rotate(0.2); c.globalAlpha = (1 - t) * 0.85;
  for (const [k, col] of [[1, "#ff8a2e"], [0.72, "#ffe3a8"], [0.42, "#ffffff"]] as const) {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 24; i++) { const q = r * k * (i % 2 ? 0.52 : i % 4 ? 1.12 : 0.88), a = (i * Math.PI) / 12; c.lineTo(q * Math.cos(a), q * Math.sin(a)); }
    c.fill();
  }
  c.restore();
}
