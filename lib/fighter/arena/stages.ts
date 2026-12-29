/**
 * Cenários da Arena (480×270, pixel art em canvas). Cada cenário tem uma camada fixa de fundo,
 * animação ambiente (público, sacos, lanternas…) e uma camada fixa da frente (cordas, postes),
 * desenhadas por esta ordem antes dos lutadores. O chão dos lutadores fica sempre em y = 246.
 */

export type StageId = "kingdom" | "ringue" | "ginasio" | "templo" | "loikroh" | "manop"
  // Modo História (abrem na Arena depois de vencido o mestre de cada porta)
  | "aldeia" | "porto" | "tempestade" | "fosso" | "mosteiro" | "bambu" | "trono" | "forja" | "nuvens";

export const STAGES: { id: StageId; name: string; icon: string; desc: string }[] = [
  { id: "kingdom", name: "Kingdom Fight", icon: "⭐", desc: "A nossa sala em Sintra" },
  { id: "ringue", name: "Ringue", icon: "🥊", desc: "Noite de combate com público" },
  { id: "ginasio", name: "Ginásio", icon: "🏋️", desc: "Tatamis e sacos de boxe" },
  { id: "templo", name: "Templo", icon: "🛕", desc: "Ringue ao ar livre ao pôr do sol" },
  { id: "loikroh", name: "Loikroh", icon: "🇹🇭", desc: "Estádio de Muay Thai em Chiang Mai" },
  { id: "manop", name: "Yokkao Manop Gym", icon: "🐯", desc: "Ginásio de Muay Thai em Chiang Mai" },
];

/** Cenários do Modo História «O Caminho do Dragão». */
export const STORY_STAGES: { id: StageId; name: string; icon: string; desc: string }[] = [
  { id: "aldeia", name: "Aldeia das Lanternas", icon: "🏮", desc: "Noite de lanternas de papel" },
  { id: "porto", name: "Porto da Névoa", icon: "⚓", desc: "Cais e barcos-dragão" },
  { id: "tempestade", name: "Pico da Tempestade", icon: "⚡", desc: "Chuva e relâmpagos" },
  { id: "fosso", name: "Fosso das Feras", icon: "🔥", desc: "Arena de pedra e tochas" },
  { id: "mosteiro", name: "Mosteiro da Montanha", icon: "🌸", desc: "Pagode e cerejeiras" },
  { id: "bambu", name: "Floresta de Bambu", icon: "🎋", desc: "Bambus e raios de sol" },
  { id: "trono", name: "Salão do Trono", icon: "👑", desc: "Castelo e estandartes" },
  { id: "forja", name: "A Forja", icon: "⚒️", desc: "Bigornas e faíscas" },
  { id: "nuvens", name: "Templo nas Nuvens", icon: "🐉", desc: "Ao luar, acima das nuvens" },
];
export const stageInfo = (id: StageId) => [...STAGES, ...STORY_STAGES].find((s) => s.id === id);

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
    rect(c, 0, 66, W, 94, "#140f22");
    banner(c, label, 46, "#f97316");
    c.fillStyle = grad(c, 160, 270, [[0, "#5b6b8c"], [1, "#39445f"]]); c.fillRect(0, 160, W, 110);
    for (let x = 0; x < W; x += 48) rect(c, x, 160, 1, 92, "#ffffff0d");
    // Círculo do centro do ringue
    c.strokeStyle = "#ffffff1f"; c.lineWidth = 2; c.beginPath(); c.ellipse(240, 208, 70, 16, 0, 0, Math.PI * 2); c.stroke();
  });
  const front = layer((c) => {
    ropes(c, ["#dc2626", "#f4f4f5", "#2563eb"], "#d4d4d8", ["#dc2626", "#2563eb"]);
    apron(c, label, "#1d2333", "#64748b");
  });
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      const big = logo(30);
      if (big) { ctx.fillStyle = "#0b0d12"; ctx.fillRect(222, 12, 36, 34); ctx.strokeStyle = "#f97316"; ctx.lineWidth = 1; ctx.strokeRect(222.5, 12.5, 35, 33); ctx.drawImage(big, 225, 14); }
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

const steelLine = (c: C2D, pts: number[], col: string, w: number) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.stroke(); };
/** Asna de telhado: duas barras paralelas com ziguezague. */
const roofTruss = (c: C2D, x0: number, y0: number, x1: number, y1: number, h: number, n: number, col: string) => {
  steelLine(c, [x0, y0, x1, y1], col, 2); steelLine(c, [x0, y0 + h, x1, y1 + h], col, 2);
  const zig: number[] = [];
  for (let i = 0; i <= n; i++) zig.push(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n + (i % 2 ? h : 0));
  steelLine(c, zig, col, 1);
};

// ---------------------------------------------------------------- Loikroh (Chiang Mai)

/** Estádio de Muay Thai coberto: telhado de chapa, asnas de ferro, postes com caixas de luz e bares de néon ao fundo. */
function loikroh(): Stage {
  const steel = "#7c8088", dim = "#4b4f58";
  /** Emblema redondo do estádio. */
  const seal = (c: C2D, x: number, y: number, r: number) => {
    c.fillStyle = "#facc15"; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#17130a"; c.beginPath(); c.arc(x, y, r - 1.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#facc15"; c.font = `bold ${Math.max(3, r * 0.44)}px sans-serif`; c.textAlign = "center"; c.fillText("LOIKROH", x, y + r * 0.3, r * 1.75);
    c.beginPath(); c.moveTo(x - r * 0.42, y - r * 0.18); c.lineTo(x, y - r * 0.72); c.lineTo(x + r * 0.42, y - r * 0.18); c.fill();
    rect(c, x - r * 0.4, y + r * 0.45, r * 0.8, 1, "#facc15");
  };
  /** Poste branco redondo com caixa de luz em cima (frente e lado). */
  const post = (c: C2D, x: number, top: number, bottom: number, k: number, face: string, side: string, turn: 1 | -1) => {
    const w = 7 * k, bw = 34 * k, bh = 25 * k, sw = 11 * k, by = top - bh - 5 * k;
    rect(c, x - w / 2, top, w, bottom - top, "#d9dce2"); rect(c, x - w / 2, top, w * 0.28, bottom - top, "#ffffff"); rect(c, x + w * 0.24, top, w * 0.26, bottom - top, "#9aa0ac");
    rect(c, x - w * 0.8, top + 2 * k, w * 1.6, 3 * k, "#f4f5f7"); c.fillStyle = "#f4f5f7"; c.beginPath(); c.arc(x, top - k, w * 0.7, 0, Math.PI * 2); c.fill();
    const fx = turn === 1 ? x - bw / 2 - sw / 2 : x - bw / 2 + sw / 2;
    rect(c, fx, by, bw, bh, face); rect(c, turn === 1 ? fx + bw : fx - sw, by, sw, bh, side); rect(c, fx, by + bh - 2 * k, bw, 2 * k, "#ffffff66");
    seal(c, fx + bw / 2, by + bh / 2, bh * 0.43);
  };
  const LAMPS = [[96, 8, 5], [214, 34, 6], [304, 10, 5], [166, 52, 3.5], [262, 55, 3.5]] as const;
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 112, [[0, "#2b2e38"], [0.6, "#1d2029"], [1, "#12141b"]]); c.fillRect(0, 0, W, 112);
    // Chapa ondulada, a abrir a partir do fundo
    for (let i = -40; i <= 40; i++) steelLine(c, [240 + i * 9, 70, 240 + i * 26, 0], i % 2 ? "#ffffff0b" : "#0000002e", 1.5);
    for (const y of [14, 34, 52, 66]) rect(c, 0, y, W, 1, "#00000050");
    roofTruss(c, 60, 58, 420, 58, 10, 26, dim); roofTruss(c, -10, -6, 92, 60, 9, 9, steel); roofTruss(c, 490, -6, 388, 60, 9, 9, steel);
    for (const x of [84, 388]) { rect(c, x, 0, 2, 150, steel); rect(c, x + 8, 0, 2, 150, dim); for (let y = 2; y < 146; y += 10) steelLine(c, [x + 1, y, x + 9, y + 10], dim, 1); }
    // Parede do fundo, letreiros e bares com néon
    rect(c, 0, 78, W, 26, "#3a3d47"); rect(c, 0, 78, W, 1, "#5b5f6b");
    for (const [x, w, col, ink, label] of [[150, 58, "#d8d4cc", "#b91c1c", "MUAY THAI"], [214, 52, "#e7e3da", "#27272a", "CHIANG MAI"], [272, 46, "#1f2937", "#cbd5e1", "THAILAND"], [6, 66, "#2a2d36", "#a1a1aa", "FIGHT NIGHT"], [410, 62, "#2a2d36", "#a1a1aa", "TONIGHT"]] as const) {
      rect(c, x, 82, w, 18, col); c.fillStyle = ink; c.font = "bold 7px sans-serif"; c.textAlign = "center"; c.fillText(label, x + w / 2, 94, w - 6);
    }
    rect(c, 0, 104, W, 10, "#191a21"); for (let x = 0; x < W; x += 6) rect(c, x, 104, 1, 10, "#0006");
    rect(c, 0, 114, W, 48, "#0d0b14");
    for (let i = 0; i < 46; i++) rect(c, rnd(i * 5 + 3) * W, 122 + rnd(i * 9 + 1) * 20, 3 + rnd(i) * 9, 3 + rnd(i * 2) * 8, ["#3b1d4a", "#1e2a5a", "#4a1830", "#14323a"][i % 4]);
    // Lona escura do ringue, com o emblema amarelo ao centro
    c.fillStyle = grad(c, 160, 254, [[0, "#3b3f49"], [1, "#565b66"]]); c.fillRect(0, 160, W, 94);
    for (const [rx, ry, col] of [[92, 21, "#d6a90f"], [86, 18.5, "#33363f"], [78, 16, "#d6a90f"], [75, 14.8, "#33363f"]] as const) { c.fillStyle = col; c.beginPath(); c.ellipse(240, 206, rx, ry, 0, 0, Math.PI * 2); c.fill(); }
    c.save(); c.translate(240, 211); c.scale(1, 0.55); c.fillStyle = "#d6a90f"; c.textAlign = "center"; c.font = "bold 26px sans-serif"; c.fillText("LOIKROH", 0, 2, 128); c.restore();
    steelLine(c, [96, 254, 132, 162], "#8f1d2c", 2); steelLine(c, [384, 254, 348, 162], "#8f1d2c", 2);
  });
  const front = layer((c) => {
    // Postes do fundo e conta-assaltos
    post(c, 126, 124, 166, 0.62, "#eab308", "#a37c06", 1); post(c, 354, 124, 166, 0.62, "#dc2626", "#8f1414", -1);
    rect(c, 119, 56, 14, 46, "#7f1d1d"); rect(c, 131, 56, 3, 46, "#4c0f0f");
    // Cordas: azul à esquerda, brancas a meio, vermelho e branco à direita
    [126, 139, 152].forEach((y, i) => {
      rect(c, 40, y, 150, 3, "#2563eb"); rect(c, 190, y, 118, 3, "#e5e7eb"); rect(c, 308, y, 132, 3, i === 1 ? "#e5e7eb" : "#dc2626"); rect(c, 40, y + 3, 400, 1, "#0005");
      steelLine(c, [40, y + 1.5, 14, y + 8 + i * 3], "#2563eb", 3); steelLine(c, [440, y + 1.5, 466, y + 8 + i * 3], i === 1 ? "#e5e7eb" : "#dc2626", 3);
    });
    for (const [x, col] of [[176, "#1e3a8a"], [300, "#9ca3af"]] as const) rect(c, x, 123, 4, 36, col);
    rect(c, 34, 120, 13, 42, "#1d4ed8"); rect(c, 34, 120, 4, 42, "#3b82f6"); rect(c, 433, 120, 13, 42, "#d1d5db"); rect(c, 433, 120, 4, 42, "#f9fafb");
    for (const y of [124, 137, 150]) { rect(c, 32, y, 17, 6, "#1e3a8a"); rect(c, 431, y, 17, 6, "#f3f4f6"); }
    // Postes da frente
    post(c, 22, 92, 252, 1.15, "#1d4ed8", "#1e3a8a", 1); post(c, 458, 92, 252, 1.15, "#eab308", "#a37c06", -1);
    // Saia do ringue
    rect(c, 0, 252, W, 18, "#161a3a"); rect(c, 0, 252, W, 2, "#0007");
    c.fillStyle = "#eab308"; c.font = "bold 12px sans-serif"; c.textAlign = "center"; c.fillText("LOIKROH BOXING STADIUM · CHIANG MAI", 240, 266, 440);
  });
  const beams = layer((c) => {
    c.globalCompositeOperation = "lighter";
    for (const [x, y, r] of LAMPS) {
      const g = c.createRadialGradient(x, y, 1, x, y, r * 9); g.addColorStop(0, "#ffffff70"); g.addColorStop(0.3, "#cfe0ff26"); g.addColorStop(1, "#cfe0ff00"); c.fillStyle = g; c.fillRect(x - r * 9, y - r * 9, r * 18, r * 18);
      const b = c.createLinearGradient(x, y, x + 150, y + 42); b.addColorStop(0, "#bcd4ff30"); b.addColorStop(1, "#bcd4ff00"); c.fillStyle = b; c.beginPath(); c.moveTo(x, y - 1); c.lineTo(x + 150, y + 34); c.lineTo(x + 150, y + 50); c.lineTo(x, y + 2); c.fill();
      c.fillStyle = "#ffffff"; c.beginPath(); c.ellipse(x, y, r * 1.5, r * 0.8, 0, 0, Math.PI * 2); c.fill();
    }
  });
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      // Néons dos bares (um deles falha de vez em quando)
      const NEON = [[0, 118, 70, "#22c55e"], [78, 120, 62, "#ef4444"], [196, 118, 150, "#d946ef"], [352, 120, 44, "#ef4444"], [400, 118, 80, "#6366f1"]] as const;
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      NEON.forEach(([x, y, w, col], i) => {
        const on = i === 1 && rnd(Math.floor(t / 5)) > 0.9 ? 0.25 : 0.8 + Math.sin(t * 0.05 + i) * 0.12;
        ctx.globalAlpha = on; ctx.fillStyle = col; ctx.fillRect(x, y, w, 2); ctx.globalAlpha = on * 0.16; ctx.fillRect(x, y - 5, w, 26);
      });
      ctx.restore();
      // Público à volta do ringue
      const TOPS = ["#1f2a44", "#2b2233", "#3a2430", "#20343a", "#38383f"];
      for (let row = 0; row < 2; row++) for (let i = 0; i < 44; i++) {
        const x = i * 11 + row * 5, y = 138 + row * 9 + (Math.sin(t * 0.11 + i * 1.9 + row * 2) > 0.7 ? -1 : 0);
        ctx.fillStyle = TOPS[Math.floor(rnd(i * 3 + row) * 5)]; ctx.fillRect(x, y + 5, 9, 9);
        ctx.fillStyle = ["#6b4a3a", "#8a6248", "#4a332a"][Math.floor(rnd(i * 11 + row) * 3)]; ctx.fillRect(x + 2, y, 5, 5); ctx.fillStyle = "#15121a"; ctx.fillRect(x + 2, y - 1, 5, 2);
        if (rnd(i * 7 + row) > 0.9 && Math.sin(t * 0.09 + i) > 0.6) { ctx.fillStyle = "#e0f2fe"; ctx.fillRect(x + 3, y - 4, 3, 2); }
      }
      ctx.drawImage(front, 0, 0);
      // Conta-assaltos: acende um número de cada vez
      const lit = Math.floor(t / 180) % 5;
      ctx.font = "bold 8px sans-serif"; ctx.textAlign = "center";
      for (let i = 0; i < 5; i++) { ctx.fillStyle = i === lit ? "#ef4444" : "#991b1b"; ctx.fillRect(120, 57 + i * 9, 11, 8); ctx.fillStyle = i === lit ? "#ffffff" : "#fca5a5"; ctx.fillText(String(i + 1), 125.5, 64 + i * 9); }
      ctx.drawImage(beams, 0, 0);
    },
  };
}

// ---------------------------------------------------------------- Yokkao Manop Gym (Chiang Mai)

/** Ginásio aberto: telhado de chapa clara com asnas amarelas, bandeirinhas, mural amarelo e preto e sacos à volta do ringue. */
function manop(): Stage {
  const yellow = "#eab308", dark = "#a87f08", ink = "#14130f";
  /** Ondas do mural e da saia do ringue (riscos grossos e curvos, sempre iguais). */
  const swirls = (c: C2D, x: number, y: number, w: number, h: number, base: string, cols: string[], n: number, seed: number) => {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); rect(c, x, y, w, h, base); c.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const cx = x + (w * (i + 0.5)) / n + (rnd(seed + i) - 0.5) * 14, cy = y + h * (0.2 + rnd(seed + i * 3) * 0.6), k = h * (0.35 + rnd(seed + i * 5) * 0.4), side = i % 2 ? 1 : -1;
      c.strokeStyle = cols[i % cols.length]; c.lineWidth = h * (0.14 + rnd(seed + i * 7) * 0.12);
      c.beginPath(); c.moveTo(cx - k * 1.6, cy + side * k); c.bezierCurveTo(cx - k * 0.4, cy + side * k * 1.3, cx - k * 0.6, cy - side * k, cx + k * 0.4, cy - side * k * 0.7); c.bezierCurveTo(cx + k * 1.3, cy - side * k * 0.3, cx + k * 0.8, cy + side * k * 0.7, cx + k * 0.1, cy + side * k * 0.2); c.stroke();
    }
    c.restore();
  };
  /** Nome com contorno preto, como nos letreiros do ginásio. */
  const sign = (c: C2D, text: string, x: number, y: number, size: number, max: number) => {
    c.font = `bold ${size}px sans-serif`; c.textAlign = "center"; c.lineJoin = "round"; c.lineWidth = size * 0.34; c.strokeStyle = ink; c.strokeText(text, x, y, max); c.fillStyle = "#f8fafc"; c.fillText(text, x, y, max);
  };
  const back = layer((c) => {
    // Telhado de chapa, claro da luz do dia
    c.fillStyle = grad(c, 0, 72, [[0, "#6f747b"], [1, "#a9adb2"]]); c.fillRect(0, 0, W, 72);
    for (let i = -44; i <= 44; i++) steelLine(c, [240 + i * 8, 66, 240 + i * 25, 0], i % 2 ? "#ffffff20" : "#0000001f", 1.5);
    for (const y of [16, 36, 52]) rect(c, 0, y, W, 1, "#00000030");
    rect(c, 0, 62, W, 4, "#eef2f5");
    for (const [x, k] of [[-20, 1], [500, -1]] as const) { roofTruss(c, x, 34, 240, 6, 9, 13, dark); steelLine(c, [x, 60, x + k * 110, 34], dark, 2); }
    for (const [x, k] of [[60, 1], [420, -1]] as const) roofTruss(c, x, 58, x + k * 180, 44, 6, 12, "#c99a0a");
    // Mural amarelo e preto e o portão aberto para a rua
    swirls(c, 0, 66, W, 98, yellow, [ink, "#facc15", ink, "#f8fafc"], 11, 4);
    rect(c, 128, 74, 196, 32, ink); sign(c, "YOKKAO MANOP GYM", 226, 97, 19, 182);
    rect(c, 352, 84, 54, 80, "#e8eef0"); c.fillStyle = "#e8eef0"; c.beginPath(); c.arc(379, 86, 27, Math.PI, 0); c.fill();
    rect(c, 352, 118, 54, 46, "#cfe3d2"); for (let i = 0; i < 12; i++) rect(c, 353 + rnd(i) * 46, 104 + rnd(i * 4) * 28, 7, 6, i % 2 ? "#7fae7c" : "#5d9460");
    for (let x = 354; x < 406; x += 7) rect(c, x, 112, 1, 52, "#ffffffb0");
    // Espelho e prateleira de luvas
    rect(c, 22, 88, 72, 40, "#3f3f46"); rect(c, 24, 90, 68, 36, "#9fb2ba"); c.fillStyle = "#ffffff30"; c.beginPath(); c.moveTo(34, 126); c.lineTo(58, 90); c.lineTo(70, 90); c.lineTo(46, 126); c.fill();
    rect(c, 130, 134, 190, 3, "#27272a");
    for (let i = 0; i < 17; i++) { const col = ["#dc2626", "#f8fafc", "#18181b", "#facc15", "#7c3aed", "#14b8a6", "#65a30d", "#2563eb"][i % 8]; rect(c, 133 + i * 11, 126, 8, 8, col); rect(c, 134 + i * 11, 124, 5, 3, col); }
    // Postes amarelos
    for (const x of [106, 336, 438]) { rect(c, x, 40, 7, 124, yellow); rect(c, x + 5, 40, 2, 124, dark); }
    // Chão preto com o nome
    c.fillStyle = grad(c, 160, 254, [[0, "#2f3135"], [1, "#46484d"]]); c.fillRect(0, 160, W, 94);
    for (let x = -60; x <= 540; x += 60) steelLine(c, [240 + (x - 240) * 0.8, 160, x, 254], "#ffffff0c", 1);
    c.save(); c.translate(240, 208); c.scale(1, 0.55); c.textAlign = "center"; c.font = "bold 40px sans-serif"; c.fillStyle = "#c9ccd1"; c.fillText("YOKKAO", 0, 6, 190); c.font = "bold 20px sans-serif"; c.fillStyle = yellow; c.fillText("CHIANG MAI", 0, 32, 150); c.restore();
    c.fillStyle = "#c9ccd1"; for (const x of [122, 358]) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 5 : 12; c.lineTo(x + Math.cos(a) * q, 206 + Math.sin(a) * q * 0.55); } c.fill(); }
  });
  const front = layer((c) => {
    // Cordas pretas à esquerda e brancas à direita, com as amarelas do fundo por trás
    for (const y of [134, 146]) rect(c, 60, y, 360, 2, "#c99a0a");
    [122, 137, 152].forEach((y) => {
      rect(c, 14, y, 226, 4, "#18181b"); rect(c, 240, y, 226, 4, "#f4f4f5"); rect(c, 14, y + 4, 452, 1, "#0005");
      for (let x = 24; x < 460; x += 22) rect(c, x, y + 1, 9, 2, x < 236 ? "#d4d4d8" : "#52525b");
    });
    rect(c, 236, 119, 8, 40, "#18181b"); rect(c, 238, 124, 4, 30, "#f4f4f5");
    for (const [x, col, edge] of [[8, "#27272a", "#52525b"], [456, "#f4f4f5", "#a1a1aa"]] as const) { rect(c, x, 108, 16, 62, col); rect(c, x + 12, 108, 4, 62, edge); rect(c, x + 3, 114, 8, 3, yellow); }
    swirls(c, 0, 252, W, 18, "#f4f4f5", [ink, "#c6dc1c", ink], 26, 9); rect(c, 0, 252, W, 2, "#0008");
    rect(c, 146, 254, 188, 15, ink); c.font = "bold 12px sans-serif"; c.textAlign = "center"; c.fillStyle = "#f8fafc"; c.fillText("YOKKAO MANOP GYM", 240, 266, 176); rect(c, 0, 267, W, 3, ink);
  });
  const FLAGS = [["#dc2626", "#ffffff", "#1d4ed8"], ["#15803d", "#ffffff", "#dc2626"], ["#1d4ed8", "#facc15", "#1d4ed8"], ["#ffffff", "#dc2626", "#ffffff"], ["#15803d", "#facc15", "#15803d"], ["#ffffff", "#1d4ed8", "#dc2626"]];
  const heavyBag = (ctx: C2D, x: number, top: number, w: number, h: number, a: number, col: string, shade: string) => {
    ctx.save(); ctx.translate(x, top); ctx.rotate(a);
    rect(ctx, -w * 0.3, 0, 1, 16, "#18181b"); rect(ctx, w * 0.3, 0, 1, 16, "#18181b"); rect(ctx, -w / 2, 16, w, h, col); rect(ctx, w / 2 - w * 0.28, 16, w * 0.28, h, shade);
    rect(ctx, -w / 2, 22, w, 8, "#18181b"); rect(ctx, -w / 2, h, w, 8, "#18181b"); ctx.restore();
  };
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      // Bandeirinhas ao vento
      for (let i = 0; i < 27; i++) {
        const x = i * 18 + 3, y = 66 + Math.sin((i / 26) * Math.PI * 3) ** 2 * 4, f = FLAGS[(i * 5) % 6], sway = Math.sin(t * 0.05 + i * 0.8);
        rect(ctx, i * 18, y - 1, 18, 1, "#3f3f46");
        f.forEach((col, k) => rect(ctx, x + k * 4, y + (k === 2 && sway > 0.3 ? 1 : 0), 4, 8, col));
      }
      // Lâmpadas compridas
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (const [x, y] of [[92, 34], [352, 34], [214, 24]] as const) { rect(ctx, x, y, 42, 2, "#ffffff"); glow(ctx, x + 21, y + 1, 34, "rgba(255,255,255,.13)"); }
      // Luz do dia a entrar pelo portão
      ctx.fillStyle = "#fff7d614"; ctx.beginPath(); ctx.moveTo(352, 90); ctx.lineTo(406, 90); ctx.lineTo(330, 252); ctx.lineTo(200, 252); ctx.fill(); ctx.restore();
      heavyBag(ctx, 58, 58, 22, 74, Math.sin(t * 0.02) * 0.03, "#dc2626", "#991b1b"); heavyBag(ctx, 88, 58, 18, 62, Math.sin(t * 0.02 + 1.4) * 0.03, "#eab308", "#a16207"); heavyBag(ctx, 424, 58, 22, 74, Math.sin(t * 0.02 + 2.6) * 0.03, "#27272a", "#111113");
      ctx.drawImage(front, 0, 0);
    },
  };
}

export function createStage(id: StageId, schoolName: string, logoImg?: HTMLImageElement | null): Stage {
  const logo = logoMaker(logoImg);
  if (id === "kingdom") return kingdom(logo);
  if (id === "ginasio") return ginasio(schoolName, logo);
  if (id === "templo") return templo(schoolName, logo);
  if (id === "loikroh") return loikroh();
  if (id === "manop") return manop();
  if (id === "aldeia") return aldeia();
  if (id === "porto") return porto();
  if (id === "tempestade") return tempestade();
  if (id === "fosso") return fosso();
  if (id === "mosteiro") return mosteiro();
  if (id === "bambu") return bambu();
  if (id === "trono") return trono();
  if (id === "forja") return forja();
  if (id === "nuvens") return nuvens();
  return ringue(schoolName, logo);
}

// ====================================================================== Modo História
// Nove cenários do reino «O Caminho do Dragão» (medieval com influência asiática). O chão dos
// lutadores fica em y = 246, como nos outros.

/** Telhado curvo asiático (silhueta), centrado em cx. */
function curvedRoof(c: C2D, cx: number, y: number, w: number, h: number, col: string) {
  c.fillStyle = col; c.beginPath();
  c.moveTo(cx - w / 2 - 6, y + h); c.quadraticCurveTo(cx - w / 4, y + h - 2, cx - w / 6, y + 3); c.lineTo(cx + w / 6, y + 3);
  c.quadraticCurveTo(cx + w / 4, y + h - 2, cx + w / 2 + 6, y + h); c.lineTo(cx + w / 2 + 8, y + h - 4); c.lineTo(cx + w / 2 + 2, y + h + 2); c.lineTo(cx - w / 2 - 2, y + h + 2); c.lineTo(cx - w / 2 - 8, y + h - 4); c.closePath(); c.fill();
}
/** Pagode de vários andares. */
function pagoda(c: C2D, cx: number, base: number, w: number, floors: number, col: string, win?: string) {
  let y = base, ww = w;
  for (let i = 0; i < floors; i++) {
    const fh = 18 - i * 2;
    rect(c, cx - ww / 2 + 6, y - fh, ww - 12, fh, col);
    if (win) for (let k = 0; k < 3; k++) rect(c, cx - ww / 2 + 12 + k * ((ww - 24) / 2) - 2, y - fh + 5, 4, 6, win);
    curvedRoof(c, cx, y - fh - 10, ww, 10, col);
    y -= fh + 10; ww *= 0.74;
  }
  rect(c, cx - 1, y - 14, 2, 14, col);
}
/** Chão: faixa com tábuas ou lajes até ao fundo do ecrã. */
function floor(c: C2D, top: string, bottom: string, line: string, planks: boolean) {
  c.fillStyle = grad(c, 160, H, [[0, top], [1, bottom]]); c.fillRect(0, 160, W, H - 160);
  if (planks) for (let y = 168; y < H; y += 10) rect(c, 0, y, W, 1, line);
  else for (let y = 172, r = 0; y < H; y += 16, r++) { rect(c, 0, y, W, 1, line); for (let x = (r % 2) * 30; x < W; x += 60) rect(c, x, y - 15, 1, 15, line); }
}
function stars(c: C2D, n: number, maxY: number, col = "#ffffffaa") { for (let i = 0; i < n; i++) rect(c, rnd(i * 3 + 1) * W, rnd(i * 7 + 2) * maxY, 1, 1, col); }
const glow = (ctx: C2D, x: number, y: number, r: number, col: string) => {
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
};
function paperLantern(ctx: C2D, x: number, y: number, t: number, ph: number, col = "#dc2626") {
  const sway = Math.sin(t * 0.04 + ph) * 0.08;
  ctx.save(); ctx.translate(x, y); ctx.rotate(sway);
  glow(ctx, 0, 12, 14 + Math.sin(t * 0.1 + ph), "#ff9d3a1c");
  ctx.fillStyle = "#1a0b24"; ctx.fillRect(-1, 0, 2, 5);
  ctx.fillStyle = col; ctx.fillRect(-6, 5, 12, 14); ctx.fillStyle = "#facc15"; ctx.fillRect(-6, 5, 12, 2); ctx.fillRect(-6, 17, 12, 2);
  ctx.fillStyle = "#fde68a"; ctx.fillRect(-2, 9, 4, 6);
  ctx.restore();
}

/** Prólogo · Aldeia das Lanternas: noite, casas de madeira e lanternas de papel. */
function aldeia(): Stage {
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 165, [[0, "#0a0f2c"], [1, "#24305e"]]); c.fillRect(0, 0, W, 165);
    stars(c, 60, 90);
    c.fillStyle = "#f8fafc"; c.beginPath(); c.arc(392, 46, 16, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#24305e"; c.beginPath(); c.arc(398, 42, 14, 0, Math.PI * 2); c.fill();
    const hill = (pts: [number, number][], col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, 165); pts.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(W, 165); c.closePath(); c.fill(); };
    hill([[0, 120], [80, 98], [170, 118], [260, 94], [360, 116], [480, 100]], "#1b2347");
    // Casas
    const house = (x: number, w: number, h: number) => {
      rect(c, x, 165 - h, w, h, "#2a1a10");
      curvedRoof(c, x + w / 2, 165 - h - 14, w, 14, "#120a06");
      for (let k = 0; k < Math.floor(w / 26); k++) rect(c, x + 8 + k * 26, 165 - h + 10, 10, 9, "#fbbf2499");
    };
    house(10, 90, 42); house(118, 70, 34); house(300, 78, 38); house(392, 84, 46);
    pagoda(c, 236, 165, 56, 3, "#120a06", "#fbbf2466");
    floor(c, "#5b3b22", "#2f1d10", "#3f2716", false);
    rect(c, 0, 160, W, 3, "#fbbf2433");
  });
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      ctx.strokeStyle = "#0a0a0a"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 26); ctx.quadraticCurveTo(240, 58, 480, 26); ctx.stroke();
      [[40, 30], [110, 40], [180, 46], [300, 46], [370, 40], [440, 30]].forEach(([x, y], i) => paperLantern(ctx, x, y, t, i, i % 2 ? "#dc2626" : "#ea580c"));
      // Pirilampos
      for (let i = 0; i < 10; i++) {
        const x = (rnd(i) * W + Math.sin(t * 0.01 + i) * 20 + W) % W, y = 130 + rnd(i + 9) * 40 + Math.sin(t * 0.03 + i * 2) * 6;
        if (Math.sin(t * 0.05 + i * 1.7) > 0.2) { ctx.fillStyle = "#fde047"; ctx.fillRect(Math.round(x), Math.round(y), 2, 2); }
      }
    },
  };
}

/** 1.ª Porta · Porto da Névoa: cais, mar, barcos-dragão e um castelo ao longe. */
function porto(): Stage {
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 120, [[0, "#475569"], [1, "#94a3b8"]]); c.fillRect(0, 0, W, 120);
    // Castelo ao longe
    const sil = "#64748b";
    rect(c, 352, 76, 70, 44, sil); for (let x = 352; x < 422; x += 10) rect(c, x, 72, 6, 4, sil);
    rect(c, 370, 50, 24, 26, sil); curvedRoof(c, 382, 38, 34, 12, sil); rect(c, 340, 64, 14, 56, sil); rect(c, 420, 64, 14, 56, sil);
    // Mar
    c.fillStyle = grad(c, 120, 165, [[0, "#334155"], [1, "#1e293b"]]); c.fillRect(0, 120, W, 45);
    floor(c, "#7c5a3a", "#3f2a18", "#4a331f", true);
    for (let x = 30; x < W; x += 90) rect(c, x, 160, 6, 30, "#3f2a18");
  });
  const boat = (ctx: C2D, x: number, y: number, s: number, col: string) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(x - 30 * s, y); ctx.lineTo(x + 30 * s, y); ctx.lineTo(x + 22 * s, y + 8 * s); ctx.lineTo(x - 22 * s, y + 8 * s); ctx.closePath(); ctx.fill();
    ctx.fillRect(x + 26 * s, y - 10 * s, 4 * s, 10 * s); ctx.fillRect(x + 26 * s, y - 12 * s, 9 * s, 4 * s); // cabeça de dragão
    ctx.fillRect(x - 1, y - 34 * s, 2, 34 * s);
    ctx.fillStyle = "#b91c1c"; ctx.fillRect(x + 1, y - 32 * s, 16 * s, 22 * s);
  };
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      boat(ctx, 90, 134 + Math.sin(t * 0.03) * 1.5, 1, "#1c1917");
      boat(ctx, 250, 128 + Math.sin(t * 0.03 + 2) * 1.2, 0.7, "#292524");
      // Ondas
      for (let i = 0; i < 18; i++) { const x = ((i * 34 + t * 0.4) % (W + 40)) - 20; ctx.fillStyle = "#94a3b866"; ctx.fillRect(Math.round(x), 128 + (i % 3) * 11, 10, 1); }
      // Névoa a passar
      ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = "#e2e8f0";
      for (let i = 0; i < 3; i++) { const x = ((t * (0.15 + i * 0.05) + i * 200) % (W + 300)) - 300; ctx.fillRect(Math.round(x), 96 + i * 18, 260, 10); }
      ctx.restore();
    },
  };
}

/** 2.ª Porta · Pico da Tempestade: rochas, chuva e relâmpagos. */
function tempestade(): Stage {
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 165, [[0, "#0b0a1f"], [1, "#2a2350"]]); c.fillRect(0, 0, W, 165);
    const peak = (pts: [number, number][], col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, 165); pts.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(W, 165); c.closePath(); c.fill(); };
    peak([[0, 90], [50, 60], [110, 100], [170, 50], [240, 110], [320, 56], [390, 96], [440, 64], [480, 88]], "#1e1b3a");
    peak([[0, 130], [70, 104], [150, 132], [230, 108], [320, 134], [410, 110], [480, 128]], "#15122b");
    // Santuário pequeno no pico
    rect(c, 300, 70, 30, 16, "#0b0a1f"); curvedRoof(c, 315, 58, 32, 12, "#0b0a1f");
    floor(c, "#3f3f46", "#18181b", "#27272a", false);
    rect(c, 0, 160, W, 2, "#a5b4fc33");
  });
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      // Chuva
      ctx.fillStyle = "#c7d2fe55";
      for (let i = 0; i < 70; i++) { const x = (rnd(i) * (W + 60) + t * 3) % (W + 60) - 30, y = (rnd(i + 70) * H + t * 7) % H; ctx.fillRect(Math.round(x), Math.round(y), 1, 6); }
      // Relâmpago de 4 em 4 segundos
      const cyc = t % 240;
      if (cyc < 10) {
        ctx.fillStyle = `rgba(255,255,255,${cyc < 3 ? 0.45 : 0.15})`; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = "#fef9c3"; ctx.lineWidth = 2; ctx.beginPath();
        const bx = 120 + rnd(Math.floor(t / 240)) * 240; ctx.moveTo(bx, 0);
        let y = 0, x = bx; while (y < 110) { y += 14; x += (rnd(y + bx) - 0.5) * 24; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    },
  };
}

/** 3.ª Porta · Fosso das Feras: arena de pedra, grades e tochas. */
function fosso(): Stage {
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 165, [[0, "#1c120b"], [1, "#3b2516"]]); c.fillRect(0, 0, W, 165);
    // Muralha de blocos
    for (let y = 20, r = 0; y < 165; y += 14, r++) for (let x = (r % 2) * -16; x < W; x += 32) { rect(c, x + 1, y + 1, 30, 12, r % 3 ? "#57391f" : "#4a301a"); }
    // Portão com grades
    rect(c, 196, 60, 88, 105, "#0c0805");
    for (let x = 204; x < 284; x += 10) rect(c, x, 60, 3, 105, "#52525b");
    rect(c, 196, 84, 88, 3, "#52525b"); rect(c, 196, 120, 88, 3, "#52525b");
    c.fillStyle = "#3b2516"; c.beginPath(); c.arc(240, 60, 44, Math.PI, 0); c.fill();
    c.fillStyle = "#0c0805"; c.beginPath(); c.arc(240, 60, 36, Math.PI, 0); c.fill();
    // Bancada com público em silhueta
    rect(c, 0, 4, W, 16, "#120c07");
    for (let x = 4; x < W; x += 9) { rect(c, x, 8 + (x % 3), 6, 12, "#1f150c"); rect(c, x + 1, 4 + (x % 3), 4, 4, "#1f150c"); }
    floor(c, "#c2a06a", "#7a5f37", "#a6895a", true);
  });
  const torch = (ctx: C2D, x: number, y: number, t: number, ph: number) => {
    ctx.fillStyle = "#3f2716"; ctx.fillRect(x - 2, y, 4, 18);
    const f = Math.sin(t * 0.3 + ph) * 2;
    glow(ctx, x, y - 4, 22 + f, "#f9731622");
    ctx.fillStyle = "#f97316"; ctx.fillRect(x - 4, y - 10 - f, 8, 10 + f);
    ctx.fillStyle = "#fde047"; ctx.fillRect(x - 2, y - 7 - f, 4, 6 + f);
  };
  return { draw(ctx, t) { ctx.drawImage(back, 0, 0); torch(ctx, 60, 70, t, 0); torch(ctx, 150, 70, t, 1); torch(ctx, 330, 70, t, 2); torch(ctx, 420, 70, t, 3); } };
}

/** 4.ª Porta · Mosteiro da Montanha: pagode entre nuvens e cerejeiras. */
function mosteiro(): Stage {
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 165, [[0, "#fbcfe8"], [0.5, "#f9a8d4"], [1, "#c4b5fd"]]); c.fillRect(0, 0, W, 165);
    c.fillStyle = "#fff7ed"; c.beginPath(); c.arc(110, 70, 26, 0, Math.PI * 2); c.fill();
    const hill = (pts: [number, number][], col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, 165); pts.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(W, 165); c.closePath(); c.fill(); };
    hill([[0, 110], [90, 70], [180, 112], [280, 64], [380, 108], [480, 80]], "#a78bfa99");
    pagoda(c, 300, 165, 92, 4, "#4c1d95", "#fde68a");
    // Cerejeiras
    const tree = (x: number, s: number) => {
      rect(c, x - 2, 165 - 50 * s, 5, 50 * s, "#3b1f2b");
      for (let i = 0; i < 14; i++) { c.fillStyle = i % 3 ? "#f472b6" : "#fbcfe8"; c.beginPath(); c.arc(x + (rnd(i + x) - 0.5) * 60 * s, 165 - 52 * s + (rnd(i + x * 2) - 0.5) * 30 * s, 10 * s, 0, Math.PI * 2); c.fill(); }
    };
    tree(60, 1.1); tree(430, 1); tree(170, 0.7);
    floor(c, "#a16207", "#5c3a12", "#854d0e", true);
  });
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      // Nuvens a passar
      ctx.fillStyle = "#ffffffaa";
      for (let i = 0; i < 3; i++) { const x = ((t * (0.12 + i * 0.04) + i * 180) % (W + 120)) - 120; ctx.fillRect(Math.round(x), 30 + i * 20, 70, 8); ctx.fillRect(Math.round(x) + 14, 24 + i * 20, 40, 6); }
      // Pétalas a cair
      for (let i = 0; i < 26; i++) {
        const x = (rnd(i) * W + t * 0.5 + Math.sin(t * 0.02 + i) * 14) % W, y = (rnd(i + 30) * H + t * 0.6) % H;
        ctx.fillStyle = i % 2 ? "#f9a8d4" : "#fbcfe8"; ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
      }
    },
  };
}

/** 5.ª Porta · Floresta de Bambu: bambus altos, raios de sol e folhas a cair. */
function bambu(): Stage {
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 165, [[0, "#d9f99d"], [0.4, "#4d7c0f"], [1, "#1a2e05"]]); c.fillRect(0, 0, W, 165);
    const stalk = (x: number, w: number, col: string, node: string) => {
      rect(c, x, 0, w, 168, col);
      for (let y = 10 + (x % 17); y < 168; y += 26) rect(c, x - 1, y, w + 2, 2, node);
      rect(c, x + 1, 0, 1, 168, "#ffffff22");
    };
    for (let i = 0; i < 16; i++) stalk(Math.round(rnd(i + 100) * W), 4, "#3f6212", "#365314");
    for (let i = 0; i < 9; i++) stalk(Math.round(rnd(i + 200) * W), 7, "#4d7c0f", "#3f6212");
    for (const x of [24, 96, 388, 450]) stalk(x, 10, "#65a30d", "#4d7c0f");
    // Raios de sol
    c.save(); c.globalAlpha = 0.12; c.fillStyle = "#fef9c3";
    for (const x of [150, 250, 330]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 24, 0); c.lineTo(x + 90, 165); c.lineTo(x + 50, 165); c.closePath(); c.fill(); }
    c.restore();
    floor(c, "#4d5b1f", "#1f2a0c", "#3a4518", true);
  });
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      for (let i = 0; i < 16; i++) {
        const x = (rnd(i) * W + Math.sin(t * 0.02 + i) * 20 + W) % W, y = (rnd(i + 40) * H + t * 0.45) % H;
        ctx.fillStyle = i % 2 ? "#a3e635" : "#65a30d"; ctx.fillRect(Math.round(x), Math.round(y), 3, 1); ctx.fillRect(Math.round(x) + 1, Math.round(y) + 1, 2, 1);
      }
    },
  };
}

/** 6.ª Porta · Salão do Trono: castelo, estandartes, trono e velas. */
function trono(): Stage {
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 165, [[0, "#2a0606"], [1, "#5c0f0f"]]); c.fillRect(0, 0, W, 165);
    for (const x of [40, 140, 330, 430]) { rect(c, x - 12, 0, 24, 165, "#3b0a0a"); rect(c, x - 14, 0, 28, 8, "#facc15"); rect(c, x - 14, 157, 28, 8, "#a16207"); }
    // Trono
    rect(c, 214, 70, 52, 70, "#7c2d12"); rect(c, 208, 64, 64, 10, "#facc15"); rect(c, 222, 50, 36, 16, "#facc15");
    rect(c, 226, 92, 28, 30, "#b91c1c"); rect(c, 206, 118, 68, 22, "#a16207"); rect(c, 236, 44, 8, 8, "#fef08a");
    // Escadas
    for (let i = 0; i < 3; i++) rect(c, 180 - i * 16, 140 + i * 8, 120 + i * 32, 8, i % 2 ? "#57534e" : "#44403c");
    floor(c, "#44403c", "#1c1917", "#292524", false);
    // Tapete vermelho
    c.fillStyle = "#991b1b"; c.beginPath(); c.moveTo(200, 164); c.lineTo(280, 164); c.lineTo(320, H); c.lineTo(160, H); c.closePath(); c.fill();
    rect(c, 200, 164, 80, 2, "#facc15");
  });
  const banner = (ctx: C2D, x: number, t: number, ph: number) => {
    for (let y = 0; y < 70; y += 2) { const off = Math.round(Math.sin(t * 0.04 + y * 0.08 + ph) * 1.5); ctx.fillStyle = y < 6 ? "#facc15" : "#991b1b"; ctx.fillRect(x - 12 + off, 12 + y, 24, 2); }
    ctx.fillStyle = "#facc15"; ctx.fillRect(x - 4 + Math.round(Math.sin(t * 0.04 + 40 * 0.08 + ph) * 1.5), 40, 8, 8);
  };
  const candle = (ctx: C2D, x: number, y: number, t: number, ph: number) => {
    ctx.fillStyle = "#f5f5f4"; ctx.fillRect(x - 2, y, 4, 12);
    const f = Math.sin(t * 0.25 + ph); glow(ctx, x, y - 3, 10 + f, "#fde04722");
    ctx.fillStyle = "#fbbf24"; ctx.fillRect(x - 1, y - 5 - Math.round(f), 2, 4 + Math.round(f));
  };
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      [90, 190, 290, 390].forEach((x, i) => banner(ctx, x, t, i));
      [[170, 128], [310, 128], [190, 136], [290, 136]].forEach(([x, y], i) => candle(ctx, x, y, t, i));
    },
  };
}

/** 7.ª Porta · A Forja: bigornas, lava e faíscas. */
function forja(): Stage {
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 165, [[0, "#0c0a09"], [1, "#3a1608"]]); c.fillRect(0, 0, W, 165);
    for (let y = 30, r = 0; y < 165; y += 12, r++) for (let x = (r % 2) * -12; x < W; x += 24) rect(c, x + 1, y + 1, 22, 10, "#1c1917");
    // Forno
    rect(c, 330, 50, 120, 115, "#292524"); c.fillStyle = "#1c1917"; c.beginPath(); c.arc(390, 120, 34, Math.PI, 0); c.fill(); rect(c, 356, 120, 68, 45, "#1c1917");
    rect(c, 370, 0, 40, 50, "#292524");
    // Bigornas e ferramentas
    const anvil = (x: number) => { rect(c, x, 140, 44, 10, "#3f3f46"); rect(c, x + 12, 150, 20, 10, "#27272a"); rect(c, x + 6, 160, 32, 5, "#3f3f46"); rect(c, x - 8, 142, 10, 4, "#3f3f46"); };
    anvil(40); anvil(170);
    for (const [x, len] of [[110, 40], [120, 34], [130, 44]] as const) { rect(c, x, 60, 3, len, "#78350f"); rect(c, x - 4, 60, 11, 6, "#52525b"); }
    floor(c, "#44403c", "#0c0a09", "#292524", false);
  });
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      const pulse = 0.5 + Math.sin(t * 0.06) * 0.15;
      ctx.fillStyle = `rgba(249,115,22,${pulse})`; ctx.beginPath(); ctx.arc(390, 130, 26, Math.PI, 0); ctx.fill(); ctx.fillRect(364, 130, 52, 30);
      ctx.fillStyle = `rgba(253,224,71,${pulse})`; ctx.fillRect(374, 136, 32, 20);
      glow(ctx, 390, 135, 70, `rgba(249,115,22,${0.08 + pulse * 0.05})`);
      // Faíscas da bigorna
      for (let i = 0; i < 12; i++) {
        const age = (t + i * 13) % 60, x = 62 + (rnd(i + Math.floor((t + i * 13) / 60)) - 0.5) * 3 * age, y = 138 - age * 1.4 + age * age * 0.03;
        if (age < 40) { ctx.fillStyle = age < 20 ? "#fde047" : "#f97316"; ctx.fillRect(Math.round(x), Math.round(y), 2, 2); }
      }
    },
  };
}

/** 8.ª Porta · Templo nas Nuvens: ao luar, acima das nuvens. */
function nuvens(): Stage {
  const back = layer((c) => {
    c.fillStyle = grad(c, 0, 165, [[0, "#020617"], [0.7, "#1e1b4b"], [1, "#4c1d95"]]); c.fillRect(0, 0, W, 165);
    stars(c, 90, 140);
    c.fillStyle = "#fef9c3"; c.beginPath(); c.arc(240, 70, 46, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#fde68a55"; c.beginPath(); c.arc(226, 60, 10, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(254, 84, 7, 0, Math.PI * 2); c.fill();
    // Torii à esquerda e templo à direita
    const red = "#b91c1c";
    rect(c, 40, 80, 8, 85, red); rect(c, 104, 80, 8, 85, red); rect(c, 28, 76, 96, 8, red); rect(c, 34, 92, 84, 5, red); rect(c, 24, 72, 104, 4, "#0a0a0a");
    pagoda(c, 410, 165, 80, 3, "#1e1b4b", "#fde68a");
    floor(c, "#e2e8f0", "#94a3b8", "#cbd5e1", false);
  });
  return {
    draw(ctx, t) {
      ctx.drawImage(back, 0, 0);
      // Dragão a cruzar o céu (silhueta ondulante)
      const dx = ((t * 0.6) % (W + 300)) - 150;
      ctx.fillStyle = "#0f172a";
      for (let i = 0; i < 26; i++) ctx.fillRect(Math.round(dx - i * 6), Math.round(40 + Math.sin(t * 0.05 - i * 0.4) * 8), 7, 5 - Math.floor(i / 9));
      ctx.fillRect(Math.round(dx + 4), Math.round(37 + Math.sin(t * 0.05) * 8), 9, 7);
      // Nuvens baixas a passar à frente
      ctx.fillStyle = "#e2e8f0cc";
      for (let i = 0; i < 4; i++) { const x = ((t * (0.2 + i * 0.06) + i * 150) % (W + 160)) - 160; ctx.fillRect(Math.round(x), 146 + (i % 2) * 6, 120, 10); ctx.fillRect(Math.round(x) + 20, 140 + (i % 2) * 6, 60, 8); }
    },
  };
}
