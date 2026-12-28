/**
 * Golpes e defesas do Modo História (fase 2 do plano DOCS/PLANO_Lutadores_Vetor.md): o mesmo botão dá
 * golpes diferentes conforme a distância e a direção, e cada defesa trava golpes diferentes.
 * O motor só usa isto com a opção `advanced`; o resto da Arena fica com as regras de sempre.
 */
import type { ArenaMoveName } from "./config";
import type { MoveDef } from "./engine";

/** Direção premida com o golpe, em relação ao adversário. */
export type MoveDir = "forward" | "back" | null;
export type VariantName = "upElbow" | "teep" | "knee" | "low" | "high" | "backfist" | "spinElbow" | "spinBody" | "spinHead"
  /** Só da CPU (Tetsuo): o jogador não tem botão para ele. */ | "hook";

/**
 * `pose` é a mais parecida das que já existem (conta para as armas e serve de recurso); `anim` é a do boneco em vetor.
 * Os giratórios demoram a sair e deixam quem falha aberto.
 */
export const VARIANTS: Record<VariantName, MoveDef & { button: Exclude<ArenaMoveName, "special"> }> = {
  backfist: { button: "jab", label: "GIRATÓRIO DE BRAÇO", s: 14, a: 4, r: 20, dmg: 13, st: 17, stun: 24, push: 12, reach: 64, pose: "hook", wind: "hookW", anim: "backfist", hy: 124, chain: [], heavy: true, spin: true, word: "GIRATÓRIO!" },
  upElbow: { button: "cross", label: "COTOVELADA ASCENDENTE", s: 7, a: 3, r: 14, dmg: 11, st: 11, stun: 20, push: 5, reach: 50, pose: "elbow", wind: "elbowW", anim: "upElbow", hy: 118, chain: ["kickF"] },
  spinElbow: { button: "cross", label: "COTOVELADA GIRATÓRIA", s: 13, a: 4, r: 20, dmg: 15, st: 18, stun: 26, push: 10, reach: 54, pose: "elbow", wind: "elbowW", anim: "spinElbow", hy: 122, chain: [], heavy: true, spin: true, word: "GIRATÓRIA!" },
  teep: { button: "kickF", label: "TEEP", s: 8, a: 4, r: 14, dmg: 7, st: 12, stun: 16, push: 18, reach: 70, pose: "teep", wind: "teepW", hy: 176, chain: ["cross"], heavy: true },
  knee: { button: "kickF", label: "JOELHADA", s: 8, a: 4, r: 14, dmg: 10, st: 13, stun: 18, push: 5, reach: 52, pose: "knee", wind: "kneeW", hy: 152, chain: ["jab"], heavy: true },
  spinBody: { button: "kickF", label: "GIRATÓRIO AO CORPO", s: 16, a: 4, r: 22, dmg: 15, st: 20, stun: 24, push: 20, reach: 72, pose: "kickMid", wind: "kickChamber", anim: "spinBody", hy: 170, chain: [], heavy: true, spin: true, word: "GIRATÓRIO!" },
  low: { button: "kickR", label: "LOW KICK", s: 9, a: 4, r: 14, dmg: 9, st: 12, stun: 18, push: 4, reach: 60, pose: "kickLow", wind: "kickChamber", hy: 200, chain: ["jab"], heavy: true },
  high: { button: "kickR", label: "CHUTE ALTO", s: 15, a: 4, r: 22, dmg: 16, st: 21, stun: 26, push: 12, reach: 72, pose: "kickHigh", wind: "kickChamber", hy: 122, chain: [], heavy: true },
  spinHead: { button: "kickR", label: "GIRATÓRIO À CABEÇA", s: 18, a: 4, r: 26, dmg: 20, st: 24, stun: 30, push: 14, reach: 74, pose: "kickHigh", wind: "kickChamber", anim: "spinHead", hy: 120, chain: [], heavy: true, spin: true, word: "GIRATÓRIO!" },
  hook: { button: "cross", label: "GANCHO", s: 8, a: 3, r: 14, dmg: 12, st: 12, stun: 20, push: 8, reach: 60, pose: "hook", wind: "hookW", hy: 122, chain: ["kickR"], heavy: true },
};

/** Que golpe sai do botão. null = o golpe base do botão; "elbow" = a cotovelada de perto que já existia. */
export function pickVariant(name: ArenaMoveName, dir: MoveDir, close: boolean): VariantName | "elbow" | null {
  switch (name) {
    case "jab": return dir === "back" ? "backfist" : close ? "elbow" : null;
    case "cross": return dir === "back" ? "spinElbow" : close ? "upElbow" : null;
    case "kickF": return dir === "back" ? "spinBody" : close ? "knee" : "teep";
    case "kickR": return dir === "back" ? "spinHead" : dir === "forward" ? "high" : close ? "low" : null;
    default: return null;
  }
}

export type DodgeKind = "back" | "duck";
/** Esquiva por baixo: tudo o que vai à cabeça. Para trás: o que vem a direito (e a rasteira); os giratórios apanham-na. */
export function evades(kind: DodgeKind, m: MoveDef): boolean {
  const head = m.hy <= 132 || !!m.air;
  if (kind === "duck") return head;
  return !m.spin && (head || !!m.sweep || m.pose === "teep" || m.pose === "knee");
}
/** Chute que se agarra: o circular ao corpo. */
export const catchable = (m: MoveDef) => m.pose === "kickMid" && !m.spin;

// Tempos, em quadros (60 por segundo)
/** Tocar em DEFENDER até aqui antes do impacto = defesa perfeita. */
export const PERFECT_FRAMES = 12;
/** Tocar sem parar não conta: tem de ter largado o botão há este tempo. */
export const PERFECT_REST = 16;
/** Depois de uma defesa perfeita ou esquiva, o próximo golpe é contra-ataque. */
export const COUNTER_FRAMES = 48;
export const COUNTER_BONUS = 1.5;
export const DODGE_FRAMES = 22;
/** Parte da esquiva em que o golpe não apanha. */
export const DODGE_SAFE: [number, number] = [2, 17];
export const DODGE_COST = 7;
/** Agarrar a perna: do momento em que a apanha até derrubar. */
export const CATCH_FRAMES = 32;
export const CATCH_DAMAGE = 9;
