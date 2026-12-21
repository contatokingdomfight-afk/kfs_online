/**
 * Cenários da Arena (480×270, pixel art em canvas). Cada cenário tem uma camada fixa de fundo,
 * animação ambiente (público, sacos, lanternas…) e uma camada fixa da frente (cordas, postes),
 * desenhadas por esta ordem antes dos lutadores. O chão dos lutadores fica sempre em y = 246.
 */

export type StageId = "kingdom" | "ringue" | "ginasio" | "templo";

export const STAGES: { id: StageId; name: string; icon: string; desc: string }[] = [
  { id: "kingdom", name: "Kingdom Fight", icon: "⭐", desc: "A nossa sala em Sintra" },
  { id: "ringue", name: "Ringue", icon: "🥊", desc: "Noite de combate com público" },
  { id: "ginasio", name: "Ginásio", icon: "🏋️", desc: "Tatamis e sacos de boxe" },
  { id: "templo", name: "Templo", icon: "🛕", desc: "Ringue ao ar livre ao pôr do sol" },
];

export type Stage = { draw: (ctx: CanvasRenderingContext2D, t: number) => void };

/** Emblema da escola reduzido a poucos píxeis (fica com ar 8 bits ao ser ampliado no ecrã). */
type Logo = (size: number) => HTMLCanvasElement | null;
function logoMaker(img: HTMLImageElement | null | undefined): Logo {
  const cache = new Map<number, HTMLCanvasElement>();
  return (size) => {
    if (!img || !img.complete || !img.naturalWidth) return null;
    let cv = cache.get(size);
    if (!cv) {
      cv = document.createElement("canvas"); cv.width = size; cv.height = size;
      const c = cv.getContext("2d")!; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
      c.drawImage(img, 0, 0, size, size);
      cache.set(size, cv);
    }
    return cv;
  };
}

type C2D = CanvasRenderingContext2D;
const W = 480, H = 270;

function layer(paint: (c: C2D) => void): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!;
  c.imageSmoothingEnabled = false;
  paint(c);
  return cv;
}
const rect = (c: C2D, x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const grad = (c: C2D, y0: number, y1: number, stops: [number, string][]) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, s]) => g.addColorStop(o, s)); return g; };
/** Número pseudo-aleatório estável (o cenário não «treme» entre frames). */
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function banner(c: C2D, label: string, y: number, color: string) {
  c.font = "bold 9px monospace"; c.textAlign = "center";
  const w = Math.max(128, c.measureText(label).width + 24);
  rect(c, 240 - w / 2, y, w, 16, "#0b0d12");
  c.strokeStyle = color; c.lineWidth = 2; c.strokeRect(240 - w / 2, y, w, 16);
  c.fillStyle = color; c.fillText(label, 240, y + 11);
}

function ropes(c: C2D, colors: [string, string, string], post: string, cap: [string, string]) {
  rect(c, 10, 112, 8, 76, post); rect(c, 462, 112, 8, 76, post);
  rect(c, 8, 108, 12, 10, cap[0]); rect(c, 460, 108, 12, 10, cap[1]);
  [124, 140, 156].forEach((y, i) => { rect(c, 14, y, 452, 3, colors[i]); rect(c, 14, y + 3, 452, 1, "#0004"); });
}

function apron(c: C2D, label: string, base: string, text: string) {
  rect(c, 0, 252, W, 18, base); rect(c, 0, 252, W, 2, "#0006");
  c.fillStyle = text; c.font = "8px monospace"; c.textAlign = "left"; c.fillText(label, 24, 264);
  c.textAlign = "right"; c.fillText("KINGDOM ARENA", 456, 264);
}

// ---------------------------------------------------------------- Ringue

function ringue(school: string, logo: Logo): Stage {
  const label = school.toUpperCase().slice(0, 22);
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 140, [[0, "#0d0a1d"], [1, "#2a1846"]]); c.fillRect(0, 0, W, 140);
    rect(c, 0, 66, W, 76, "#140f22");
    banner(c, label, 46, "#f97316");
    c.fillStyle = grad(c, 160, 270, [[0, "#5b6b8c"], [1, "#39445f"]]); c.fillRect(0, 160, W, 110);
    for (let x = 0; x < W; x += 48) rect(c, x, 160, 1, 92, "#ffffff0d");
    // Logótipo no tapete
    c.strokeStyle = "#ffffff1f"; c.lineWidth = 2; c.beginPath(); c.ellipse(240, 208, 70, 16, 0, 0, Math.PI * 2); c.stroke();
  });
  const front = layer((c) => {
    ropes(c, ["#dc2626", "#f4f4f5", "#2563eb"], "#d4d4d8", ["#dc2626", "#2563eb"]);
    apron(c, label, "#1d2333", "#64748b");
  });
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      const big = logo(30), mat = logo(56);
      if (big) { ctx.fillStyle = "#0b0d12"; ctx.fillRect(222, 12, 36, 34); ctx.strokeStyle = "#f97316"; ctx.lineWidth = 1; ctx.strokeRect(222.5, 12.5, 35, 33); ctx.drawImage(big, 225, 14); }
      if (mat) { ctx.save(); ctx.globalAlpha = 0.28; ctx.drawImage(mat, 212, 196, 56, 24); ctx.restore(); }
      // Holofotes a varrer
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (const [x0, ph] of [[120, 0], [360, 2]] as const) {
        const a = Math.sin(t * 0.012 + ph) * 0.5;
        ctx.fillStyle = "#ffffff12"; ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 + Math.sin(a) * 260 - 40, 160); ctx.lineTo(x0 + Math.sin(a) * 260 + 40, 160); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      // Público a mexer
      for (let row = 0; row < 6; row++) for (let i = 0; i < 40; i++) {
        const x = i * 12 + (row % 2) * 6;
        const bob = Math.sin(t * 0.12 + i * 1.7 + row) > 0.6 ? -1 : 0;
        const y = 72 + row * 11 + bob;
        ctx.fillStyle = row % 2 ? "#2c2148" : "#3b2d5c";
        ctx.fillRect(x + 2, y + 4, 7, 5); ctx.fillRect(x + 3, y, 5, 4);
        if (rnd(i * 7 + row) > 0.93 && Math.sin(t * 0.2 + i) > 0.95) { ctx.fillStyle = "#fde68a"; ctx.fillRect(x + 1, y - 3, 2, 3); }
      }
      // Flashes de câmaras
      const k = Math.floor(t / 7);
      if (rnd(k) > 0.55) { const fx = Math.floor(rnd(k + 1) * 470), fy = 74 + Math.floor(rnd(k + 2) * 60); ctx.fillStyle = "#ffffffcc"; ctx.fillRect(fx, fy, 3, 3); ctx.fillStyle = "#ffffff33"; ctx.fillRect(fx - 3, fy - 3, 9, 9); }
      ctx.drawImage(front, 0, 0);
    },
  };
}

// ---------------------------------------------------------------- Ginásio

function ginasio(school: string, logo: Logo): Stage {
  const label = school.toUpperCase().slice(0, 18);
  const back = layer((c) => {
    // Parede de tijolo
    rect(c, 0, 0, W, 162, "#3a2721");
    for (let y = 14, r = 0; y < 162; y += 8, r++) for (let x = (r % 2) * 12 - 12; x < W; x += 24) {
      rect(c, x + 1, y + 1, 22, 6, rnd(x * 3 + y) > 0.5 ? "#4a322a" : "#432d26");
    }
    rect(c, 0, 0, W, 14, "#16100e"); rect(c, 0, 14, W, 2, "#0a0706");
    // Janelas com luz do dia
    for (const x of [150, 286]) {
      rect(c, x, 24, 44, 40, "#0f0a08"); rect(c, x + 3, 27, 38, 34, "#9fd3f5"); rect(c, x + 3, 27, 38, 12, "#c6e6fb");
      rect(c, x + 21, 27, 2, 34, "#0f0a08"); rect(c, x + 3, 43, 38, 2, "#0f0a08");
    }
    // Feixes de luz das janelas
    c.save(); c.globalCompositeOperation = "lighter"; c.fillStyle = "#fff6d51a";
    for (const x of [150, 286]) { c.beginPath(); c.moveTo(x + 3, 64); c.lineTo(x + 41, 64); c.lineTo(x + 90, 250); c.lineTo(x + 20, 250); c.closePath(); c.fill(); }
    c.restore();
    // Nome da escola pintado na parede
    c.font = "bold 26px monospace"; c.textAlign = "center"; c.fillStyle = "#f9731633"; c.fillText(label, 242, 108); c.fillStyle = "#f97316d9"; c.fillText(label, 240, 106);
    c.font = "bold 9px monospace"; c.fillStyle = "#e7c9a9aa"; c.fillText("DISCIPLINA · RESPEITO · EVOLUÇÃO", 240, 124);
    // Relógio de rounds
    rect(c, 404, 26, 56, 26, "#0b0b0b"); rect(c, 404, 26, 56, 2, "#262626");
    // Suporte de pesos
    rect(c, 22, 128, 54, 4, "#1f1f1f"); rect(c, 26, 132, 3, 30, "#1f1f1f"); rect(c, 69, 132, 3, 30, "#1f1f1f");
    for (const [x, r] of [[34, 7], [50, 6], [64, 5]] as const) { c.fillStyle = "#111"; c.beginPath(); c.arc(x, 121, r, 0, Math.PI * 2); c.fill(); c.fillStyle = "#3f3f46"; c.fillRect(x - 1, 120, 2, 2); }
    // Tatamis
    rect(c, 0, 160, W, 110, "#0f172a");
    for (let i = 0, x = 0; x < W; x += 60, i++) rect(c, x, 162, 59, 90, i % 2 ? "#1e3a8a" : "#172554");
    for (let y = 182; y < 252; y += 22) rect(c, 0, y, W, 1, "#0b1020");
    rect(c, 0, 160, W, 3, "#0b1020");
    rect(c, 0, 252, W, 18, "#111827"); rect(c, 0, 252, W, 2, "#030712");
    c.fillStyle = "#475569"; c.font = "8px monospace"; c.textAlign = "left"; c.fillText("GINÁSIO " + label, 24, 264);
  });
  const bag = (ctx: C2D, x: number, t: number, ph: number) => {
    const ang = Math.sin(t * 0.03 + ph) * 0.07;
    ctx.save(); ctx.translate(x, 16); ctx.rotate(ang);
    ctx.fillStyle = "#71717a"; ctx.fillRect(-1, 0, 2, 40);
    ctx.fillStyle = "#111"; ctx.fillRect(-12, 40, 24, 6);
    ctx.fillStyle = "#b91c1c"; ctx.fillRect(-11, 46, 22, 58);
    ctx.fillStyle = "#7f1d1d"; ctx.fillRect(4, 46, 7, 58);
    ctx.fillStyle = "#111"; ctx.fillRect(-11, 64, 22, 3); ctx.fillRect(-11, 92, 22, 3);
    ctx.fillStyle = "#fca5a5"; ctx.fillRect(-9, 50, 3, 10);
    ctx.restore();
  };
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      const lg = logo(36);
      if (lg) ctx.drawImage(lg, 222, 26);
      // Relógio a contar (pisca no fim do minuto)
      const sec = 180 - (Math.floor(t / 60) % 180);
      const txt = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
      ctx.font = "bold 14px monospace"; ctx.textAlign = "center";
      ctx.fillStyle = sec <= 10 && Math.floor(t / 15) % 2 ? "#450a0a" : "#ef4444"; ctx.fillText(txt, 432, 45);
      // Pó a flutuar nos feixes de luz
      for (let i = 0; i < 14; i++) {
        const x = 170 + rnd(i) * 160 + Math.sin(t * 0.01 + i) * 6, y = 70 + ((rnd(i + 9) * 170 + t * 0.15 * (0.5 + rnd(i + 3))) % 170);
        ctx.fillStyle = "#fff7d699"; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      bag(ctx, 108, t, 0); bag(ctx, 380, t, 1.7);
    },
  };
}

// ---------------------------------------------------------------- Templo ao pôr do sol

function templo(school: string, logo: Logo): Stage {
  const label = school.toUpperCase().slice(0, 22);
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 165, [[0, "#2b1055"], [0.45, "#a8336b"], [0.8, "#f06c4b"], [1, "#f9a24d"]]); c.fillRect(0, 0, W, 165);
    // Estrelas a sair
    for (let i = 0; i < 26; i++) rect(c, rnd(i) * W, rnd(i + 40) * 50, 1, 1, "#ffffff99");
    // Sol retro com riscas
    c.fillStyle = "#ffd27a"; c.beginPath(); c.arc(330, 128, 40, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#ffe8a8"; c.beginPath(); c.arc(330, 128, 30, Math.PI, Math.PI * 1.5); c.fill();
    for (const [y, h] of [[124, 2], [132, 3], [141, 4], [151, 5]] as const) { c.fillStyle = grad(c, y, y + h, [[0, "#f06c4b"], [1, "#f58a4b"]]); c.fillRect(288, y, 84, h); }
    // Montanhas
    const hills = (pts: [number, number][], col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, 165); pts.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(W, 165); c.closePath(); c.fill(); };
    hills([[0, 118], [60, 96], [130, 120], [210, 92], [300, 124], [380, 100], [480, 122]], "#7a2f63");
    hills([[0, 140], [90, 118], [170, 138], [260, 122], [350, 142], [430, 124], [480, 136]], "#4a1d4d");
    // Templo (silhueta com telhados em degraus)
    const sil = "#1a0b24";
    rect(c, 54, 128, 118, 37, sil);
    const roof = (cx: number, y: number, w: number, h: number) => { c.fillStyle = sil; c.beginPath(); c.moveTo(cx - w / 2, y + h); c.lineTo(cx, y); c.lineTo(cx + w / 2, y + h); c.closePath(); c.fill(); rect(c, cx - w / 2 - 4, y + h - 2, 6, 3, sil); rect(c, cx + w / 2 - 2, y + h - 2, 6, 3, sil); };
    roof(113, 98, 136, 30); roof(113, 80, 100, 26); roof(113, 64, 64, 22); rect(c, 112, 40, 3, 26, sil); rect(c, 110, 36, 7, 4, sil);
    for (const x of [70, 92, 134, 156]) rect(c, x, 136, 4, 29, "#2a1236");
    rect(c, 104, 138, 18, 27, "#f9a24d55");
    // Pagode pequeno à direita
    rect(c, 404, 132, 34, 33, sil); roof(421, 114, 50, 20); roof(421, 100, 34, 16); rect(c, 420, 86, 2, 16, sil);
    // Palmeiras
    const palm = (x: number, lean: number) => {
      c.fillStyle = "#14081c";
      for (let i = 0; i < 70; i++) c.fillRect(Math.round(x + Math.sin(i / 25) * lean), 165 - i, 4, 1);
      const tx = Math.round(x + Math.sin(70 / 25) * lean), ty = 95;
      for (const [dx, dy] of [[-26, 8], [-18, 14], [22, 9], [26, 16], [-8, 16], [10, 18]] as const) {
        c.beginPath(); c.moveTo(tx + 2, ty); c.quadraticCurveTo(tx + dx / 2, ty - 10, tx + dx, ty + dy); c.lineTo(tx + dx, ty + dy + 2); c.quadraticCurveTo(tx + dx / 2, ty - 6, tx + 2, ty + 3); c.fill();
      }
    };
    palm(16, 10); palm(464, -12);
    // Plataforma de pedra
    c.fillStyle = grad(c, 160, 252, [[0, "#8a6a4f"], [1, "#5c4331"]]); c.fillRect(0, 160, W, 92);
    for (let y = 172, r = 0; y < 252; y += 16, r++) { rect(c, 0, y, W, 1, "#3f2d20"); for (let x = (r % 2) * 30; x < W; x += 60) rect(c, x, y - 15, 1, 15, "#3f2d20"); }
    rect(c, 0, 160, W, 3, "#f9a24d55");
  });
  const front = layer((c) => {
    ropes(c, ["#b91c1c", "#facc15", "#b91c1c"], "#7c4a21", ["#facc15", "#facc15"]);
    // Cordão das lanternas entre os postes
    c.strokeStyle = "#1a0b24"; c.lineWidth = 1; c.beginPath(); c.moveTo(14, 30); c.quadraticCurveTo(240, 60, 466, 30); c.stroke();
    apron(c, label, "#3b2416", "#d6a76b");
  });
  const lantern = (ctx: C2D, x: number, y: number, t: number, ph: number) => {
    const sway = Math.sin(t * 0.04 + ph) * 3;
    ctx.save(); ctx.translate(x, y); ctx.rotate(sway * 0.03);
    ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = "#ff9d3a22"; ctx.beginPath(); ctx.arc(0, 12, 16 + Math.sin(t * 0.1 + ph), 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#1a0b24"; ctx.fillRect(-1, 0, 2, 5);
    ctx.fillStyle = "#dc2626"; ctx.fillRect(-6, 5, 12, 14); ctx.fillStyle = "#facc15"; ctx.fillRect(-6, 5, 12, 2); ctx.fillRect(-6, 17, 12, 2);
    ctx.fillStyle = "#fde68a"; ctx.fillRect(-2, 9, 4, 6);
    ctx.restore();
  };
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      // Pássaros a atravessar o céu
      for (let i = 0; i < 3; i++) {
        const x = ((t * (0.35 + i * 0.1) + i * 170) % 560) - 40, y = 34 + i * 12 + Math.sin(t * 0.05 + i) * 3;
        const wing = Math.floor(t / 8 + i) % 2 ? 2 : 0;
        ctx.fillStyle = "#1a0b24"; ctx.fillRect(Math.round(x - 3), Math.round(y - wing), 3, 1); ctx.fillRect(Math.round(x), Math.round(y), 1, 1); ctx.fillRect(Math.round(x + 1), Math.round(y - wing), 3, 1);
      }
      ctx.drawImage(front, 0, 0);
      [[96, 41], [180, 48], [300, 48], [384, 41]].forEach(([x, y], i) => lantern(ctx, x, y, t, i));
      // Estandarte com o emblema, pendurado no cordão
      const lg = logo(28);
      if (lg) {
        ctx.save(); ctx.translate(240, 45); ctx.rotate(Math.sin(t * 0.03) * 0.04);
        ctx.fillStyle = "#1a0b24"; ctx.fillRect(-1, 0, 2, 4);
        ctx.fillStyle = "#7f1d1d"; ctx.fillRect(-18, 4, 36, 40); ctx.fillStyle = "#facc15"; ctx.fillRect(-18, 4, 36, 2); ctx.fillRect(-18, 42, 36, 2);
        ctx.beginPath(); ctx.moveTo(-18, 44); ctx.lineTo(0, 52); ctx.lineTo(18, 44); ctx.closePath(); ctx.fillStyle = "#7f1d1d"; ctx.fill();
        ctx.drawImage(lg, -14, 10);
        ctx.restore();
      }
      // Pirilampos junto ao chão
      for (let i = 0; i < 10; i++) {
        const on = Math.sin(t * 0.08 + i * 2.3) > 0.4;
        if (!on) continue;
        const x = rnd(i + 70) * W + Math.sin(t * 0.02 + i) * 8, y = 168 + rnd(i + 90) * 30 + Math.cos(t * 0.03 + i) * 4;
        ctx.fillStyle = "#fef08a"; ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
      }
    },
  };
}

// ---------------------------------------------------------------- Kingdom Fight (a sala real, em Sintra)

function kingdom(logo: Logo): Stage {
  const back = layer((c) => {
    // Teto escuro com o rebaixo oval e os focos
    rect(c, 0, 0, W, 60, "#1a1b20");
    c.fillStyle = "#24262d"; c.beginPath(); c.ellipse(300, 18, 210, 34, 0, 0, Math.PI); c.fill();
    c.strokeStyle = "#3a3d46"; c.lineWidth = 2; c.beginPath(); c.ellipse(300, 18, 210, 34, 0, 0, Math.PI); c.stroke();
    for (const [x, y] of [[120, 10], [330, 8], [190, 34], [270, 40], [380, 36], [430, 24]] as const) {
      const g = c.createRadialGradient(x, y, 0, x, y, 14); g.addColorStop(0, "#ffffffaa"); g.addColorStop(1, "#ffffff00");
      c.fillStyle = g; c.fillRect(x - 14, y - 14, 28, 28); rect(c, x - 3, y - 1, 6, 2, "#ffffff");
    }
    // Parede do fundo (preta) e painéis da direita
    rect(c, 0, 56, W, 114, "#111215");
    for (let x = 440; x < W; x += 6) rect(c, x, 56, 1, 114, "#1b1c21");
    rect(c, 0, 168, W, 2, "#7c7c80");
    // Janelas: casa branca com telhado vermelho lá fora
    const win = (x: number, y: number, w: number, h: number, seed: number) => {
      rect(c, x - 3, y - 3, w + 6, h + 6, "#d4d4d8");
      c.fillStyle = grad(c, y, y + h, [[0, "#cfe6f7"], [1, "#eef6fb"]]); c.fillRect(x, y, w, h);
      rect(c, x, y + h * 0.45, w, h * 0.55, "#ebe5d8");
      c.fillStyle = "#b4472f"; c.beginPath(); c.moveTo(x - 2, y + h * 0.5); c.lineTo(x + w * 0.35, y + h * 0.18); c.lineTo(x + w + 2, y + h * 0.22); c.lineTo(x + w + 2, y + h * 0.5); c.closePath(); c.fill();
      for (let i = 0; i < 5; i++) rect(c, x + i * (w / 5), y + h * 0.3, 1, h * 0.18, "#8f3522");
      for (let i = 0; i < 3; i++) rect(c, x + 6 + i * (w / 3.2), y + h * 0.62, 6, 8, "#9aa4ad");
      rect(c, x + w * (0.6 + rnd(seed) * 0.2), y, 1, h * 0.7, "#4b5563");
      rect(c, x - 3, y + h, w + 6, 3, "#e5e5e5");
    };
    win(238, 72, 46, 60, 1); win(330, 70, 104, 62, 2);
    // Luvas nos parapeitos
    for (const [x, col] of [[256, "#0a0a0a"], [344, "#0a0a0a"], [406, "#111"], [418, "#111"]] as const) { rect(c, x, 128, 8, 6, col); rect(c, x + 1, 126, 5, 2, col); }
    // Suporte dos sacos na parede
    rect(c, 70, 62, 118, 4, "#3f3f46"); for (const x of [74, 130, 184]) rect(c, x, 58, 3, 12, "#52525b");
    // Cordas penduradas e saco de velocidade (à esquerda)
    for (let i = 0; i < 5; i++) { c.strokeStyle = i % 2 ? "#6b7280" : "#9ca3af"; c.lineWidth = 1; c.beginPath(); c.moveTo(78 + i * 3, 66); c.quadraticCurveTo(70 + i * 4, 120, 82 + i * 2, 150); c.stroke(); }
    rect(c, 59, 96, 2, 72, "#52525b"); c.fillStyle = "#18181b"; c.beginPath(); c.ellipse(60, 168, 10, 3, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#27272a"; c.beginPath(); c.arc(60, 92, 5, 0, Math.PI * 2); c.fill();
    // Banco com material (à direita)
    rect(c, 404, 150, 58, 4, "#a16207"); rect(c, 408, 154, 3, 14, "#854d0e"); rect(c, 455, 154, 3, 14, "#854d0e");
    for (const [x, w, col] of [[408, 12, "#0a0a0a"], [420, 10, "#1f2937"], [430, 12, "#0a0a0a"], [443, 8, "#ca8a04"]] as const) rect(c, x, 141, w, 9, col);
    // Chão: placas EVA, faixa escura atrás, faixa clara, escura à frente (como na sala)
    const bands: [number, number, string, string][] = [[170, 196, "#2a2c31", "#313339"], [196, 216, "#6b7079", "#777c85"], [216, 252, "#25272c", "#2d2f35"]];
    for (const [y0, y1, a, b] of bands) {
      rect(c, 0, y0, W, y1 - y0, a);
      for (let y = y0; y < y1; y += 3) for (let x = (y / 3) % 2 ? 0 : 3; x < W; x += 6) rect(c, x, y, 3, 2, b);
      for (let x = 0; x < W; x += 48) for (let y = y0; y < y1; y += 4) rect(c, x + (y % 8 ? 1 : 0), y, 1, 2, "#00000055");
    }
    for (const y of [196, 216]) for (let x = 0; x < W; x += 8) rect(c, x, y - (x % 16 ? 1 : 0), 4, 1, "#00000066");
    // Cones vermelhos de agilidade
    c.fillStyle = "#ef4444"; c.beginPath(); c.moveTo(430, 236); c.lineTo(436, 224); c.lineTo(442, 236); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(444, 238); c.lineTo(450, 228); c.lineTo(456, 238); c.closePath(); c.fill();
    // Entrada em mármore (frente)
    for (let x = 0, i = 0; x < W; x += 40, i++) { rect(c, x, 252, 39, 18, i % 2 ? "#e9cdbb" : "#f2ddcf"); rect(c, x + 6, 256 + (i % 3), 14, 1, "#d9a99033"); }
    rect(c, 0, 252, W, 2, "#a1866f");
    c.fillStyle = "#7c5c49"; c.font = "8px monospace"; c.textAlign = "left"; c.fillText("KINGDOM FIGHT · SINTRA", 24, 265);
  });
  const bag = (ctx: C2D, x: number, len: number, col: string, t: number, ph: number) => {
    const ang = Math.sin(t * 0.025 + ph) * 0.05;
    ctx.save(); ctx.translate(x, 66); ctx.rotate(ang);
    ctx.fillStyle = "#a1a1aa"; ctx.fillRect(-1, 0, 2, 10); ctx.fillRect(-5, 10, 10, 2);
    ctx.fillStyle = col; ctx.fillRect(-8, 12, 16, len); ctx.fillRect(-7, 12 + len, 14, 2);
    ctx.fillStyle = "#ffffff14"; ctx.fillRect(-6, 14, 3, len - 6);
    ctx.restore();
  };
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      // Bandeira vermelha e branca a ondular (à esquerda)
      for (let y = 0; y < 150; y += 2) {
        const off = Math.round(Math.sin(t * 0.05 + y * 0.06) * 1.5);
        ctx.fillStyle = "#f4f4f5"; ctx.fillRect(4 + off, y, 5, 2);
        ctx.fillStyle = y % 20 < 10 ? "#e11d48" : "#be123c"; ctx.fillRect(9 + off, y, 18, 2);
      }
      bag(ctx, 100, 66, "#18181b", t, 0); bag(ctx, 136, 62, "#1c1c20", t, 1.3); bag(ctx, 170, 44, "#1e2a44", t, 2.6);
      const lg = logo(40);
      if (lg) ctx.drawImage(lg, 192, 76);
      // Ventoinha de parede a rodar
      const fx = 307, fy = 86;
      ctx.fillStyle = "#0a0a0a"; ctx.beginPath(); ctx.arc(fx, fy, 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#3f3f46"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(fx, fy, 13, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 3; i++) { const a = t * 0.35 + (i * Math.PI * 2) / 3; ctx.fillStyle = "#27272a"; ctx.fillRect(Math.round(fx + Math.cos(a) * 6) - 2, Math.round(fy + Math.sin(a) * 6) - 2, 5, 5); }
      ctx.fillStyle = "#52525b"; ctx.fillRect(fx - 1, fy - 1, 3, 3); ctx.fillRect(fx - 1, fy + 13, 2, 16);
    },
  };
}

export function createStage(id: StageId, schoolName: string, logoImg?: HTMLImageElement | null): Stage {
  const logo = logoMaker(logoImg);
  if (id === "kingdom") return kingdom(logo);
  if (id === "ginasio") return ginasio(schoolName, logo);
  if (id === "templo") return templo(schoolName, logo);
  return ringue(schoolName, logo);
}
