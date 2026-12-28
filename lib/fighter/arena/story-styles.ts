/**
 * Como luta cada adversário do Modo História (fase 3 do plano DOCS/PLANO_Lutadores_Vetor.md): golpes
 * preferidos e ponto fraco. São só dados (vão do servidor para o jogo) e o motor só os usa com a opção
 * `advanced`. Os alunos de cada mestre têm o mesmo ponto fraco, mais leve, para se ir descobrindo.
 */
import type { ArenaMoveName } from "./config";
import type { PoseName } from "./engine";
import type { VariantName } from "./story-moves";

/** Golpe que a CPU escolhe. No Boxe, kickF é o gancho e kickR o uppercut; no Muay Thai, kickR é o chute médio. */
export type StyleMove = ArenaMoveName | VariantName | "elbow" | "clinch";
export type MoveWeights = Partial<Record<StyleMove, number>>;

export type Weakness = {
  /**
   * move: leva mais destes golpes (`poses`) e quase não os defende · recover: aberto ao voltar à guarda ·
   * tired: aberto quando fica sem energia · catch: cai mal quando lhe agarram a perna ·
   * spin: aberto depois de falhar um giratório · counter: sofre mais com os contra-ataques.
   */
  kind: "move" | "recover" | "tired" | "catch" | "spin" | "counter";
  poses?: PoseName[];
  /** Multiplicador do dano. */
  bonus: number;
  /** Pista mostrada depois de uma derrota. */
  tip: string;
};

export type FoeStyle = {
  /** Golpes preferidos e o peso de cada um. */
  moves: MoveWeights;
  /** Golpes que se juntam na fúria do segundo round. */
  rageMoves?: MoveWeights;
  /** Distância de que gosta (omissão: a normal). */
  range?: "close" | "far";
  /** Combinações: depois de um botão, o seguinte. */
  flow?: Partial<Record<ArenaMoveName, ArenaMoveName>>;
  /** Resposta depois de uma boa defesa. */
  reply?: StyleMove;
  /** Golpe teu que ele já conhece: baixa-se e responde. */
  reads?: { pose: PoseName; chance: number };
  /** Força dos golpes (1 = normal). */
  power?: number;
  /** Gasto de energia (1 = normal). */
  stamina?: number;
  /** Demora a voltar à guarda (1 = normal). */
  recovery?: number;
  weak?: Weakness;
};

const TIPS = {
  velho: "O Velho Guarda demora a voltar à guarda. Deixa-o falhar e ataca logo a seguir.",
  kaito: "O Kaito espera o teu jab. Experimenta entrar por baixo, com o uppercut.",
  raiden: "O Raiden gasta-se depressa. Aguenta a tempestade e ataca quando ele ficar sem fôlego.",
  mei: "A Mei Lin quer lutar colada a ti. Afasta-a com o teep.",
  somchai: "O Somchai vive das pernas. Agarra-lhe a do chute médio.",
  tetsuo: "O Tetsuo põe o peso todo na perna da frente. Castiga-a com low kicks.",
  xogum: "Quando o Xogum falha um giratório, fica de costas. É aí que se ataca.",
  goro: "O Goro só pensa em bater. Defende no tempo certo e responde: os contra-ataques doem-lhe mais.",
};
const TIRED = (bonus: number): Weakness => ({ kind: "tired", bonus, tip: TIPS.raiden });
const KAITO = (bonus: number): Weakness => ({ kind: "move", poses: ["upper"], bonus, tip: TIPS.kaito });
const MEI = (bonus: number): Weakness => ({ kind: "move", poses: ["teep"], bonus, tip: TIPS.mei });
const SOMCHAI = (bonus: number): Weakness => ({ kind: "catch", bonus, tip: TIPS.somchai });
const TETSUO = (bonus: number): Weakness => ({ kind: "move", poses: ["kickLow"], bonus, tip: TIPS.tetsuo });
const XOGUM = (bonus: number): Weakness => ({ kind: "spin", bonus, tip: TIPS.xogum });
const GORO = (bonus: number): Weakness => ({ kind: "counter", bonus, tip: TIPS.goro });

/** Estilos por capítulo e passo ("3.2" = 3.ª porta, 2.º combate). O último de cada capítulo é o mestre. */
export const FOE_STYLES: Record<string, FoeStyle> = {
  // Prólogo
  "0.1": { moves: { jab: 5, teep: 3, cross: 2 }, recovery: 1.4, weak: { kind: "recover", bonus: 1.2, tip: TIPS.velho } },
  "0.2": { moves: { jab: 4, cross: 4, teep: 3, low: 1 }, recovery: 1.8, reply: "cross", weak: { kind: "recover", bonus: 1.4, tip: TIPS.velho } },
  // Kaito
  "1.1": { moves: { jab: 7, cross: 2, kickF: 1 }, flow: { jab: "cross" }, weak: KAITO(1.2) },
  "1.2": { moves: { cross: 6, kickF: 3, jab: 1 }, weak: KAITO(1.2) },
  "1.3": { moves: { kickF: 6, cross: 3, jab: 2 }, flow: { jab: "kickF", cross: "kickF" }, reply: "kickF", reads: { pose: "jab", chance: 0.4 }, weak: KAITO(1.6) },
  // Raiden
  "2.1": { moves: { jab: 6, cross: 3, kickF: 1 }, flow: { jab: "cross" }, stamina: 1.3, weak: TIRED(1.25) },
  "2.2": { moves: { kickR: 5, cross: 3, jab: 2 }, reply: "kickR", stamina: 1.2, weak: TIRED(1.25) },
  "2.3": { moves: { jab: 5, cross: 3, kickF: 3, kickR: 2 }, flow: { jab: "cross", cross: "kickF", kickF: "kickR" }, reply: "kickR", stamina: 1.6, weak: TIRED(1.6) },
  // Mei Lin
  "3.1": { moves: { knee: 4, clinch: 3, jab: 2, low: 2 }, range: "close", power: 1.1, weak: MEI(1.25) },
  "3.2": { moves: { elbow: 5, upElbow: 4, jab: 2, clinch: 1 }, range: "close", weak: MEI(1.25) },
  "3.3": { moves: { clinch: 4, knee: 5, elbow: 3, upElbow: 3, low: 1 }, range: "close", power: 1.45, reply: "knee", weak: MEI(1.5) },
  // Somchai
  "4.1": { moves: { teep: 6, kickR: 3, jab: 1 }, range: "far", weak: SOMCHAI(1.4) },
  "4.2": { moves: { kickR: 6, teep: 3, low: 1 }, range: "far", weak: SOMCHAI(1.4) },
  "4.3": { moves: { kickR: 6, teep: 4, high: 3, spinBody: 1 }, range: "far", reply: "high", weak: SOMCHAI(2.2) },
  // Tetsuo
  "5.1": { moves: { low: 5, jab: 3, teep: 2 }, weak: TETSUO(1.25) },
  "5.2": { moves: { cross: 5, jab: 3, low: 1 }, reply: "cross", weak: TETSUO(1.25) },
  "5.3": { moves: { hook: 5, cross: 3, jab: 3, teep: 1 }, reply: "hook", weak: TETSUO(1.7) },
  // Xogum
  "6.1": { moves: { teep: 5, cross: 3, low: 2 }, weak: XOGUM(1.25) },
  "6.2": { moves: { jab: 4, cross: 4, kickR: 4, backfist: 1 }, flow: { jab: "cross", cross: "kickR" }, weak: XOGUM(1.25) },
  "6.3": { moves: { elbow: 3, backfist: 3, low: 3, spinBody: 2 }, weak: XOGUM(1.25) },
  "6.4": {
    moves: { jab: 2, cross: 2, teep: 2, kickR: 2, high: 1, low: 2, elbow: 2, knee: 2, clinch: 1, backfist: 1, spinHead: 1 },
    rageMoves: { backfist: 3, spinElbow: 3, spinBody: 4, spinHead: 4 }, weak: XOGUM(1.7),
  },
  // Goro
  "7.1": { moves: { cross: 6, elbow: 2, low: 2 }, weak: GORO(1.2) },
  "7.2": { moves: { knee: 5, clinch: 3, jab: 2, cross: 2 }, range: "close", power: 1.3, weak: GORO(1.2) },
  "7.3": { moves: { knee: 4, elbow: 4, spinElbow: 1, clinch: 3, cross: 2 }, range: "close", power: 1.4, reply: "elbow", weak: GORO(1.5) },
  // Ryu (sem ponto fraco: só a defesa perfeita abre caminho)
  "8.1": { moves: { high: 4, kickR: 3, teep: 2, spinHead: 1 }, range: "far" },
  "8.2": { moves: { clinch: 4, knee: 5, elbow: 2 }, range: "close", power: 1.4 },
  "8.3": {
    moves: { jab: 2, cross: 2, elbow: 2, upElbow: 1, knee: 2, teep: 2, kickR: 2, low: 2, high: 2, clinch: 1, spinBody: 1 },
    rageMoves: { spinElbow: 2, spinHead: 2, high: 2 }, reply: "high",
  },
};
export const foeStyle = (chapter: number, step: number): FoeStyle | undefined => FOE_STYLES[`${chapter}.${step}`];
/** Pista para o fim de um combate perdido. */
export const NO_WEAKNESS_TIP = "O Ryu não tem ponto fraco. Só a defesa perfeita abre caminho.";
