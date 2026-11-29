/**
 * Motor da Arena (sem DOM): golpes, energia, ⚡, combos, CPU e rounds. Corre a 60 passos por segundo.
 * O desenho e os controlos vivem em components/fighter/arena/ArenaGame.tsx.
 */
import { drawFighter, FIGHTER_VIEW_H, FIGHTER_VIEW_Y, type FighterLook } from "../pixel-fighter";
import { LEGEND_BONUS, type ArenaAiProfile, type ArenaAttributes, type ArenaFighterSetup, type ArenaMoveName, type ArenaSpecial } from "./config";

// ---------------------------------------------------------------- Poses (grelhas de cor)

export const POSE_W = 30;
export const POSE_H = FIGHTER_VIEW_H;
export type PoseName =
  | "idle" | "walk" | "jab" | "jabW" | "cross" | "crossW" | "kickF" | "kickFW" | "kickR" | "kickRW" | "teep" | "teepW" | "block" | "hit";
export type PoseGrid = (string | null)[][];

function shade(hex: string, f: number): string {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/**
 * Gera as poses a partir do lutador de frente (virado para a direita: x 16–19 = mão/perna da frente,
 * x 4–11 = de trás). A altura (alto/baixo) desloca o tronco; as pernas fortes engrossam os chutes.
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
    for (let y = Math.max(0, y0); y <= Math.min(POSE_H - 1, y1); y++) for (let x = x0; x <= x1; x++) g[y][x] = null;
  };
  const box = (g: PoseGrid, x0: number, x1: number, y0: number, y1: number, c: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (y >= 0 && y < POSE_H && x >= 0 && x < POSE_W) g[y][x] = c;
  };
  const skin = look.skin, dark = shade(skin, -0.25), glove = look.gloves, gd = shade(glove, -0.3), wrap = "#f1f1f1";
  const thick = look.morph.legs ? 1 : 0;
  const diag = (g: PoseGrid, x0: number, y0: number, x1: number, y1: number) => {
    const n = x1 - x0;
    for (let t = 0; t <= n; t++) {
      const x = x0 + t, y = Math.round(y0 + ((y1 - y0) * t) / n);
      box(g, x, x, y, y + 1 + thick, t > n - 2 ? wrap : skin);
    }
    box(g, x1 + 1, x1 + 2, y1 - 1, y1 + 1 + thick, dark);
  };
  const frontLeg = (g: PoseGrid) => clr(g, 13, 16, legTop, 23);
  const rearLeg = (g: PoseGrid) => clr(g, 7, 11, legTop, 23);

  const idle = base();
  const walk = base(); frontLeg(walk); box(walk, 14, 16 + thick, legTop, 21, skin); box(walk, 14, 16 + thick, 22, 22, wrap); box(walk, 14, 16, 23, 23, dark);
  const jab = base(); clr(jab, 16, 19, u(9), u(14)); box(jab, 16, 21, u(11), u(12), skin); box(jab, 16, 21, u(12), u(12), dark); box(jab, 22, 24, u(10), u(12), glove); box(jab, 22, 24, u(12), u(12), gd);
  const jabW = base(); clr(jabW, 16, 19, u(9), u(14)); box(jabW, 16, 18, u(11), u(12), skin); box(jabW, 18, 20, u(10), u(12), glove);
  const cross = base(); clr(cross, 4, 7, u(9), u(14)); clr(cross, 16, 19, u(9), u(14));
  box(cross, 14, 16, u(7), u(9), glove); box(cross, 14, 16, u(9), u(9), gd);
  box(cross, 8, 22, u(11), u(12), skin); box(cross, 8, 22, u(12), u(12), dark); box(cross, 23, 25, u(10), u(12), glove); box(cross, 23, 25, u(12), u(12), gd);
  const crossW = base(); clr(crossW, 4, 7, u(9), u(14)); box(crossW, 7, 9, u(8), u(10), glove); box(crossW, 7, 9, u(10), u(10), gd);
  const kickF = base(); frontLeg(kickF); diag(kickF, 14, legTop - 1, 23, legTop - 3);
  const kickFW = base(); frontLeg(kickFW); box(kickFW, 14, 17, legTop - 1, legTop, skin); box(kickFW, 16, 17, legTop + 1, 21, skin); box(kickFW, 16, 17, 22, 22, wrap);
  const kickR = base(); rearLeg(kickR); diag(kickR, 9, legTop - 1, 24, u(10));
  const kickRW = base(); rearLeg(kickRW); box(kickRW, 9, 13, legTop - 2, legTop - 1 + thick, skin); box(kickRW, 12, 13, legTop, 20, skin); box(kickRW, 12, 13, 21, 21, wrap);
  const teep = base(); frontLeg(teep); box(teep, 15, 22, u(15), u(16) + thick, skin); box(teep, 21, 22, u(15), u(16), wrap); box(teep, 23, 24, u(13), u(18), dark);
  const teepW = base(); frontLeg(teepW); box(teepW, 14, 17, u(15), u(17), skin); box(teepW, 16, 17, legTop, 21, skin);
  const block = base(); clr(block, 4, 7, u(9), u(14)); clr(block, 16, 19, u(9), u(14));
  box(block, 9, 11, u(6), u(8), glove); box(block, 12, 14, u(6), u(8), glove); box(block, 9, 14, u(8), u(8), gd); box(block, 10, 10, u(9), u(10), skin); box(block, 13, 13, u(9), u(10), skin);
  const hit = base().map((r) => [null, null, ...r.slice(0, POSE_W - 2)]);
  for (let y = 0; y < u(11); y++) hit[y] = [null, ...hit[y].slice(0, POSE_W - 1)];

  return { idle, walk, jab, jabW, cross, crossW, kickF, kickFW, kickR, kickRW, teep, teepW, block, hit };
}

// ---------------------------------------------------------------- Golpes

type MoveDef = {
  label: string; s: number; a: number; r: number; dmg: number; st: number; stun: number; push: number; launch?: number;
  reach: number; pose: PoseName; wind: PoseName; hy: number; chain: ArenaMoveName[]; word?: string; cost?: number;
};

const BASE_MOVES: Record<Exclude<ArenaMoveName, "special">, MoveDef> = {
  jab: { label: "JAB", s: 4, a: 3, r: 9, dmg: 4, st: 7, stun: 12, push: 4, reach: 62, pose: "jab", wind: "jabW", hy: 128, chain: ["cross", "kickR", "kickF"] },
  cross: { label: "DIRETO", s: 7, a: 3, r: 13, dmg: 8, st: 11, stun: 16, push: 7, reach: 66, pose: "cross", wind: "crossW", hy: 128, chain: ["kickR", "kickF"] },
  kickF: { label: "CHUTE FRENTE", s: 8, a: 4, r: 14, dmg: 8, st: 13, stun: 16, push: 8, reach: 64, pose: "kickF", wind: "kickFW", hy: 172, chain: ["cross"] },
  kickR: { label: "CHUTE TRÁS", s: 13, a: 4, r: 20, dmg: 13, st: 19, stun: 22, push: 12, reach: 70, pose: "kickR", wind: "kickRW", hy: 150, chain: [] },
};

function specialMove(sp: ArenaSpecial): MoveDef {
  if (sp.pose === "teep") {
    return { label: sp.label, s: 8, a: 5, r: 14, dmg: 9, st: 12, stun: 26, push: 0, launch: 7, reach: 68, pose: "teep", wind: "teepW", hy: 172, word: sp.word, cost: 50, chain: [] };
  }
  const b = BASE_MOVES[sp.pose];
  return { ...b, label: sp.label, dmg: b.dmg + 5, stun: b.stun + 6, push: b.push + 4, s: Math.max(5, b.s - 2), word: sp.word, cost: 50, chain: [] };
}

// ---------------------------------------------------------------- Estado

const mod = (v: number) => ((Math.max(0, Math.min(10, v)) - 5) / 5) * 0.15;
type Mods = Record<keyof ArenaAttributes, number>;
const toMods = (a: ArenaAttributes): Mods => ({ tecnico: mod(a.tecnico), tatico: mod(a.tatico), fisico: mod(a.fisico), mental: mod(a.mental), teorico: mod(a.teorico) });

export type FighterStats = { thrown: number; landed: number; blocked: number; specials: number; dmg: number; bestCombo: number };
type FState = "idle" | "walk" | "attack" | "block" | "hit" | "ko";

export type Fighter = {
  side: "p" | "c"; x: number; vx: number; face: 1 | -1; hp: number; hpLag: number; st: number; sp: number;
  state: FState; t: number; move: MoveDef | null; moveName: ArenaMoveName | null; hitDone: boolean; stunFor: number;
  flash: number; walkT: number; exhausted: boolean; combo: number; comboT: number; mods: Mods; moves: Record<ArenaMoveName, MoveDef>; stats: FighterStats;
};

export type Fx =
  | { kind: "spark"; x: number; y: number; vx: number; vy: number; color: string; t: number }
  | { kind: "text"; x: number; y: number; text: string; color: string; size: number; t: number };

type Input = { left?: boolean; right?: boolean; block?: boolean; want?: ArenaMoveName | null; used?: () => void };

export type ArenaPhase = "intro" | "fight" | "ko" | "end";
export type ArenaResult = { won: boolean; roundsWon: number; roundsLost: number; durationSec: number; stats: FighterStats };
export type ArenaHooks = { message?: (title: string, sub: string) => void; buzz?: (ms: number) => void; end?: (r: ArenaResult) => void };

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
  p!: Fighter;
  c!: Fighter;
  keys: { left?: boolean; right?: boolean; block?: boolean } = {};
  private buf: { name: ArenaMoveName; t: number } | null = null;
  private ai: { cd: number; plan: "left" | "right" | null; blockT: number; sawAttack: boolean; next: ArenaMoveName | null } = { cd: 0, plan: null, blockT: 0, sawAttack: false, next: null };
  private roundWinner: "p" | "c" = "p";
  private koType = "KO!";
  private fightFrames = 0;
  private lastMsg = "";

  constructor(
    private player: ArenaFighterSetup,
    private opponent: ArenaFighterSetup & { ai: ArenaAiProfile },
    private hooks: ArenaHooks = {}
  ) {
    this.resetRound(true);
  }

  private makeFighter(side: "p" | "c", setup: ArenaFighterSetup, stats?: FighterStats): Fighter {
    return {
      side, x: side === "p" ? 170 : 310, vx: 0, face: side === "p" ? 1 : -1, hp: 100, hpLag: 100, st: 100, sp: 0,
      state: "idle", t: 0, move: null, moveName: null, hitDone: false, stunFor: 0, flash: 0, walkT: 0, exhausted: false, combo: 0, comboT: 0,
      mods: setup.legend ? { tecnico: LEGEND_BONUS, tatico: LEGEND_BONUS, fisico: LEGEND_BONUS, mental: LEGEND_BONUS, teorico: LEGEND_BONUS } : toMods(setup.attrs), moves: { ...BASE_MOVES, special: specialMove(setup.special) },
      stats: stats ?? { thrown: 0, landed: 0, blocked: 0, specials: 0, dmg: 0, bestCombo: 0 },
    };
  }

  private resetRound(first = false) {
    this.p = this.makeFighter("p", this.player, first ? undefined : this.p.stats);
    this.c = this.makeFighter("c", this.opponent, first ? undefined : this.c.stats);
    this.phase = "intro"; this.t = 0; this.timer = 45 * 60; this.fx = []; this.buf = null;
  }

  // ---------- entrada
  press(k: ArenaMoveName | "left" | "right" | "block") {
    if (k === "left" || k === "right" || k === "block") this.keys[k] = true;
    else this.buf = { name: k, t: this.frame };
  }
  release(k: ArenaMoveName | "left" | "right" | "block") {
    if (k === "left" || k === "right" || k === "block") this.keys[k] = false;
  }
  clearKeys() { this.keys = {}; this.buf = null; }
  togglePause() { if (this.phase === "fight") this.paused = !this.paused; }

  private msg(title: string, sub = "") {
    const k = `${title}|${sub}`;
    if (k === this.lastMsg) return;
    this.lastMsg = k;
    this.hooks.message?.(title, sub);
  }
  private float(x: number, y: number, text: string, color: string, size = 12) { this.fx.push({ kind: "text", x, y, text, color, size, t: 0 }); }
  private burst(x: number, y: number, color: string) {
    for (let i = 0; i < 6; i++) this.fx.push({ kind: "spark", x, y, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 3 - 0.5, color, t: 0 });
  }

  // ---------- regras
  private canAct(f: Fighter) { return f.state === "idle" || f.state === "walk" || f.state === "block"; }
  private canChain(f: Fighter, name: ArenaMoveName) { return f.state === "attack" && !!f.move && f.t > f.move.s + f.move.a && f.move.chain.includes(name); }

  private startMove(f: Fighter, name: ArenaMoveName): boolean {
    const m = f.moves[name];
    if (m.cost && f.sp < m.cost) { if (f.side === "p") this.float(f.x, 120, "sem ⚡", "#94a3b8", 9); return false; }
    if (f.exhausted || f.st < m.st * 0.5) { if (f.side === "p") this.float(f.x, 120, "sem energia", "#38bdf8", 9); return false; }
    if (m.cost) { f.sp -= m.cost; f.stats.specials++; }
    f.st = Math.max(0, f.st - m.st); if (f.st <= 0) f.exhausted = true;
    f.state = "attack"; f.move = m; f.moveName = name; f.t = 0; f.hitDone = false; f.stats.thrown++;
    return true;
  }

  private resolveHit(a: Fighter, d: Fighter) {
    const m = a.move!;
    if (Math.abs(d.x - a.x) > m.reach) return;
    a.hitDone = true;
    const blocked = d.state === "block" && Math.sign(a.x - d.x) === d.face;
    let dmg = m.dmg * (1 + a.mods.tecnico);
    if (d.hp < 30) dmg *= 1 - d.mods.mental;
    const hx = d.x - a.face * 10, hy = m.hy;
    if (blocked) {
      dmg *= 0.15; d.st = Math.max(0, d.st - 6); a.sp = Math.min(100, a.sp + 4 * (1 + a.mods.teorico));
      d.vx = a.face * 2.5; d.stats.blocked++; a.combo = 0;
      this.burst(hx, hy, "#93c5fd"); this.float(hx, hy - 16, "DEF", "#93c5fd", 9);
    } else {
      a.stats.landed++;
      a.combo = a.comboT > 0 ? a.combo + 1 : 1; a.comboT = 50; a.stats.bestCombo = Math.max(a.stats.bestCombo, a.combo);
      if (a.combo >= 2) dmg *= 1 + Math.min(0.3, (a.combo - 1) * 0.1);
      a.stats.dmg += dmg;
      a.sp = Math.min(100, a.sp + 9 * (1 + a.mods.teorico));
      d.state = "hit"; d.t = 0; d.stunFor = m.stun; d.vx = a.face * (m.launch ?? m.push / 6); d.flash = 6; d.combo = 0;
      this.burst(hx, hy, m.word ? "#fde047" : "#fca5a5");
      this.float(hx, hy - 18, `-${Math.round(dmg)}`, "#ffffff", 9);
      if (m.word) { this.float(hx, hy - 34, m.word, "#fde047", 14); this.shake = 10; }
      else this.shake = Math.max(this.shake, m.dmg >= 10 ? 6 : m.dmg >= 8 ? 4 : 2);
      this.hooks.buzz?.(a.side === "p" ? (m.dmg >= 10 ? 25 : 12) : 30);
    }
    d.hp = Math.max(0, d.hp - dmg);
    if (d.hp <= 0) { d.state = "ko"; d.t = 0; d.vx = a.face * 3; }
  }

  private updateFighter(f: Fighter, o: Fighter, input: Input) {
    if (f.state !== "attack") f.face = (Math.sign(o.x - f.x) || f.face) as 1 | -1;
    if (f.state !== "attack") f.st = Math.min(100, f.st + (f.state === "block" ? 0.12 : 0.32) * (1 + f.mods.fisico));
    if (f.exhausted && f.st >= 30) f.exhausted = false;
    if (f.flash > 0) f.flash--;
    if (f.comboT > 0 && --f.comboT === 0) f.combo = 0;
    f.hpLag += (f.hp - f.hpLag) * 0.04;
    const want = input.want ?? null;
    switch (f.state) {
      case "ko": f.t++; f.vx *= 0.9; break;
      case "hit": f.t++; f.vx *= 0.82; if (f.t >= f.stunFor) { f.state = "idle"; f.vx = 0; } break;
      case "attack": {
        f.t++;
        const m = f.move!;
        const rec = Math.round(m.r * (1 - f.mods.tatico));
        if (f.t > m.s && f.t <= m.s + m.a && !f.hitDone) this.resolveHit(f, o);
        if (want && this.canChain(f, want)) { if (this.startMove(f, want)) input.used?.(); break; }
        if (f.t > m.s + m.a + rec) { f.state = "idle"; f.move = null; }
        f.vx = f.t <= m.s ? f.face * 0.4 : 0;
        break;
      }
      default: {
        if (want && this.canAct(f)) { const started = this.startMove(f, want); input.used?.(); if (started) break; }
        if (input.block) { f.state = "block"; f.vx = 0; break; }
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir) { f.state = "walk"; f.vx = dir * (dir === f.face ? 1.6 : 1.25); f.walkT++; }
        else { f.state = "idle"; f.vx = 0; }
      }
    }
    f.x = Math.max(34, Math.min(ARENA_W - 34, f.x + f.vx));
  }

  private separate() {
    const a = this.p, b = this.c, d = b.x - a.x;
    if (Math.abs(d) < 40) {
      const push = ((40 - Math.abs(d)) / 2) * (Math.sign(d) || 1);
      a.x = Math.max(34, Math.min(ARENA_W - 34, a.x - push));
      b.x = Math.max(34, Math.min(ARENA_W - 34, b.x + push));
    }
  }

  private cpuInput(): Input {
    const c = this.c, p = this.p, D = this.opponent.ai, ai = this.ai;
    const inp: Input = {};
    const dist = Math.abs(p.x - c.x);
    const toward = p.x > c.x ? "right" : "left", away = toward === "right" ? "left" : "right";
    if (ai.next && this.canChain(c, ai.next)) { inp.want = ai.next; ai.next = null; return inp; }
    if (ai.blockT > 0) { ai.blockT--; inp.block = true; return inp; }
    if (p.state === "attack" && p.move && p.t < p.move.s && dist < p.move.reach + 6 && !ai.sawAttack) {
      ai.sawAttack = true;
      if (Math.random() < D.block) { ai.blockT = 14 + Math.random() * 10; inp.block = true; return inp; }
    }
    if (p.state !== "attack") ai.sawAttack = false;
    if (ai.cd > 0) { ai.cd--; if (ai.plan) inp[ai.plan] = true; return inp; }
    ai.cd = D.react + Math.floor(Math.random() * 10); ai.plan = null;
    if (c.exhausted || c.st < 15) { ai.plan = away; return inp; }
    if (dist > 68) ai.plan = toward;
    else if (Math.random() < D.aggr) {
      const r = Math.random();
      if (c.sp >= 50 && r < 0.2) inp.want = "special";
      else if (Math.random() < D.kickBias) inp.want = Math.random() < 0.55 ? "kickF" : "kickR";
      else inp.want = Math.random() < 0.55 ? "jab" : "cross";
      if (inp.want === "jab" && Math.random() < D.combo) ai.next = "cross";
      else if (inp.want === "cross" && Math.random() < D.combo / 2) ai.next = "kickR";
      ai.cd = Math.floor(D.react / 2);
    } else ai.plan = Math.random() < 0.5 ? away : null;
    return inp;
  }

  private playerInput(): Input {
    const want = this.buf && this.frame - this.buf.t <= 10 ? this.buf.name : null;
    return { ...this.keys, want, used: () => { this.buf = null; } };
  }

  /** Um passo de 1/60 s. */
  step() {
    this.frame++;
    if (this.paused || this.phase === "end") return;
    this.t++;
    if (this.shake > 0) this.shake--;
    this.fx = this.fx.filter((e) => {
      e.t++;
      if (e.kind === "spark") { e.x += e.vx; e.y += e.vy; e.vy += 0.18; return e.t < 26; }
      e.y -= 0.5; return e.t < 50;
    });
    if (this.phase === "intro") {
      this.msg(this.t < 70 ? `ROUND ${this.round}` : "LUTEM!", this.t < 70 && this.round === 3 ? "Round decisivo" : "");
      if (this.t > 110) { this.phase = "fight"; this.msg(""); this.buf = null; }
      return;
    }
    if (this.phase === "fight") {
      this.fightFrames++;
      this.updateFighter(this.p, this.c, this.playerInput());
      this.updateFighter(this.c, this.p, this.cpuInput());
      this.separate();
      this.timer--;
      const ko = this.p.state === "ko" || this.c.state === "ko";
      if (ko || this.timer <= 0) {
        const pw = ko ? this.c.state === "ko" : this.p.hp >= this.c.hp;
        this.roundWinner = pw ? "p" : "c"; this.wins[this.roundWinner]++;
        this.phase = "ko"; this.t = 0; this.koType = ko ? "KO!" : "TEMPO!";
      }
      return;
    }
    if (this.phase === "ko") {
      this.updateFighter(this.p, this.c, {}); this.updateFighter(this.c, this.p, {});
      this.msg(this.koType, this.roundWinner === "p" ? `${this.player.name} ganha o round` : `${this.opponent.name} ganha o round`);
      if (this.t > 150) {
        this.msg("");
        if (this.wins.p === 2 || this.wins.c === 2) {
          this.phase = "end";
          this.hooks.end?.({ won: this.wins.p === 2, roundsWon: this.wins.p, roundsLost: this.wins.c, durationSec: Math.round(this.fightFrames / 60), stats: this.p.stats });
        } else { this.round++; this.resetRound(); }
      }
    }
  }

  /** Pose a desenhar para cada lutador neste passo. */
  poseOf(f: Fighter): PoseName {
    if (f.state === "walk") return Math.floor(f.walkT / 9) % 2 ? "walk" : "idle";
    if (f.state === "block") return "block";
    if (f.state === "hit") return "hit";
    if (f.state === "attack" && f.move) return f.t <= f.move.s ? f.move.wind : f.t <= f.move.s + f.move.a + 3 ? f.move.pose : f.move.wind;
    return "idle";
  }
}
