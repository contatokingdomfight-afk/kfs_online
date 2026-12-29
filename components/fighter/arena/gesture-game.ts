/**
 * Combate com comandos por gestos (Muay Thai): ciclo do jogo, câmara, desenho, barras, toque e teclado.
 * O ecrã à volta (React) é o GesturePlay.tsx; as regras são do GestureEngine.
 */
import { ARENA_FLOOR, ARENA_W, type ArenaResult, type ArenaWeapon, type Fighter, type SfxName } from "@/lib/fighter/arena/engine";
import type { ArenaAiProfile, ArenaFighterSetup } from "@/lib/fighter/arena/config";
import { aimAt, inScaleOf } from "@/lib/fighter/arena/body";
import { GestureEngine, type DefenseMove, type Drill, type GestureMove } from "@/lib/fighter/arena/gesture-engine";
import type { Stage } from "@/lib/fighter/arena/stages";
import { VectorAnimator } from "@/lib/fighter/arena/vector/animator";
import { bagRig, drawVectorBag, drawVectorFighter, drawVectorShadow, drawVectorStar, drawVectorTrail, vectorLook, type VectorLook } from "@/lib/fighter/arena/vector/draw";
import type { FighterLook } from "@/lib/fighter/pixel-fighter";
import { REPLAY_VECTOR, recordFrame, type Replay } from "./replay";

const H = 270;
const FONT = '"Avenir Next Condensed", Impact, "Roboto Condensed", sans-serif-condensed, sans-serif';
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export type Gesture = "tap" | "side" | "up" | "down" | "hold" | "defesa" | "esquiva" | "entrada" | "salto" | "baixar" | "especial";
/** A mão esquerda muda a família dos golpes; os gestos da direita são sempre os mesmos. */
type Family = "livre" | "guarda" | "ar" | "clinch";
type ClinchMove = "joelhada" | "derrubar";
export const MOVES: Record<Family, Partial<Record<Gesture, [GestureMove | ClinchMove, string]>>> = {
  livre: { tap: ["soco", "Soco"], side: ["chute", "Chute"], up: ["alto", "Chute alto"], down: ["rasteira", "Rasteira"], hold: ["giratorio", "Giratório"] },
  guarda: { tap: ["cotovelo", "Cotovelo"], side: ["joelho", "Joelho"], up: ["ascendente", "Cotovelo a subir"], down: ["agarrar", "Agarrar"], hold: ["giratorioCotovelo", "Cotovelo giratório"] },
  ar: { tap: ["soco", "Cotovelo voador"], side: ["chute", "Joelho voador"], up: ["alto", "Chute voador"] },
  clinch: { tap: ["joelhada", "Joelhada"], down: ["derrubar", "Derrubar"] },
};
const SIGNS: [Gesture, string, string][] = [["tap", "●", "J"], ["side", "→", "K"], ["up", "↑", "I"], ["down", "↓", "U"], ["hold", "◉", "O"]];
/** Defesas: gesto no telemóvel, tecla e nome. */
export const DEFENSES: { id: DefenseMove; sign: string; key: string; label: string }[] = [
  { id: "aparar", sign: "●", key: "S", label: "Aparar" }, { id: "bloqueio", sign: "◉", key: "S", label: "Braços" }, { id: "canela", sign: "◉↑", key: "X", label: "Canela" },
  { id: "esquiva", sign: "←", key: "A A", label: "Recuar" }, { id: "baixar", sign: "↓", key: "C", label: "Baixar" }, { id: "desvio", sign: "→", key: "D D", label: "Desviar" }, { id: "salto", sign: "↑", key: "W", label: "Saltar" },
];

export type LessonId = "atq" | "def";
type LessonGoal = GestureMove | DefenseMove | "voador" | "especial";
/** `side`: onde se põe o dedo (duo = os dois); `move`: o gesto que o dedo mostra. */
export type LessonStep = { goal: LessonGoal; side: "l" | "r" | "c" | "duo"; move: "tap" | "swipe" | "down" | "up" | "back" | "fwd" | "hold" | "holdup"; touch: string; keys: string; foe?: Drill };
/** Lições: aprende-se a fazer. Na defesa, só conta se resultar contra o golpe que vem. */
export const LESSONS: Record<LessonId, LessonStep[]> = {
  atq: [
    { goal: "soco", side: "r", move: "tap", touch: "Toca à direita: soco", keys: "J: soco" },
    { goal: "chute", side: "r", move: "swipe", touch: "Desliza: chute", keys: "K: chute" },
    { goal: "alto", side: "r", move: "up", touch: "Desliza para cima: chute alto", keys: "I: chute alto" },
    { goal: "rasteira", side: "r", move: "down", touch: "Desliza para baixo: rasteira", keys: "U: rasteira" },
    { goal: "giratorio", side: "r", move: "hold", touch: "Segura: giratório de braço", keys: "O: giratório de braço" },
    { goal: "cotovelo", side: "duo", move: "tap", touch: "Segura à esquerda e toca: cotovelo", keys: "Segura S e carrega J: cotovelo" },
    { goal: "joelho", side: "duo", move: "swipe", touch: "Segura à esquerda e desliza: joelho", keys: "Segura S e carrega K: joelho" },
    { goal: "agarrar", side: "duo", move: "down", touch: "Segura à esquerda e desliza para baixo: agarra", keys: "Segura S e carrega U: agarra" },
    { goal: "voador", side: "l", move: "up", touch: "Salta à esquerda e toca à direita no ar", keys: "W e logo J: golpe no ar" },
    { goal: "especial", side: "c", move: "tap", touch: "Energia cheia: toca no raio", keys: "Energia cheia: L" },
  ],
  def: [
    { goal: "bloqueio", side: "l", move: "hold", touch: "Segura à esquerda: bloqueia com os braços", keys: "Segura S: bloqueia com os braços", foe: { want: "kickR", force: "base" } },
    { goal: "canela", side: "l", move: "holdup", touch: "Segura e puxa para cima: levanta a canela", keys: "Segura X: levanta a canela", foe: { want: "kickR", force: "low" } },
    { goal: "aparar", side: "l", move: "tap", touch: "Toca quando o anel fica azul: apara o soco", keys: "S quando o anel fica azul: apara", foe: { want: "jab", force: "base" } },
    { goal: "esquiva", side: "l", move: "back", touch: "Desliza para trás: recua da joelhada", keys: "Duas vezes A: recua da joelhada", foe: { want: "kickF", force: "knee" } },
    { goal: "baixar", side: "l", move: "down", touch: "Desliza para baixo: passa por baixo", keys: "C: passa por baixo", foe: { want: "kickR", force: "high" } },
    { goal: "desvio", side: "l", move: "fwd", touch: "Desliza para a frente: desvia e entra", keys: "Duas vezes D: desvia e entra", foe: { want: "cross", force: "base" } },
    { goal: "salto", side: "l", move: "up", touch: "Desliza para cima: salta a rasteira", keys: "W: salta a rasteira", foe: { want: "sweep", dir: "forward" } },
  ],
};

export type Layout = "pc" | "wide" | "tall";
type Side = "p" | "c";
type Body = { look: VectorLook; flash: VectorLook; anim: VectorAnimator };
/** Aspeto do lutador já com o tamanho da ficha. */
export function bodyLook(look: FighterLook, flash = false): VectorLook {
  const l = vectorLook(look, flash), b = look.body;
  return b ? { ...l, scale: b.scale, wide: l.wide + b.wide, arm: l.arm * b.arm, leg: l.leg * b.leg } : l;
}

type Finger = { x: number; y: number; right: boolean; done: boolean; shin: boolean; family: Family; timer?: ReturnType<typeof setTimeout> };

export type GestureGameOpts = {
  root: HTMLElement;
  player: ArenaFighterSetup;
  opponent: ArenaFighterSetup & { ai: ArenaAiProfile };
  stage: Stage;
  /** Muda o ecrã: toque ou teclado, e o jogo deitado à mão (rodado 90°). */
  touch: boolean;
  lesson: LessonId | null;
  training: boolean;
  focus: ArenaWeapon | null;
  rage: boolean;
  replay: Replay;
  sfx: (n: SfxName) => void;
  onEnd: (r: ArenaResult) => void;
  /** Passo da lição (igual ao número de passos = acabou). */
  onStep: (n: number) => void;
  onPause: () => void;
  onFullscreen: () => void;
};

export class GestureGame {
  readonly engine: GestureEngine;
  layout: Layout = "pc";
  rotated = false;
  step = 0;
  private ctx: CanvasRenderingContext2D;
  private back = document.createElement("canvas");
  private body: Record<Side, Body>;
  private reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** Lista de golpes à vista, a que devia estar e desde quando. */
  private hint: { shown: Family; want: Family; since: number } = { shown: "livre", want: "livre", since: 0 };
  private camX = 240; private z = 0; private air = 0; private punch = 0; private freeze = 0; private hurt = 0;
  private hp: [number, number] = [100, 100]; private combo = 0; private comboT = 0;
  private seen = new WeakSet<object>();
  private raf = 0; private light = false; private slow = 0;
  private off: (() => void)[] = [];
  private fingers = new Map<number, Finger>();

  constructor(private o: GestureGameOpts) {
    this.ctx = this.el<HTMLCanvasElement>("canvas[data-view]").getContext("2d")!;
    this.back.width = ARENA_W; this.back.height = H;
    const practice = !!o.lesson;
    // Na lição, todos os golpes estão abertos e o adversário só faz o que a lição pede.
    this.engine = new GestureEngine(practice ? { ...o.player, techniques: undefined } : o.player, o.opponent, {
      message: (title, sub) => this.message(title, sub),
      buzz: (p) => this.buzz(p),
      sfx: o.sfx,
      end: o.onEnd,
    }, { training: o.training && !practice, focus: practice ? null : o.focus, rage: !practice && o.rage, advanced: true });
    const body = (s: Side, look: FighterLook): Body => ({ look: bodyLook(look), flash: bodyLook(look, true), anim: new VectorAnimator(s) });
    this.body = { p: body("p", o.player.look), c: body("c", o.opponent.look) };
    const e = this.engine;
    if (practice) { e.lesson = true; e.phase = "fight"; e.p.x = 195; e.c.x = 285; e.onDefense = (k) => this.did(k); this.goTo(0); }
    this.listen();
    this.measure();
    let last = performance.now(), acc = 0;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const gap = now - last; last = now;
      // Telemóvel lento: se os quadros não acompanham, desenha com metade da resolução.
      if (!this.light && gap < 200) { this.slow = Math.max(0, this.slow + (gap > 24 ? 1 : -1)); if (this.slow > 45) this.light = true; }
      acc += Math.min(100, gap);
      const n = Math.floor(acc / (1000 / 60)); acc -= n * (1000 / 60);
      if (!n) return;
      let frames = 0;
      for (let i = 0; i < n; i++) { if (this.freeze <= 0 && !e.paused && e.hitStop <= 0) frames++; this.tick(); }
      this.draw(frames, now);
    };
    this.raf = requestAnimationFrame(loop);
    this.draw(1, 0); this.face("p"); this.face("c");
  }

  dispose() { cancelAnimationFrame(this.raf); for (const f of this.fingers.values()) clearTimeout(f.timer); for (const f of this.off) f(); this.engine.onDefense = null; }

  private el<T extends HTMLElement = HTMLElement>(sel: string): T { return this.o.root.querySelector<T>(sel)!; }
  private buzz(p: number | number[]) { try { navigator.vibrate?.(p); } catch { /* opcional */ } }
  private message(title: string, sub: string) {
    const box = this.el("[data-msg]"), big = document.createElement("b"), small = document.createElement("span");
    big.textContent = title === "KO!" ? "" : title; small.textContent = sub;
    box.replaceChildren(...(title ? [big, small] : []));
  }

  /** Lê a forma do ecrã (ao abrir, ao rodar e ao mudar de tamanho). */
  measure() {
    const r = this.o.root, next: Layout = !this.o.touch ? "pc" : r.clientHeight > r.clientWidth ? "tall" : "wide";
    if (next === this.layout && this.z) return;
    this.layout = next; r.dataset.layout = next; this.z = 0; delete this.el("[data-hints]").dataset.c;
  }
  private face(side: Side) {
    const c = this.el<HTMLCanvasElement>(`[data-face=${side}]`).getContext("2d")!, v = this.body[side];
    if (side === "c" && this.engine.training) { c.fillStyle = "#b91c1c"; c.fillRect(26, 6, 44, 90); c.fillStyle = "#fde047"; c.fillRect(40, 38, 16, 16); return; }
    const h = v.anim.rig.head;
    c.setTransform(2.5, 0, 0, 2.5, 48 - h.x * 2.5, 50 - h.y * 2.5);
    drawVectorFighter(c, v.anim.rig, { ...v.look, scale: 1, aura: null }, this.engine[side].x, "calm", 0);
  }

  // ---------- lições
  private get plan() { return this.o.lesson ? LESSONS[this.o.lesson] : []; }
  goTo(n: number) {
    this.step = n;
    const l = this.plan[n];
    this.engine.setDrill(l?.foe ?? null);
    if (l?.goal === "especial") this.engine.p.sp = 100;
    this.o.onStep(n);
  }
  private did(k: LessonGoal) {
    const want = this.plan[this.step]?.goal;
    if (want && (want === k || (want === "bloqueio" && k === "aparar"))) this.goTo(this.step + 1);
  }

  // ---------- comandos
  private get family(): Family { const e = this.engine; return e.clinch ? "clinch" : e.airborne ? "ar" : e.guarding ? "guarda" : "livre"; }
  /** Um gesto (toque ou tecla) vira golpe. `slid`: veio de um toque que deslizou. */
  act(g: Gesture, slid = false) {
    const e = this.engine;
    if (e.paused) return;
    switch (g) {
      case "especial": if (e.ready) { e.press("special"); this.did("especial"); } return;
      case "salto": e.press("jump"); return;
      case "entrada": e.slip(); return;
      case "baixar": e.duck(); return;
      case "esquiva": e.dodgeBack(); return;
    }
    const f = this.family, k = MOVES[f][g]?.[0];
    if (!k) return;
    if (k === "joelhada") { e.press("jab"); return; }
    if (k === "derrubar") { e.drop(); return; }
    if (slid) e.upgrade(k); else e.strike(k);
    this.did(f === "ar" ? "voador" : k);
  }

  /** Ponto do ecrã em coordenadas do jogo (que pode estar rodado 90°). */
  private local(x: number, y: number) {
    const b = this.o.root.getBoundingClientRect();
    return this.rotated ? { x: y - b.top, y: b.right - x, w: b.height, h: b.width } : { x: x - b.left, y: y - b.top, w: b.width, h: b.height };
  }

  private listen() {
    const on = <T extends EventTarget, E extends Event>(t: T, type: string, f: (e: E) => void, opts?: AddEventListenerOptions) => {
      t.addEventListener(type, f as EventListener, opts); this.off.push(() => t.removeEventListener(type, f as EventListener, opts));
    };
    const e = this.engine, zone = this.el("[data-zone]"), live = this.fingers;
    const mark = (x: number, y: number, right: boolean, angle?: number) => {
      const d = document.createElement("div");
      d.dataset.mark = right ? "atk" : "def"; if (angle != null) { d.dataset.line = ""; d.style.setProperty("--a", `${angle}rad`); }
      d.style.left = `${x}px`; d.style.top = `${y}px`; zone.append(d); setTimeout(() => d.remove(), 420);
    };
    on(zone, "pointerdown", (ev: PointerEvent) => {
      ev.preventDefault();
      if (e.paused) return;
      try { zone.setPointerCapture(ev.pointerId); } catch { /* opcional */ }
      const p = this.local(ev.clientX, ev.clientY), right = p.x > p.w / 2;
      const t: Finger = { x: p.x, y: p.y, right, done: false, shin: false, family: this.family };
      live.set(ev.pointerId, t); mark(p.x, p.y, right);
      if (!right) { e.guardDown(); return; }
      // O golpe do toque sai logo; se o dedo deslizar, muda; se ficar, vira giratório.
      this.act("tap");
      t.timer = setTimeout(() => { if (!t.done && (t.family === "livre" || t.family === "guarda")) { t.done = true; this.act("hold", true); } }, 330);
    });
    on(zone, "pointermove", (ev: PointerEvent) => {
      const t = live.get(ev.pointerId);
      if (!t || t.done) return;
      const p = this.local(ev.clientX, ev.clientY), dx = p.x - t.x, dy = p.y - t.y, up = -dy > Math.abs(dx) * 1.2;
      if (Math.hypot(dx, dy) < clamp(Math.min(p.w, p.h) * 0.06, 16, 28)) { if (t.shin) { t.shin = false; e.shin(false); } return; }
      // Guarda já levantada: puxar para cima sobe a canela, voltar para baixo desce-a.
      if (!t.right && (t.shin || (up && e.guardAge >= 11))) {
        if (up !== t.shin) { t.shin = up; e.shin(up); if (up) mark(t.x, t.y, false, -Math.PI / 2); }
        return;
      }
      t.done = true; clearTimeout(t.timer); mark(t.x, t.y, t.right, Math.atan2(dy, dx));
      const vertical = Math.abs(dy) > Math.abs(dx) * 1.2;
      if (t.right) { this.act(vertical ? (dy < 0 ? "up" : "down") : "side", true); return; }
      e.guardCancel();
      this.act(vertical ? (dy < 0 ? "salto" : "baixar") : Math.sign(dx) === e.p.face ? "entrada" : "esquiva");
    });
    const end = (ev: PointerEvent) => {
      const t = live.get(ev.pointerId);
      if (!t) return;
      live.delete(ev.pointerId); clearTimeout(t.timer);
      if (!t.right && !t.done) e.guardUp();
    };
    on(zone, "pointerup", end); on(zone, "pointercancel", end);
    on(zone, "contextmenu", (ev) => ev.preventDefault());
    on(this.el("[data-special]"), "pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); this.act("especial"); });

    const DIRS: Record<string, "left" | "right" | "block"> = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowDown: "block", KeyS: "block" };
    const ACTS: Record<string, Gesture> = { KeyJ: "tap", KeyK: "side", KeyI: "up", KeyU: "down", KeyO: "hold", KeyC: "baixar", KeyL: "especial", ArrowUp: "salto", KeyW: "salto", Space: "salto" };
    on(window, "keydown", (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.code === "KeyP" || ev.code === "Escape") { if (!ev.repeat) this.o.onPause(); return; }
      if (ev.code === "KeyF") { if (!ev.repeat) this.o.onFullscreen(); return; }
      const act = ACTS[ev.code], dir = DIRS[ev.code];
      if (e.paused || !(act || dir || ev.code === "KeyX")) return;
      ev.preventDefault();
      if (ev.repeat) return;
      if (act) this.act(act);
      else if (ev.code === "KeyX") { e.guardDown(); e.shin(true); }
      else if (dir === "block") e.guardDown();
      else e.press(dir);
    });
    on(window, "keyup", (ev: KeyboardEvent) => {
      const k = ev.code === "KeyX" ? "block" : DIRS[ev.code];
      if (k === "block") e.guardUp(); else if (k) e.release(k);
    });
    on(window, "blur", () => { e.clearKeys(); e.guardCancel(); e.shin(false); });
    const ro = new ResizeObserver(() => this.measure());
    ro.observe(this.o.root); this.off.push(() => ro.disconnect());
  }

  // ---------- ciclo
  private tick() {
    const e = this.engine;
    if (e.paused) return;
    if (this.freeze > 0) { this.freeze--; return; }
    e.step();
    const { p, c } = e;
    // As faíscas saem à altura do corpo de quem leva.
    for (const f of e.fx) {
      if (this.seen.has(f) || (f.kind !== "star" && f.kind !== "spark")) continue;
      this.seen.add(f);
      const scale = this.body[Math.abs(f.x - p.x) < Math.abs(f.x - c.x) ? "p" : "c"].look.scale;
      f.y = ARENA_FLOOR - (ARENA_FLOOR - f.y) * scale;
    }
    if (e.lesson) {
      if (e.clinch) c.kneeT = 99; // na lição do clinch, o adversário não responde
      e.timer = 45 * 60; p.st = Math.max(35, p.st); p.hp = Math.max(20, Math.min(100, p.hp + 0.1));
      c.hp = Math.max(20, c.state === "idle" ? Math.min(100, c.hp + 0.5) : c.hp); c.st = 100;
    }
    // Impacto: o golpe que acerta congela a imagem um instante e a câmara dá um toque para a frente.
    const dealt = this.hp[1] - c.hp, taken = this.hp[0] - p.hp, top = Math.max(dealt, taken);
    if (dealt > 1) { this.combo++; this.comboT = 55; }
    if (top > 1) { if (!this.reduce && e.hitStop <= 0) { this.freeze = top > 8 ? 6 : 3; this.punch = top > 8 ? 1 : 0.5; } if (taken > 1) this.hurt = 1; }
    if (p.guard && p.guardT === 17 && !this.reduce) { this.freeze = 4; this.punch = 1.2; }
    if (this.comboT > 0 && --this.comboT === 0) this.combo = 0;
    this.hp = [p.hp, c.hp]; this.punch *= 0.86; this.hurt *= 0.92;
  }

  private draw(frames: number, now: number) {
    const { engine: e, ctx, body } = this, { p, c } = e, cv = ctx.canvas, tall = this.layout === "tall", taps = e.clinch?.taps;
    const k = this.light ? 1 : Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * k), h = Math.round(cv.clientHeight * k);
    if (!w || !h) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const b = this.back.getContext("2d")!;
    b.fillStyle = "#0b0812"; b.fillRect(0, 0, ARENA_W, H); b.imageSmoothingEnabled = false; this.o.stage.draw(b, e.frame);
    // Câmara: aproxima-se quando estão perto, abre quando se afastam ou saltam.
    const sp = body.p.look.scale, sc = body.c.look.scale, dist = Math.abs(p.x - c.x), floorY = h * (tall ? 0.585 : 0.9);
    const maxZ = (h * (tall ? 0.3 : 0.73)) / 150 / Math.max(1, sp, sc), wide = e.training ? 0.8 : 1;
    const want = clamp(w / (dist + (tall ? 130 : 200)), tall ? w / 420 : w / ARENA_W, maxZ * wide), ease = Math.min(1, 0.12 * frames);
    this.z = this.z ? this.z + (want - this.z) * ease : want;
    this.air += (Math.min(1, Math.max(p.h, c.h) / 60) - this.air) * Math.min(1, 0.25 * frames);
    const z = this.z * (1 + 0.07 * this.punch) * (1 - (tall ? 0.05 : 0.14) * this.air), half = Math.min(ARENA_W / 2, w / z / 2 - (tall ? 34 : 0)); // ao alto, a câmara passa um pouco das cordas para não cortar quem está encostado
    this.camX = clamp(this.camX + ((p.x + c.x) / 2 - this.camX) * (this.z === want ? 1 : ease), half, ARENA_W - half);
    const ox = w / 2 - this.camX * z, oy = floorY - ARENA_FLOOR * z + (tall ? 0 : this.air * h * 0.05);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#0d0a1d"; ctx.fillRect(0, 0, w, h);
    ctx.setTransform(z, 0, 0, z, ox, oy); ctx.imageSmoothingEnabled = false;
    if (e.shake > 0.5 && !this.reduce) ctx.translate((Math.random() - 0.5) * e.shake * 0.5, (Math.random() - 0.5) * e.shake * 0.4);
    // O cenário continua para lá dos seus limites: espelhado aos lados, esticado em cima e em baixo.
    const strip = () => {
      ctx.drawImage(this.back, 0, 0, ARENA_W, 2, 0, -900, ARENA_W, 900.5);
      ctx.drawImage(this.back, 0, H - 3, ARENA_W, 3, 0, H - 0.5, ARENA_W, 700);
      ctx.drawImage(this.back, 0, 0);
    };
    if (ox > 0 || ox + ARENA_W * z < w - 1) for (const x of [0, ARENA_W * 2]) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); strip(); ctx.restore(); }
    strip();
    // Luz: o fundo escurece e um foco cai sobre os dois.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const mx = ((p.x + c.x) / 2) * z + ox, my = floorY - 75 * z, g = ctx.createRadialGradient(mx, my, 40 * z, mx, my, Math.max(w, h) * (tall ? 0.5 : 0.56));
    g.addColorStop(0, "#fff3d01c"); g.addColorStop(0.35, "#0b081430"); g.addColorStop(1, "#080610e0"); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Topo mais escuro, para as barras de vida se lerem em cenários claros.
    const top = ctx.createLinearGradient(0, 0, 0, h * 0.24); top.addColorStop(0, "#080610b8"); top.addColorStop(1, "#08061000"); ctx.fillStyle = top; ctx.fillRect(0, 0, w, h * 0.24);
    ctx.setTransform(z, 0, 0, z, ox, oy); ctx.imageSmoothingEnabled = true;

    const bag = e.training ? bagRig(c.x, c.face) : null;
    if (frames) {
      const foe = inScaleOf(bag ?? body.c.anim.rig, c.x, bag ? 1 : sc, p.x, sp), mine = inScaleOf(body.p.anim.rig, p.x, sp, c.x, sc);
      body.p.anim.update(p, c, foe, frames, !taps || taps.p >= taps.c);
      if (!bag) body.c.anim.update(c, p, mine, frames, !taps || taps.c > taps.p);
      if (Math.abs(sp / sc - 1) > 0.03 && !bag) { aimAt(body.p.anim.rig, p, foe); aimAt(body.c.anim.rig, c, mine); }
    }
    if (bag) drawVectorBag(ctx, c.x, ARENA_FLOOR, clamp(e.bag.a, -0.42, 0.42), c.flash > 0);
    const sized = (f: Fighter, paint: () => void) => { const s = body[f.side].look.scale; ctx.save(); ctx.translate(f.x, 0); ctx.scale(s, s); ctx.translate(-f.x, 0); paint(); ctx.restore(); };
    ctx.save(); ctx.translate(0, ARENA_FLOOR);
    const shown = bag ? [p] : [p, c], onTop = (f: Fighter) => Number(f.state === "attack" || f.state === "catch" || body[f.side].anim.holding);
    for (const f of shown) sized(f, () => drawVectorShadow(ctx, body[f.side].anim.rig, f.h));
    for (const f of shown.sort((a, q) => onTop(a) - onTop(q))) {
      const v = body[f.side];
      sized(f, () => drawVectorTrail(ctx, v.anim.trail));
      drawVectorFighter(ctx, v.anim.rig, f.flash > 0 ? v.flash : e.raging && f === c && f.state !== "ko" ? { ...v.look, aura: "#ef4444" } : v.look, f.x, f.state === "ko" ? "ko" : f.state === "hit" || f.state === "down" ? "hurt" : "calm", e.frame);
    }
    if (!bag) this.warn(dist, sc);
    ctx.restore();

    for (const f of e.fx) {
      if (f.kind === "spark" || f.kind === "confetti") { ctx.fillStyle = f.color; ctx.fillRect(f.x, f.y, 3, 3); }
      else if (f.kind === "star") drawVectorStar(ctx, f.x, f.y, f.t / 12, f.big);
      else if (e.training || !/^-?\d/.test(f.text)) this.text(f.text, f.x, f.y - f.t * 0.4, f.color, f.size);
    }
    if (e.training && e.phase === "fight") this.text(`GOLPES ${e.bag.hits} · MAIOR ${e.bag.best}`, this.camX, 66, "#fde047", 11);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (e.flashT > 0) { ctx.fillStyle = `rgba(255,255,255,${e.flashT / 11})`; ctx.fillRect(0, 0, w, h); }
    if (e.phase === "victory") {
      if (e.wins.p === 2) { const s = ctx.createRadialGradient(w / 2, h * 0.25, 10, w / 2, h * 0.25, Math.max(w, h) * 0.6); s.addColorStop(0, "rgba(253,224,71,.3)"); s.addColorStop(1, "rgba(253,224,71,0)"); ctx.fillStyle = s; }
      else ctx.fillStyle = `rgba(25,0,0,${Math.min(0.55, e.t / 120)})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (e.phase === "ko" && e.koType === "KO!" && e.t < 110) {
      const size = Math.min(w, h) * (e.t < 4 ? 0.36 : 0.28);
      ctx.font = `500 ${size}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineWidth = size * 0.12; ctx.strokeStyle = "#140c1c";
      ctx.fillStyle = Math.floor(e.t / 6) % 2 && !this.reduce ? "#ff3a3a" : "#ffd84a"; const y = h * (tall ? 0.25 : 0.38);
      ctx.strokeText("K.O.", w / 2, y); ctx.fillText("K.O.", w / 2, y); ctx.textBaseline = "alphabetic";
    }
    if (!e.lesson && !e.training) this.record(now, w, h, floorY);
    if (this.hurt > 0.05) { const r = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.62); r.addColorStop(0, "#dc262600"); r.addColorStop(1, `rgba(220,38,38,${0.55 * this.hurt})`); ctx.fillStyle = r; ctx.fillRect(0, 0, w, h); }
    this.hud();
  }

  /** Aviso: o anel fecha sobre o adversário (azul = defesa perfeita), com o gesto que melhor responde. */
  private warn(dist: number, sc: number) {
    const { engine: e, ctx } = this, { p, c } = e, m = c.move, left = m ? m.s + 1 - c.t : 0;
    if (e.phase !== "fight" || c.state !== "attack" || !m || c.hitDone || left <= 0 || dist > m.reach + 12) return;
    const head = this.body.c.anim.rig.head, now = left <= e.perfectFrames(p), x = c.x + (head.x - c.x) * sc, y = head.y * sc;
    ctx.lineWidth = 4; ctx.strokeStyle = now ? "#7dd3fc" : "#fde047"; ctx.beginPath(); ctx.arc(x, y, 20 + left * 1.6, 0, 7); ctx.stroke();
    const step = this.plan[this.step], best = step?.foe ? step.goal : e.answer(m), d = DEFENSES.find((q) => q.id === best);
    if (!d) return;
    const back = p.face === -1, sign = this.layout === "pc" ? d.key : back && d.sign === "←" ? "→" : back && d.sign === "→" ? "←" : d.sign;
    const cy = y - 6, cx = clamp(x - c.face * (44 + left * 1.2), 18, ARENA_W - 18);
    ctx.fillStyle = now ? "#0c4a6e" : "#1a1300e6"; ctx.beginPath(); ctx.arc(cx, cy, 15, 0, 7); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = `700 ${sign.length > 1 ? 12 : 19}px system-ui,sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(sign, cx, cy + 1); ctx.textBaseline = "alphabetic";
  }

  private text(s: string, x: number, y: number, color: string, size: number) {
    const c = this.ctx;
    c.font = `500 ${size * 1.2}px ${FONT}`; c.textAlign = "center"; c.lineJoin = "round"; c.lineWidth = 4; c.strokeStyle = "#0b0808"; c.strokeText(s, x, y); c.fillStyle = color; c.fillText(s, x, y);
  }

  /** Imagens para o vídeo do KO, sempre em 16:9 (na vertical, a luta ao centro e o fundo escurecido aos lados). */
  private record(now: number, w: number, h: number, floorY: number) {
    const rp = this.o.replay, e = this.engine, W = ARENA_W * REPLAY_VECTOR, V = H * REPLAY_VECTOR, src = this.ctx.canvas;
    if (e.phase !== "intro") recordFrame(rp, now, W, V, (c) => {
      const sh = this.layout === "tall" ? h * 0.42 : Math.min(h, (w * V) / W), sy = this.layout === "tall" ? Math.max(0, floorY + h * 0.03 - sh) : (h - sh) / 2;
      const dw = Math.min(W, (w * V) / sh);
      if (dw < W) { c.drawImage(src, 0, sy, w, sh, 0, 0, W, V); c.fillStyle = "#05060acc"; c.fillRect(0, 0, W, V); }
      const sw = Math.min(w, (sh * W) / V);
      c.drawImage(src, (w - sw) / 2, sy, sw, sh, (W - dw) / 2, 0, dw, V);
    });
    if (e.phase === "ko" && e.t >= 50 && e.wins.p === 2 && e.c.state === "ko") rp.frozen = true;
  }

  private bars: Record<string, HTMLElement> = {};
  private bar(id: string) { return (this.bars[id] ??= this.el(`[data-${id}]`)); }
  private hud() {
    const e = this.engine;
    for (const f of [e.p, e.c]) {
      this.bar(`hp=${f.side}`).style.width = `${f.hp}%`; this.bar(`lag=${f.side}`).style.width = `${f.hpLag}%`; this.bar(`st=${f.side}`).style.width = `${f.st}%`;
      const dots = this.bar(`wins=${f.side}`).children;
      for (let i = 0; i < dots.length; i++) dots[i].toggleAttribute("data-on", i < e.wins[f.side]);
    }
    const time = this.bar("time"), left = e.lesson || e.training ? "∞" : String(Math.max(0, Math.ceil(e.timer / 60)));
    if (time.textContent !== left) time.textContent = left;
    const sp = this.bar("special");
    sp.style.setProperty("--p", String(clamp(e.p.sp / (e.p.moves.special.cost ?? 50), 0, 1))); sp.toggleAttribute("data-on", e.ready);
    // O que cada gesto da direita faz neste momento.
    // Ao alto a lista está sempre à vista: não muda nos saltos, tem sempre as mesmas linhas e só troca quando o
    // estado dura (um toque rápido na defesa não a faz piscar).
    const tall = this.layout === "tall", now = performance.now(), want = tall && this.family === "ar" ? "livre" : this.family;
    if (want !== this.hint.want) this.hint = { ...this.hint, want, since: now };
    if (want !== this.hint.shown && (!tall || now - this.hint.since > 250)) this.hint.shown = want;
    const hints = this.bar("hints"), f = this.hint.shown, id = `${f}${e.p.face}`;
    if (hints.dataset.c !== id) {
      hints.dataset.c = id; hints.dataset.family = f;
      hints.replaceChildren(...SIGNS.filter(([g]) => tall || MOVES[f][g]).flatMap(([g, sign, key]) => {
        const i = document.createElement("i"), s = document.createElement("span");
        const name = MOVES[f][g]?.[1];
        i.textContent = !name ? "\u00a0" : this.layout === "pc" ? key : g === "side" && e.p.face === -1 ? "←" : sign; s.textContent = name ?? "\u00a0";
        return [i, s];
      }));
    }
    const combo = this.bar("combo"), n = this.combo > 1 ? String(this.combo) : "";
    combo.toggleAttribute("data-on", !!n);
    if (n && combo.firstElementChild!.textContent !== n) combo.firstElementChild!.textContent = n;
  }
}
