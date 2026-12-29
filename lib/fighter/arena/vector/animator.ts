/**
 * Movimento do boneco em vetor: lê o estado do motor (sem o alterar) e dá a pose de cada quadro.
 * O golpe chega ao ponto de impacto no mesmo quadro em que o motor o resolve.
 */
import { ARENA_W, type Fighter, type MoveDef } from "../engine";
import { CATCH_FRAMES } from "../story-moves";
import { GUARD, POSE_KEYS, VPOSES, solve, strikePoint, targetPoint, type Anchor, type Pose, type Pt, type Rig, type Striker, type Target, type VPoseName } from "./rig";

type Strike = { wind: VPoseName; hit: VPoseName; anchor: Anchor; pt: Striker; target: Target; /** Pontapés: recolhem a perna antes de voltar à guarda. */ recoil?: boolean; react: VPoseName; /** Giratório: pose a meio da volta. */ turn?: VPoseName };

/** Golpe do motor (pela animação própria ou, sem ela, pela pose) → golpe do boneco. */
export const STRIKES: Record<string, Strike> = {
  jab: { wind: "jab0", hit: "jab", anchor: "B", pt: "hF", target: "head", react: "hitHead" },
  cross: { wind: "dir0", hit: "dir", anchor: "F", pt: "hB", target: "head", react: "hitHigh" },
  hook: { wind: "hook0", hit: "hook", anchor: "F", pt: "hF", target: "head", react: "hitHigh" },
  upper: { wind: "upper0", hit: "upper", anchor: "F", pt: "hB", target: "chin", react: "hitUp" },
  elbow: { wind: "elbow0", hit: "elbow", anchor: "F", pt: "eB", target: "head", react: "hitHigh" },
  upElbow: { wind: "upElbow0", hit: "upElbow", anchor: "F", pt: "eB", target: "chin", react: "hitUp" },
  backfist: { wind: "spin0", turn: "spinArm", hit: "backfist", anchor: "F", pt: "hB", target: "head", react: "hitHigh" },
  spinElbow: { wind: "spin0", turn: "spinArm", hit: "spinElbow", anchor: "F", pt: "eB", target: "head", react: "hitHigh" },
  spinBody: { wind: "spin0", turn: "spinLeg", hit: "spinBody", anchor: "F", pt: "aB", target: "body", react: "hitTeep" },
  spinHead: { wind: "spin0", turn: "spinLeg", hit: "spinHead", anchor: "F", pt: "aB", target: "head", react: "hitHigh" },
  kickF: { wind: "front0", hit: "front", anchor: "B", pt: "shinF", target: "thigh", recoil: true, react: "hitLeg" },
  kickLow: { wind: "low0", hit: "low", anchor: "F", pt: "shinB", target: "thigh", recoil: true, react: "hitLeg" },
  kickMid: { wind: "high0", hit: "mid", anchor: "F", pt: "shinB", target: "body", recoil: true, react: "hitBody" },
  kickHigh: { wind: "high0", hit: "high", anchor: "F", pt: "aB", target: "head", recoil: true, react: "hitHigh" },
  teep: { wind: "teep0", hit: "teep", anchor: "B", pt: "aF", target: "body", recoil: true, react: "hitTeep" },
  knee: { wind: "knee0", hit: "knee", anchor: "F", pt: "kB", target: "body", recoil: true, react: "hitBody" },
  sweep: { wind: "sweep0", hit: "sweep", anchor: "F", pt: "aB", target: "ankle", react: "fly" },
  jumpKnee: { wind: "jump", hit: "jumpKnee", anchor: "H", pt: "kB", target: "head", react: "hitHigh" },
  jumpElbow: { wind: "jump", hit: "jumpElbow", anchor: "H", pt: "eB", target: "head", react: "hitHigh" },
  jumpKick: { wind: "jump", hit: "jumpKick", anchor: "H", pt: "aF", target: "body", react: "hitTeep" },
};
Object.assign(STRIKES, {
  grip: { wind: "grip0", hit: "grip", anchor: "B", pt: "hF", target: "chin", react: "pulled" },
  push: { wind: "push0", hit: "push", anchor: "B", pt: "hF", target: "body", react: "hitTeep" },
  shoot: { wind: "shoot0", hit: "shoot", anchor: "B", pt: "hF", target: "thigh", react: "fly" },
  throw: { wind: "throw0", hit: "throw", anchor: "F", pt: "hF", target: "body", react: "fly" },
} satisfies Record<string, Strike>);
/**
 * Finalizações, com o adversário já no chão: onde se prende (`grab`) e se é do lado da cabeça dele (`far`).
 * O golpe em falso (adversário de pé) é uma entrada às pernas.
 */
const SUBMITS: Record<string, { pose: VPoseName; grab: "aF" | "hF" | "head"; far?: boolean }> = {
  footlock: { pose: "footlock", grab: "aF" },
  armbar: { pose: "armbar", grab: "hF", far: true },
  mount: { pose: "mount", grab: "head" },
};
const strikeOf = (m: MoveDef): Strike => STRIKES[m.anim ?? m.pose] ?? (m.submission ? STRIKES.shoot : STRIKES.cross);

const easeIn = (t: number) => t * t;
const easeOut = (t: number) => 1 - (1 - t) ** 2;
const easeInOut = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function blend(a: Pose, b: Pose, t: number): Pose {
  const o = {} as Pose;
  for (const k of POSE_KEYS) o[k] = a[k] + (b[k] - a[k]) * t;
  return o;
}
// Defesas do Muay Thai (comandos por gestos).
/** Desvio: o corpo roda e entra por fora do golpe. */
const SLIP: Pose = { ...GUARD, lean: 27, head: -16, tw: 0.65, uF: 74, fF: 162, uB: 58, fB: 166, tF: 60, sF: -26, ftF: 84, tB: -8, sB: -64, ftB: 42 };
/** Bloqueio ao corpo: cotovelos em baixo. */
const BODY: Pose = { ...GUARD, lean: -3, head: 12, tw: 0.35, uF: 34, fF: 158, uB: 52, fB: 172, tF: 30, sF: -8, tB: -12, sB: -40 };
/** Contra o chute alto: os dois antebraços ao alto. */
const ARMS: Pose = { ...GUARD, lean: -8, head: 14, tw: 0.3, uF: 104, fF: 178, uB: 96, fB: 184, tF: 28, sF: -2 };
/** Canela: joelho bem alto, perna na vertical, guarda fechada. */
const SHIN: Pose = { ...GUARD, lean: -9, head: 12, uF: 62, fF: 160, uB: 56, fB: 166, tF: 116, sF: 4, ftF: 42, tB: 2, sB: -8, ftB: 86 };
/** Pose da defesa conforme o golpe que vem (null = a de sempre). */
function defensePose(f: Fighter, o: Fighter): Pose | null {
  if (f.state === "dodge" && f.slip) return f.t < 16 ? SLIP : GUARD;
  if ((f.shinUp && f.state === "block") || (f.guard === "shin" && f.guardT > 0 && (f.state === "block" || f.state === "idle" || f.state === "walk"))) return SHIN;
  if (f.guard) return null;
  if (f.parryT && (f.state === "idle" || f.state === "walk" || f.state === "block")) return VPOSES.parry;
  const m = f.state === "block" && o.state === "attack" ? o.move : null;
  if (!m) return null;
  if (m.hy >= 190) return f.side === "c" ? SHIN : null;
  return m.hy >= 140 ? BODY : m.pose === "kickHigh" ? ARMS : null;
}

/** Quanto o boneco se pode chegar (ou afastar) para o golpe bater mesmo no alvo. */
const MAX_REACH = 34;
/** Distância mínima no desenho: o motor deixa-os chegar a 40, o que tapava a guarda dos dois. */
const MIN_GAP = 70;

export class VectorAnimator {
  pose: Pose = { ...GUARD };
  rig: Rig = solve(GUARD, 0, 1, "H");
  /** Rasto do golpe (os últimos pontos de quem bate). */
  trail: Pt[] = [];
  private from: Pose = this.pose;
  private fighter: Fighter | null = null;
  private key = "";
  private lastT = 0;
  private anchor: Anchor = "H";
  private off = 0;
  /** Passo para o golpe bater no alvo: o que falta e o que já andou. */
  private reach = 0;
  private step = 0;
  /** Afastamento só visual quando estão muito perto. */
  private spread = 0;
  /** Quem cai junto à parede desliza para dentro, para se ver a cabeça. */
  private wall = 0;
  private react: VPoseName = "hitHead";
  private clock: number;
  /** Finalização em curso (fica presa até ao fim do round). */
  private lock: { kind: (typeof SUBMITS)[string]; x: number; q: number } | null = null;
  /** KO de quem já estava no chão: não se volta a levantar para cair. */
  private grounded = false;

  constructor(side: "p" | "c") { this.clock = side === "c" ? 40 : 0; }

  /** Avança `dt` quadros do motor. `clinchLead`: no clinch, está a ganhar a disputa. */
  update(f: Fighter, o: Fighter, foe: Rig, dt: number, clinchLead = true): Rig {
    // Round novo: o motor cria lutadores novos.
    if (this.fighter !== f) { this.fighter = f; this.pose = { ...GUARD }; this.key = ""; this.off = 0; this.step = 0; this.spread = 0; this.wall = 0; this.anchor = "H"; this.trail = []; this.lock = null; this.grounded = false; }
    this.clock += dt;
    if (this.submit(f, o, foe, dt)) return this.rig;
    this.off *= Math.exp(-dt / 5);
    const close = f.state !== "clinch" && f.state !== "catch" && f.state !== "caught" && f.h === 0 && o.h === 0 ? clamp((MIN_GAP - Math.abs(o.x - f.x)) / 2, 0, 15) : 0;
    this.spread += (close * (Math.sign(f.x - o.x) || -f.face) - this.spread) * (1 - Math.exp(-dt / 6));
    const key = f.state === "attack" ? `attack:${f.move?.label}` : f.state;
    if (key !== this.key || f.t < this.lastT) this.enter(key, f, o);
    this.lastT = f.t;
    if (f.state === "attack" && f.move) this.attack(f, o, foe, dt);
    else { this.trail = this.trail.slice(1); this.step *= Math.exp(-dt / 4); this.settle(f, o, dt, clinchLead); }
    const x = this.baseX(f);
    this.rig = solve(this.pose, x, f.face, this.anchor, f.h);
    const lying = f.state === "down" || f.state === "ko", head = this.rig.head.x;
    this.wall += ((lying ? Math.max(0, 22 - head) - Math.max(0, head - (ARENA_W - 22)) : 0) - this.wall) * (1 - Math.exp(-dt / 5));
    if (Math.abs(this.wall) > 0.1) this.rig = solve(this.pose, x + this.wall, f.face, this.anchor, f.h);
    return this.rig;
  }

  /** A segurar uma finalização (desenha-se por cima do adversário). */
  get holding(): boolean { return !!this.lock; }

  /** Finalização: agarra o adversário caído e segura até ao fim do round. */
  private submit(f: Fighter, o: Fighter, foe: Rig, dt: number): boolean {
    const kind = f.state === "attack" && f.move?.submission ? SUBMITS[f.move.anim ?? ""] : undefined;
    const lying = o.state === "ko" || (o.state === "down" && o.h === 0);
    if (!this.lock && kind && lying && !(f.hitDone && o.state !== "ko")) {
      this.from = { ...this.pose }; this.trail = []; this.key = "submit";
      this.lock = { kind, x: this.rig.hip.x, q: 0 };
      // Sem espaço do lado da cabeça (parede): fica-se pela chave de pé.
      const room = foe.hF.x + f.face * 45;
      if (kind.far && (room < 16 || room > ARENA_W - 16)) this.lock.kind = SUBMITS.footlock;
    }
    const L = this.lock;
    if (!L) return false;
    if (!lying || (f.state !== "attack" && f.state !== "idle")) {
      // Acabou: volta ao sítio do motor sem saltar.
      this.off += this.rig.hip.x - (f.x + this.spread + this.off); this.lock = null; this.step = 0; this.anchor = "H";
      return false;
    }
    L.q = Math.min(1, L.q + dt / 9);
    const e = easeInOut(L.q), pull = L.q === 1 ? Math.sin(this.clock * 0.16) * 2 : 0;
    const dir = (L.kind.far && L.q > 0.5 ? -f.face : f.face) as 1 | -1, end = VPOSES[L.kind.pose];
    const want = foe[L.kind.grab].x - solve(end, 0, dir, "H")[L.kind.grab === "aF" ? "hB" : "hF"].x;
    this.pose = { ...blend(this.from, end, e), lean: this.from.lean + (end.lean - this.from.lean) * e - pull };
    this.rig = solve(this.pose, L.x + (want - L.x) * e, dir, "H", Math.sin(Math.PI * L.q) * (L.kind.far ? 24 : 10));
    return true;
  }

  private baseX(f: Fighter) { return f.x + this.spread + this.off + f.face * this.step; }

  private enter(key: string, f: Fighter, o: Fighter) {
    // Volta interrompida (ou acabada): segue para a guarda pelo lado mais perto.
    const near = (a: number) => a - 360 * Math.round(a / 360);
    this.pose = { ...this.pose, spin: near(this.pose.spin), hs: near(this.pose.hs) };
    this.grounded = key === "ko" && this.key === "down" && f.h === 0;
    this.key = key; this.from = { ...this.pose }; this.reach = 0; this.trail = [];
    if (f.state === "hit") this.react = o.state === "attack" && o.move ? strikeOf(o.move).react : "hitHead";
    const next: Anchor = f.state === "attack" && f.move ? strikeOf(f.move).anchor : f.state === "caught" ? "F" : "H";
    if (next === this.anchor) return;
    // Muda o pé de apoio sem o corpo saltar: a diferença desfaz-se em poucos quadros.
    const hip = (a: Anchor) => solve(this.pose, 0, f.face, a).hip.x;
    this.off += hip(this.anchor) - hip(next);
    this.anchor = next;
  }

  private attack(f: Fighter, o: Fighter, foe: Rig, dt: number) {
    const m = f.move!, k = strikeOf(m), t = f.t, impact = m.s + 1, wind = m.s * 0.5, hold = m.s + m.a + 2;
    const end = Math.max(hold + 1, m.s + m.a + Math.round(m.r * (1 - f.mods.tatico)));
    // Alvo a esquivar-se: o golpe segue para onde ele estava.
    if (t <= impact && !(o.state === "dodge" && o.t > 1)) {
      // Só se estica para quem está ao alcance (e vai desistindo aos poucos fora dele).
      const near = clamp((m.reach + 30 - Math.abs(o.x - f.x)) / 28, 0, 1);
      const s = strikePoint(solve(VPOSES[k.hit], f.x + this.spread + this.off, f.face, k.anchor), k.pt);
      this.reach = near * clamp((targetPoint(foe, k.target).x - s.x) * f.face, -MAX_REACH, MAX_REACH);
    }
    if (t < impact) this.step += ((this.reach - this.step) * Math.min(dt, impact - t)) / (impact - t);
    else if (t <= hold) this.step = this.reach;
    else this.step *= Math.exp(-dt / 5);
    const windPose = VPOSES[k.wind], hitPose = VPOSES[k.hit];
    if (k.turn && t < impact) {
      const a = impact * 0.4, b = impact * 0.75, turn = VPOSES[k.turn];
      this.pose = t <= a ? blend(this.from, windPose, easeInOut(t / a)) : t <= b ? blend(windPose, turn, (t - a) / (b - a)) : blend(turn, hitPose, easeIn((t - b) / (impact - b)));
    } else if (k.turn && t > hold) {
      const q = Math.min(1, (t - hold) / (end - hold));
      this.pose = q < 0.45 ? blend(hitPose, VPOSES.spinOut, easeInOut(q / 0.45)) : blend(VPOSES.spinOut, VPOSES.spinEnd, easeInOut((q - 0.45) / 0.55));
    } else if (t <= wind) this.pose = blend(this.from, windPose, easeOut(t / wind));
    else if (t < impact) this.pose = blend(windPose, hitPose, easeIn((t - wind) / (impact - wind)));
    else if (t <= hold || m.air) this.pose = hitPose;
    else {
      const q = Math.min(1, (t - hold) / (end - hold));
      this.pose = !k.recoil ? blend(hitPose, GUARD, easeInOut(q))
        : q < 0.45 ? blend(hitPose, windPose, easeInOut(q / 0.45)) : blend(windPose, GUARD, easeInOut((q - 0.45) / 0.55));
    }
    if (t > wind && t <= hold) this.trail = [...this.trail, strikePoint(solve(this.pose, this.baseX(f), f.face, this.anchor, f.h), k.pt)].slice(-6);
    else this.trail = this.trail.slice(1);
  }

  /** Estados sem golpe: aproxima-se da pose certa (`speed` = quadros para lá chegar). */
  private settle(f: Fighter, o: Fighter, dt: number, clinchLead: boolean) {
    const guard = f.noJump ? null : defensePose(f, o);
    if (guard) { this.pose = blend(this.pose, guard, 1 - Math.exp(-dt / 1.8)); return; }
    let to: Pose = GUARD, speed = 4;
    const s = Math.sin(this.clock * 0.064);
    // Defesa no tempo certo: mostra a parada (ou a canela) por instantes.
    if (f.guard && f.guardT > 0 && (f.state === "block" || f.state === "idle" || f.state === "walk")) {
      this.pose = blend(this.pose, f.guard === "shin" ? VPOSES.shin : VPOSES.parry, 1 - Math.exp(-dt / 1.5));
      return;
    }
    switch (f.state) {
      case "dodge": if (f.t < 15) { to = f.dodge === "duck" ? VPOSES.dodgeDuck : VPOSES.dodgeBack; speed = 1.8; } else speed = 3; break;
      case "catch": to = f.t < 10 ? VPOSES.catch0 : f.t < CATCH_FRAMES - 8 ? VPOSES.catch1 : VPOSES.catch2; speed = 2.5; break;
      case "caught": to = f.t < CATCH_FRAMES - 8 ? VPOSES.caught : { ...VPOSES.caught, lean: -30, head: 4, uF: 100, fF: 120 }; speed = 2.5; break;
      case "walk": {
        const w = Math.sin(f.walkT * 0.24), up = Math.cos(f.walkT * 0.24);
        to = { ...GUARD, tF: 26 + 13 * w, sF: -4 + 10 * w - 12 * Math.max(0, up), tB: -12 - 13 * w, sB: -36 - 8 * w - 12 * Math.max(0, -up) };
        speed = 2.5; break;
      }
      case "block": to = VPOSES.block; speed = 2; break;
      case "air": to = VPOSES.jump; speed = 3; break;
      case "clinch": to = f.kneeT > 0 ? VPOSES.clinchKnee : f.flash > 0 || !clinchLead ? VPOSES.clinchHurt : VPOSES.clinch; speed = f.kneeT > 0 ? 1.6 : 3; break;
      case "hit": if (f.t < f.stunFor * 0.6) { to = VPOSES[this.react]; speed = 1.8; } else speed = 5; break;
      case "down":
        if (f.h > 0 || f.t < 8) { to = VPOSES.fly; speed = 3; }
        else if (f.t > f.stunFor - 24) { to = VPOSES.kneel; speed = 5; }
        else { to = VPOSES.sit; speed = 3.5; }
        break;
      case "ko":
        if (this.grounded) { // desiste: bate com a mão no chão
          const tap = f.t < 60 ? Math.max(0, Math.sin(f.t * 0.5)) * 26 : 0;
          to = { ...VPOSES.down, uB: VPOSES.down.uB - tap, fB: VPOSES.down.fB - tap }; speed = 2; break;
        }
        to = f.h > 0 ? VPOSES.fly : f.t < 6 ? VPOSES.hitHigh : f.t < 18 ? VPOSES.fall : VPOSES.down; speed = f.t < 18 ? 3 : 4; break;
      case "win": to = { ...VPOSES.win, uF: 142 + 6 * s, uB: 212 - 6 * s, air: Math.abs(Math.sin(f.t * 0.12)) * 10 }; speed = 5; break;
      default: to = { ...GUARD, tF: 30 + 2.5 * s, sF: -2.5 * s, tB: -14 + 1.5 * s, sB: -38 - 2.5 * s, uF: 58 + 2 * s, uB: 42 - 2 * s };
    }
    this.pose = blend(this.pose, to, 1 - Math.exp(-dt / speed));
  }
}
