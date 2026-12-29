/**
 * Desenha o lutador pixel (vista de frente, em guarda) numa grelha 24×34.
 * Função pura: recebe o aspeto já resolvido e devolve retângulos prontos para SVG.
 */
import type { HairStyleId, SignatureLimb } from "./catalog";

export type FighterLook = {
  skin: string;
  hairStyle: HairStyleId;
  hairColor: string;
  gloves: string;
  shorts: string;
  shortsTrim: string;
  headgear: null | { kind: "faixa" | "mongkol"; color: string; trim?: string };
  aura: string | null;
  /** Cores do grau real (braçadeira / prajied); null = sem grau. */
  bandColors: string[] | null;
  morph: { legs: boolean; arms: boolean; shoulders: boolean; height: -1 | 0 | 1 };
  /** Técnicas de assinatura: marcas de movimento no membro respetivo. */
  limbs: SignatureLimb[];
  /** Equipamento de outra modalidade (omissão = Muay Thai: tronco nu e calções). */
  outfit?: "boxe" | "gi";
  /** Cor da camisola de boxe ou do kimono. */
  outfitColor?: string;
  /** Faixa do kimono (Jiu-Jitsu). */
  beltColor?: string;
  /** Acessórios dos mestres do Modo História (chapéu, máscara, capa…). */
  extras?: LookExtra[];
  /** Corpo feminino, com top (só no boneco em vetor). */
  female?: boolean;
  /** Estilo escolhido pelo aluno (só no boneco em vetor; ver lib/fighter/style.ts). */
  style?: LookStyle;
  /** Tamanho do corpo na Arena, pela altura e peso da ficha (ver lib/fighter/arena/body.ts). */
  body?: BodyShape | null;
};
export type BodyShape = { scale: number; wide: number; arm: number; leg: number };

/** Estilo do lutador já em cores (#rrggbb). `null` = não tem. */
export type LookStyle = {
  beard: string | null; beardColor: string; earring: string | null;
  pattern: string; patternColor: string; fringe: boolean;
  /** Prajied (null = a braçadeira do grau, se houver). */ prajied: string | null; prajied1: string; prajied2: string; prajiedBoth: boolean;
  ankles: string; cuffs: string;
  tattoo: { arms: boolean; chest: boolean; legs: boolean; kind: string; ink: string };
  neck: string | null; bandana: string | null; top: string | null; shirt: string | null;
};

/** Acessório desenhado por cima (ou por trás) do lutador. */
export type LookExtra = {
  kind: "kasa" | "mask" | "beard" | "shoulder" | "cape" | "apron" | "topknot" | "longhair" | "bow" | "sash";
  color?: string;
};

export const FIGHTER_GRID_W = 24;
/** Parte visível da grelha (linhas 9–33): os pés ficam sempre na mesma linha. */
export const FIGHTER_VIEW_Y = 9;
export const FIGHTER_VIEW_H = 25;

export type PixelRect = { x: number; y: number; w: number; fill: string };

function shade(hex: string, f: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function drawFighter(look: FighterLook): PixelRect[] {
  const H = 34;
  const grid: (string | null)[][] = Array.from({ length: H }, () => Array<string | null>(FIGHTER_GRID_W).fill(null));
  const body: boolean[][] = Array.from({ length: H }, () => Array<boolean>(FIGHTER_GRID_W).fill(false));
  const put = (x: number, y: number, c: string, isBody = true) => {
    if (x < 0 || y < 0 || x >= FIGHTER_GRID_W || y >= H) return;
    grid[y][x] = c;
    if (isBody) body[y][x] = true;
  };
  const row = (x0: number, x1: number, y: number, c: string) => {
    for (let x = x0; x <= x1; x++) put(x, y, c);
  };

  const skin = look.skin;
  const skinDark = shade(skin, -0.22);
  const { legs, arms, shoulders, height } = look.morph;

  const yF = H - 2; // pés
  const legLen = 5 + height;
  const legTop = yF - legLen;
  const sTop = legTop - 3;
  const tTop = sTop - 4;
  const hTop = tTop - 6;

  // Pernas + ligaduras nos tornozelos
  const lLeg = legs ? [8, 10] : [9, 10];
  const rLeg = legs ? [13, 15] : [13, 14];
  for (let y = legTop; y < yF; y++) {
    const c = y === yF - 1 ? "#f1f1f1" : skin;
    row(lLeg[0], lLeg[1], y, c);
    row(rLeg[0], rLeg[1], y, c);
  }
  if (legs) {
    // Coxas e gémeos marcados.
    for (let y = legTop; y < legTop + 2; y++) {
      put(10, y, skinDark);
      put(13, y, skinDark);
    }
    const calf = yF - 3;
    put(8, calf, skinDark);
    put(15, calf, skinDark);
  } else {
    put(10, legTop + 1, skinDark);
    put(13, legTop + 1, skinDark);
  }
  row(8, 10, yF, skinDark);
  row(13, 15, yF, skinDark);

  // Calções (cós com a cor de contraste, perna larga típica do Muay Thai)
  row(8, 15, sTop, look.shortsTrim);
  row(8, 15, sTop + 1, look.shorts);
  put(8, sTop + 1, look.shortsTrim);
  put(15, sTop + 1, look.shortsTrim);
  row(7, 10, sTop + 2, look.shorts);
  row(13, 16, sTop + 2, look.shorts);

  // Tronco
  for (let y = tTop; y < sTop; y++) row(8, 15, y, skin);
  if (shoulders) {
    row(7, 16, tTop, skin);
    row(7, 16, tTop + 1, skin);
    row(9, 10, tTop + 1, skinDark);
    row(13, 14, tTop + 1, skinDark);
  } else {
    put(10, tTop + 1, skinDark);
    put(13, tTop + 1, skinDark);
  }
  put(11, tTop + 2, skinDark);
  put(12, tTop + 3, skinDark);

  // Pescoço e cabeça
  if (shoulders) row(10, 13, tTop - 1, skin);
  else row(11, 12, tTop - 1, skin);
  for (let y = hTop; y < hTop + 4; y++) row(9, 14, y, skin);
  row(10, 13, hTop + 4, skin);
  put(8, hTop + 2, skin);
  put(15, hTop + 2, skin);
  put(10, hTop + 2, "#111111");
  put(13, hTop + 2, "#111111");
  put(11, hTop + 4, skinDark);
  put(12, hTop + 4, skinDark);

  // Cabelo
  const hc = look.hairColor;
  switch (look.hairStyle) {
    case "curto":
      row(9, 14, hTop, hc);
      row(10, 13, hTop - 1, hc);
      put(9, hTop + 1, hc);
      put(14, hTop + 1, hc);
      break;
    case "rapado":
      row(9, 14, hTop, shade(hc, 0.15));
      break;
    case "careca":
      put(10, hTop, shade(skin, 0.25));
      break;
    case "moicano":
      for (let y = hTop - 2; y <= hTop; y++) row(11, 12, y, hc);
      break;
    case "rabo":
      row(9, 14, hTop, hc);
      row(10, 13, hTop - 1, hc);
      put(9, hTop + 1, hc);
      for (let y = hTop + 1; y <= hTop + 3; y++) put(15, y, hc);
      put(16, hTop + 3, hc);
      break;
    case "afro":
      row(9, 14, hTop - 2, hc);
      row(8, 15, hTop - 1, hc);
      row(8, 15, hTop, hc);
      put(8, hTop + 1, hc);
      put(15, hTop + 1, hc);
      break;
  }

  // Acessório de cabeça
  if (look.headgear?.kind === "faixa") {
    row(9, 14, hTop + 1, look.headgear.color);
    put(15, hTop + 1, look.headgear.color);
    put(16, hTop + 2, look.headgear.color);
  } else if (look.headgear?.kind === "mongkol") {
    const trim = look.headgear.trim ?? "#dc2626";
    for (let x = 8; x <= 15; x++) put(x, hTop, x % 2 === 0 ? look.headgear.color : trim);
    put(16, hTop - 1, look.headgear.color);
    put(17, hTop - 2, trim);
  }

  // Braços em guarda: antebraço por baixo da luva; braçadeira (prajied) na cor do grau
  const fore = arms ? { l: [5, 6], r: [17, 18] } : { l: [6, 6], r: [17, 17] };
  for (let y = tTop + 1; y <= tTop + 3; y++) {
    const c = y === tTop + 3 ? skinDark : skin;
    row(fore.l[0], fore.l[1], y, c);
    row(fore.r[0], fore.r[1], y, c);
  }
  if (arms) {
    put(5, tTop + 1, skinDark);
    put(18, tTop + 1, skinDark);
  }
  if (look.bandColors && look.bandColors.length > 0) {
    const a = look.bandColors[0];
    const b = look.bandColors[1] ?? a;
    // Prajied nos dois braços: faixa larga (sai para fora do braço) com as cores do grau,
    // contorno escuro para se destacar de qualquer pele e a ponta do nó pendurada.
    const outline = "#0f1115";
    const sides: [number, number, 1 | -1][] = [
      [fore.l[0] - 1, fore.l[1], -1],
      [fore.r[0], fore.r[1] + 1, 1],
    ];
    for (const [x0, x1, dir] of sides) {
      row(x0, x1, tTop + 1, a);
      row(x0, x1, tTop + 2, b);
      put(dir < 0 ? x0 - 1 : x1 + 1, tTop + 1, outline);
      put(dir < 0 ? x0 - 1 : x1 + 1, tTop + 2, outline);
      const tailX = dir < 0 ? x0 : x1;
      put(tailX, tTop + 3, a);
      put(tailX, tTop + 4, b);
    }
  }
  const gloveDark = shade(look.gloves, -0.3);
  for (let y = tTop - 2; y <= tTop; y++) {
    row(5, 7, y, look.gloves);
    row(16, 18, y, look.gloves);
  }
  row(5, 7, tTop, gloveDark);
  row(16, 18, tTop, gloveDark);
  put(6, tTop - 2, shade(look.gloves, 0.35));
  put(17, tTop - 2, shade(look.gloves, 0.35));

  // Equipamento de outras modalidades (por cima do corpo, antes da aura)
  if (look.outfit === "boxe") {
    const top = look.outfitColor ?? "#dc2626";
    const x0 = shoulders ? 7 : 8, x1 = shoulders ? 16 : 15;
    for (let y = tTop; y < sTop; y++) row(x0, x1, y, top);
    put(9, tTop, skin); put(14, tTop, skin); // alças
    row(10, 13, tTop, shade(top, -0.2));
    // Calções compridos até meio da coxa
    const lL = legs ? [8, 10] : [9, 10], rL = legs ? [13, 15] : [13, 14];
    for (let y = legTop; y < legTop + 2; y++) { row(lL[0], lL[1], y, look.shorts); row(rL[0], rL[1], y, look.shorts); }
    // Luvas de boxe maiores
    for (let y = tTop - 2; y <= tTop; y++) { put(4, y, look.gloves); put(19, y, look.gloves); }
    put(4, tTop, shade(look.gloves, -0.3)); put(19, tTop, shade(look.gloves, -0.3));
  } else if (look.outfit === "gi") {
    const gi = look.outfitColor ?? "#f4f4f5";
    const giDark = shade(gi, -0.18);
    const x0 = shoulders ? 7 : 8, x1 = shoulders ? 16 : 15;
    for (let y = tTop; y < sTop; y++) row(x0, x1, y, gi);
    // Gola em V e lapelas
    put(11, tTop, skin); put(12, tTop, skin); put(11, tTop + 1, skin); put(12, tTop + 1, skin);
    put(10, tTop, giDark); put(13, tTop, giDark); put(10, tTop + 1, giDark); put(13, tTop + 1, giDark); put(11, tTop + 2, giDark); put(12, tTop + 2, giDark);
    // Mangas nos antebraços
    for (let y = tTop + 1; y <= tTop + 2; y++) { row(fore.l[0], fore.l[1], y, gi); row(fore.r[0], fore.r[1], y, gi); }
    // Faixa e calças do kimono até ao tornozelo, pés descalços
    row(8, 15, sTop, look.beltColor ?? "#f4f4f5");
    row(8, 15, sTop + 1, gi); row(7, 10, sTop + 2, gi); row(13, 16, sTop + 2, gi);
    const lL = legs ? [8, 10] : [9, 10], rL = legs ? [13, 15] : [13, 14];
    for (let y = legTop; y < yF - 1; y++) { row(lL[0], lL[1], y, y % 3 === 0 ? giDark : gi); row(rL[0], rL[1], y, y % 3 === 0 ? giDark : gi); }
    row(lL[0], lL[1], yF - 1, skin); row(rL[0], rL[1], yF - 1, skin);
  }

  // Acessórios dos mestres (por trás: capa e cabelo comprido; por cima: o resto)
  const under = (x: number, y: number, c: string) => { if (x >= 0 && y >= 0 && x < FIGHTER_GRID_W && y < H && !grid[y][x]) put(x, y, c); };
  for (const ex of look.extras ?? []) {
    const c = ex.color;
    switch (ex.kind) {
      case "cape": {
        const cc = c ?? "#991b1b", cd = shade(cc, -0.25);
        for (let y = tTop + 1; y < yF - 1; y++) {
          const spread = Math.min(3, Math.floor((y - tTop) / 3));
          for (let x = 7 - spread; x <= 16 + spread; x++) under(x, y, x < 9 || x > 14 ? cd : cc);
        }
        break;
      }
      case "longhair": {
        const hc2 = c ?? look.hairColor;
        for (let y = hTop; y <= hTop + 6; y++) { under(8, y, hc2); under(15, y, hc2); }
        under(7, hTop + 5, hc2); under(16, hTop + 5, hc2);
        row(9, 14, hTop, hc2); row(10, 13, hTop - 1, hc2);
        break;
      }
      case "topknot":
        row(11, 12, hTop - 1, c ?? look.hairColor); row(11, 12, hTop - 2, c ?? look.hairColor); put(13, hTop - 2, shade(c ?? look.hairColor, 0.2));
        break;
      case "kasa": {
        const st = c ?? "#d4a24c", sd = shade(st, -0.3);
        row(11, 12, hTop - 3, st); row(9, 14, hTop - 2, st); row(7, 16, hTop - 1, st); row(6, 17, hTop, sd);
        put(10, hTop - 2, sd); put(13, hTop - 2, sd);
        break;
      }
      case "mask": {
        const mc = c ?? "#b91c1c";
        for (let y = hTop; y <= hTop + 4; y++) row(9, 14, y, mc);
        put(10, hTop + 2, "#fde047"); put(13, hTop + 2, "#fde047");
        row(10, 13, hTop + 4, "#111111"); put(10, hTop + 4, "#f5f5f4"); put(12, hTop + 4, "#f5f5f4");
        put(9, hTop - 1, "#eab308"); put(8, hTop - 2, "#eab308"); put(14, hTop - 1, "#eab308"); put(15, hTop - 2, "#eab308");
        break;
      }
      case "beard": {
        const bc = c ?? "#d1d5db";
        row(9, 14, hTop + 3, bc); row(9, 14, hTop + 4, bc); row(10, 13, hTop + 5, bc);
        put(11, hTop + 3, shade(bc, -0.35)); put(12, hTop + 3, shade(bc, -0.35));
        break;
      }
      case "shoulder": {
        const sc = c ?? "#10b981";
        row(14, 17, tTop, sc); row(15, 17, tTop + 1, shade(sc, -0.3));
        break;
      }
      case "apron": {
        const ac = c ?? "#b45309";
        for (let y = tTop + 2; y <= sTop + 2; y++) row(9, 14, y, ac);
        put(9, tTop, shade(ac, -0.35)); put(9, tTop + 1, shade(ac, -0.35)); put(14, tTop, shade(ac, -0.35)); put(14, tTop + 1, shade(ac, -0.35));
        row(11, 12, tTop + 4, shade(ac, -0.35));
        break;
      }
      case "bow": {
        const bw = c ?? "#6b3f1d";
        for (let i = 0; i < 9; i++) put(8 + i, tTop - 1 + i, bw);
        break;
      }
      case "sash": {
        const sh = c ?? "#ea580c";
        for (let i = 0; i < 6; i++) { put(9 + i, tTop + i, sh); put(10 + i, tTop + i, sh); }
        break;
      }
    }
  }

  // Aura: só no contorno exterior (sem encher o espaço entre pernas e braços) + faúlhas por cima
  if (look.aura) {
    const soft = `${look.aura}77`;
    const spark = `${look.aura}dd`;
    const glow = (x: number, y: number, c: string) => {
      if (x >= 0 && x < FIGHTER_GRID_W && y >= 0 && y < H && !grid[y][x]) put(x, y, c, false);
    };
    for (let y = 0; y < H - 1; y++) {
      const xs = body[y].flatMap((b, x) => (b ? [x] : []));
      if (xs.length === 0) continue;
      const min = xs[0];
      const max = xs[xs.length - 1];
      glow(min - 1, y, soft);
      glow(max + 1, y, soft);
      if (y % 3 === 0) {
        glow(min - 2, y, spark);
        glow(max + 2, y, spark);
      }
    }
    for (let x = 0; x < FIGHTER_GRID_W; x++) {
      const top = body.findIndex((r) => r[x]);
      if (top <= 0) continue;
      glow(x, top - 1, soft);
      if (x % 3 === 1) glow(x, top - 2, spark);
    }
  }

  // Técnicas de assinatura: marcas de movimento junto ao membro
  const fx = "#fde047";
  const fx2 = "#fef9c3";
  const limbs = new Set(look.limbs);
  if (limbs.has("perna")) {
    row(18, 20, legTop + 1, fx);
    row(19, 21, legTop + 3, fx2);
  }
  if (limbs.has("joelho")) {
    const k = legTop + Math.floor(legLen / 2) - 1;
    put(18, k, fx);
    put(17, k - 1, fx2);
    put(19, k - 1, fx2);
    put(17, k + 1, fx2);
    put(19, k + 1, fx2);
  }
  if (limbs.has("cotovelo")) {
    const e = tTop + 3;
    put(20, e, fx);
    put(20, e - 1, fx2);
    put(20, e + 1, fx2);
    put(21, e, fx2);
  }
  if (limbs.has("braco")) {
    row(20, 22, tTop - 2, fx);
    row(20, 21, tTop, fx2);
  }

  // Juntar pixels seguidos da mesma cor (menos elementos no SVG).
  const out: PixelRect[] = [];
  for (let y = FIGHTER_VIEW_Y; y < H; y++) {
    let x = 0;
    while (x < FIGHTER_GRID_W) {
      const c = grid[y][x];
      if (!c) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < FIGHTER_GRID_W && grid[y][x + w] === c) w++;
      out.push({ x, y, w, fill: c });
      x += w;
    }
  }
  return out;
}
