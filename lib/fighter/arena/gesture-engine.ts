/**
 * Motor da Arena com os comandos por gestos (Muay Thai): cada gesto pede um golpe exato, o lutador entra
 * sozinho até à distância certa e há sete defesas. As regras de base são as do ArenaEngine.
 */
import type { ArenaMoveName } from "./config";
import { ARENA_W, ArenaEngine, type ArenaInput, type Fighter, type MoveDef, type MoveForce } from "./engine";
import { COUNTER_FRAMES, type DodgeKind, type MoveDir } from "./story-moves";

export type GestureMove = "soco" | "chute" | "alto" | "rasteira" | "cotovelo" | "joelho" | "ascendente" | "agarrar" | "giratorio" | "giratorioCotovelo";
export type DefenseMove = "aparar" | "bloqueio" | "canela" | "esquiva" | "baixar" | "desvio" | "salto";
/** Golpe que o adversário repete na lição de defesa. */
export type Drill = { want: ArenaMoveName; force?: MoveForce; dir?: MoveDir };

/** Distância a que cada golpe acerta (os outros são golpes de perto). */
const RANGE: Partial<Record<GestureMove, number>> = { soco: 56, chute: 62, alto: 64, giratorio: 58, rasteira: 45 };
const CLOSE = 45;
/** Dois toques na mesma direção até aqui (quadros) = arranque ou esquiva. */
const DOUBLE_TAP = 17;
/** Largar a guarda antes disto = aparar. */
const PARRY_TAP = 13;
/** Quadros que o adversário arma a mais, para dar tempo de escolher a defesa (o aprendiz avisa mais do que o mestre). */
const TELL = { min: 5, base: 14, easy: 5 };
const DRILL_WINDUP = 30;

export class GestureEngine extends ArenaEngine {
  /** Lição: o adversário só faz o golpe de `drill` (null = fica parado). */
  lesson = false;
  onDefense: ((k: DefenseMove) => void) | null = null;
  private drill: (Drill & { cd: number }) | null = null;
  private dash: { n: number; v: number } | null = null;
  private later: { kind: GestureMove; n: number } | null = null;
  private seq: { n: number; t: number; kind: GestureMove | "" } = { n: 0, t: -999, kind: "" };
  private before = this.seq;
  private lastDir: { k: "left" | "right"; t: number } | null = null;
  /** Guarda que se larga sozinha neste quadro (toque curto = aparar). */
  private until = 0;
  private downAt = 0;
  private shinAt = -99;

  get airborne() { return this.p.h > 0 || (this.jumpBuf != null && this.frame - this.jumpBuf <= 8); }
  get guarding() { return !!this.keys.block && !this.until; }
  get ready() { return this.p.sp >= (this.p.moves.special.cost ?? 100); }
  private get dist() { return Math.abs(this.c.x - this.p.x); }

  setDrill(d: Drill | null) { this.drill = d ? { ...d, cd: 40 } : null; }

  // ---------- entrada
  press(k: ArenaMoveName | "left" | "right" | "block" | "jump") {
    if (k === "left" || k === "right") {
      this.keys[k] = true;
      const twice = this.lastDir?.k === k && this.frame - this.lastDir.t <= DOUBLE_TAP;
      this.lastDir = twice ? null : { k, t: this.frame };
      if (twice) { if ((k === "right" ? 1 : -1) === this.p.face) this.slip(); else this.dodgeBack(); }
      return;
    }
    super.press(k);
    if (k !== "block" && k !== "jump" && this.buf) { this.buf.dir = null; this.buf.born = this.frame; }
  }
  /** Pede um golpe exato: o gesto escolhe a arma, não a distância. */
  private req(name: ArenaMoveName, force?: MoveForce, dir: MoveDir = null) { this.buf = { name, t: this.frame, dir, force, born: this.frame }; }

  /** O golpe em si. As sequências saem sozinhas; o remate só sai se os golpes de antes acertaram. */
  private run(kind: GestureMove) {
    const p = this.p, s = this.seq, fresh = this.frame - s.t > 50, prev = fresh ? "" : s.kind;
    this.before = s;
    if (this.airborne) { this.req(kind === "alto" || kind === "ascendente" ? "kickR" : kind === "chute" || kind === "joelho" ? "kickF" : "jab"); return; }
    const n = fresh || prev !== kind ? 0 : s.n + 1, last = n % 3 === 2 && p.combo >= 2, second = n % 3 === 1;
    this.seq = { n, t: this.frame, kind };
    switch (kind) {
      case "soco": if (last) this.req("cross", "hook"); else this.req(second ? "cross" : "jab", "base"); break;
      case "cotovelo": if (last) this.req("cross", "spinElbow"); else if (second) this.req("cross", "upElbow"); else this.req(prev === "soco" ? "cross" : "jab", "elbow"); break;
      case "chute": if (last) this.req("kickR", "high"); else if (this.dist < 52) this.req("kickR", "low"); else if (prev === "soco" || n > 0) this.req("kickR", "base"); else this.req("kickF", "teep"); break;
      case "alto": this.req("kickR", "high"); break;
      case "ascendente": this.req("cross", "upElbow"); break;
      case "joelho": this.req("kickF", "knee"); break;
      case "giratorio": this.req("jab", "backfist"); break;
      case "giratorioCotovelo": this.req("cross", "spinElbow"); break;
      case "rasteira": this.req("sweep", undefined, "forward"); break;
      case "agarrar": this.req("sweep"); break;
    }
  }
  /** Atacar: de longe, o lutador entra sozinho até à distância da arma que o gesto pediu. */
  strike(kind: GestureMove) {
    const p = this.p, need = this.dist - (RANGE[kind] ?? CLOSE);
    if (this.phase === "fight" && need > 4 && this.canAct(p) && !p.exhausted && !this.airborne) {
      const go = Math.min(need, 95), n = go > 45 ? 8 : 5, grab = kind === "agarrar";
      this.dash = { n, v: (go / n) * p.face };
      if (go > (grab ? 12 : 45)) { this.later = { kind, n: grab || kind === "rasteira" ? n + 1 : 5 }; return; }
    }
    this.run(kind);
  }
  /** O dedo deslizou depois de tocar: o golpe do toque, se ainda não bateu, passa ao golpe do gesto. */
  upgrade(kind: GestureMove) {
    const p = this.p, m = p.move;
    if (this.later) { this.later = this.dash = null; this.strike(kind); return; }
    if (this.buf) this.buf = null;
    else if (p.state === "attack" && m && !p.hitDone && p.t <= 12) {
      p.st = Math.min(100, p.st + m.st); p.stats.thrown--; p.move = null;
      if (m.air) { p.state = "air"; p.airUsed = false; } else p.state = "idle";
    }
    this.seq = this.before;
    this.strike(kind);
  }
  /** No clinch: derruba, se estiver a ganhar a disputa. */
  drop() {
    const c = this.clinch;
    if (!c) return;
    if (c.t > 25 && c.taps.p >= 2 && c.taps.p > c.taps.c) c.t = 150;
    else this.float(this.p.x, 122, "mais joelhadas!", "#94a3b8", 9);
  }

  // ---------- defesas
  /** Levantar a guarda. Largar logo = aparar; ficar = bloquear. */
  guardDown() { this.until = 0; this.p.shinUp = false; this.downAt = this.frame; super.press("block"); }
  guardUp() {
    this.p.shinUp = false;
    if (this.keys.block && this.frame - this.downAt < PARRY_TAP) { this.until = this.downAt + PARRY_TAP + 1; this.p.parryT = 12; }
    else this.release("block");
  }
  /** O gesto afinal era outro: larga já a guarda. */
  guardCancel() { this.until = 0; this.release("block"); }
  /** Quadros desde que a guarda subiu. */
  get guardAge() { return this.frame - this.downAt; }
  /** Com a guarda levantada, a perna da frente sobe ou desce. */
  shin(on: boolean) {
    const p = this.p;
    if (!!p.shinUp === on) return;
    p.shinUp = on;
    if (!on) return;
    if (this.frame - this.shinAt > 24) p.blockAt = this.frame;
    this.shinAt = this.frame;
  }
  /** Desvio: roda o corpo por fora do golpe direto e entra. De longe é só a entrada. */
  slip() {
    const p = this.p;
    if (this.phase !== "fight" || !this.canAct(p) || p.exhausted || p.h > 0) return;
    if (this.dist > 105) {
      if (p.st < 5) return;
      p.st -= 4; this.dash = { n: 9, v: 5.2 * p.face }; this.hooks.sfx?.("whoosh");
    } else if (this.startDodge(p, "duck")) {
      p.slip = true; this.dash = { n: 10, v: (Math.max(0, Math.min(40, this.dist - 44)) / 10) * p.face };
    }
  }
  dodgeBack() {
    const p = this.p;
    if (this.phase === "fight" && this.canAct(p) && !p.exhausted && p.h === 0 && this.startDodge(p, "back")) this.dash = { n: 10, v: -2.6 * p.face };
  }
  duck() { if (this.phase === "fight" && this.canAct(this.p) && this.p.h === 0) this.startDodge(this.p, "duck"); }

  /** Defesa que melhor responde a um golpe. */
  answer(m: MoveDef): DefenseMove {
    if (m.sweep) return "salto";
    if (m.air) return "baixar";
    if ((m.pose === "jab" || m.pose === "cross") && !m.spin) return "aparar";
    if (m.pose === "teep") return "desvio";
    if (m.pose === "knee") return "esquiva";
    return m.hy >= 190 ? "canela" : m.hy <= 132 ? "baixar" : "bloqueio";
  }

  // ---------- regras
  protected startDodge(f: Fighter, kind: DodgeKind) { f.slip = false; return super.startDodge(f, kind); }

  protected startMove(f: Fighter, name: ArenaMoveName, dir: MoveDir = null) {
    const ok = super.startMove(f, name, dir);
    // O adversário arma mais o golpe: dá tempo de o ler e escolher a defesa.
    if (ok && f === this.c && f.state === "attack" && f.move) {
      const m = f.move;
      f.move = this.drill ? { ...m, s: DRILL_WINDUP, dmg: 2 } : { ...m, s: m.counter ? m.s + TELL.min : Math.max(m.s + TELL.min, TELL.base + Math.round((1 - this.skill) * TELL.easy)) };
    }
    return ok;
  }

  protected resolveHit(a: Fighter, d: Fighter) {
    const m = a.move;
    if (!m || d !== this.p) { super.resolveHit(a, d); return; }
    const near = Math.abs(d.x - a.x) <= m.reach;
    const defended = (k: DefenseMove, text: string) => {
      a.hitDone = true; a.combo = 0; d.counterT = COUNTER_FRAMES; d.stats.blocked++;
      this.float(d.x, 100, text, "#7dd3fc", 12); this.hooks.sfx?.("perfect"); this.onDefense?.(k);
    };
    if (m.sweep && d.h > 0) { if (near) defended("salto", "POR CIMA!"); else a.hitDone = true; return; }
    if (d.state === "dodge" && d.slip) {
      if (near && d.t >= 2 && d.t <= 19 && !m.spin && ["jab", "cross", "teep", "kickF"].includes(m.pose)) { defended("desvio", "DESVIOU!"); return; }
      if (near) { d.state = "idle"; d.slip = false; this.dash = null; }
    }
    // Os braços guardam a cabeça e o corpo; as pernas só se guardam com a canela, que também para o chute ao corpo.
    const low = m.hy >= 190 && !m.sweep, kick = /^kick|teep/.test(m.pose), up = !!d.shinUp, legs = low || (kick && m.hy >= 150);
    if (d.state === "block" && !m.sweep && near && (up ? !legs : low)) {
      d.state = "idle"; d.shinUp = false; this.float(d.x, 122, up ? "BRAÇOS EM BAIXO!" : "PERNA ABERTA!", "#fca5a5", 9);
    }
    const held = d.state === "block", hp = d.hp, old = new Set(this.fx);
    super.resolveHit(a, d);
    if (held && up && near && a.hitDone && !m.sweep) { // canela contra canela dói a quem chuta
      if (a.state !== "hit") { d.hp = Math.max(d.hp, hp - 0.5); a.hp = Math.max(1, a.hp - 2); a.flash = 4; } else d.guard = "shin";
    }
    for (const f of this.fx) {
      if (old.has(f) || f.kind !== "text") continue;
      if (f.text === "ESQUIVA!") { const back = d.dodge === "back"; f.text = back ? "RECUOU!" : "POR BAIXO!"; this.onDefense?.(back ? "esquiva" : "baixar"); }
      else if (f.text === "DEF") { f.text = up ? "CANELA!" : kick ? "BRAÇOS!" : "BLOQUEIO"; f.size = 12; this.onDefense?.(up ? "canela" : "bloqueio"); }
      else if (f.text === "PERFEITO!" || f.text === "CANELA!") { f.text = up ? "CANELA PERFEITA!" : "APAROU!"; this.onDefense?.(up ? "canela" : "aparar"); }
    }
  }

  /** Lição de defesa: o adversário aproxima-se e repete devagar o golpe. */
  protected cpuInput(): ArenaInput {
    if (!this.lesson) return super.cpuInput();
    const c = this.c, p = this.p, D = this.drill;
    if (!D || (c.state !== "idle" && c.state !== "walk")) return {};
    if (this.dist > 58 && p.state !== "dodge") return c.face === 1 ? { right: true } : { left: true };
    if (--D.cd > 0 || !["idle", "walk", "block"].includes(p.state)) return {};
    D.cd = 75; this.ai.force = D.force;
    return { want: D.want, dir: D.dir ?? null };
  }

  protected playerInput() {
    // O golpe pedido a meio de outro fica guardado até o primeiro acabar.
    const b = this.buf;
    if (b && ["attack", "hit", "dodge"].includes(this.p.state) && this.frame - (b.born ?? b.t) < 50) b.t = this.frame;
    return super.playerInput();
  }

  protected updateFighter(f: Fighter, o: Fighter, input: ArenaInput) {
    super.updateFighter(f, o, input);
    // O salto leva o lutador até ao adversário.
    if (f === this.p && f.h > 0 && (f.state === "air" || (f.state === "attack" && f.move?.air))) f.vx = f.face * Math.max(0, Math.min(3.6, (Math.abs(o.x - f.x) - 46) * 0.12));
    let dx = f.state === "walk" ? f.vx * 0.3 : 0;
    if (f === this.p && this.dash) {
      if (["idle", "walk", "dodge", "attack"].includes(f.state) && this.dash.n-- > 0) dx += this.dash.v; else this.dash = null;
    }
    if (dx) f.x = Math.max(34, Math.min(ARENA_W - 34, f.x + dx));
  }

  step() {
    if (!this.paused && this.hitStop <= 0) {
      if (this.p.parryT) this.p.parryT--;
      if (this.until && this.frame >= this.until) { this.until = 0; this.release("block"); }
      if (this.later && --this.later.n <= 0) { const k = this.later.kind; this.later = null; this.run(k); }
    }
    super.step();
  }
}
