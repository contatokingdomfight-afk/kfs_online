/**
 * Modo História «O Caminho do Dragão»: um reino medieval com influência asiática. O aluno chega como
 * recruta e atravessa 8 portas, cada uma guardada por um mestre (nomes originais). Cada capítulo tem 2 ou
 * 3 lutadores e o mestre; depois do mestre há um desafio feito na escola (individual, em par ou em grupo)
 * que abre o capítulo seguinte. Os lutadores ficam mais fortes ao longo da história, sempre à volta do
 * nível de quem joga. Ficheiro sem dependências do servidor.
 */
import type { ArenaAiProfile, ArenaAttributes, ArenaModality, ArenaSpecial, CpuTier } from "./config";
import type { StageId } from "./stages";
import type { FighterLook } from "../pixel-fighter";

export type StoryLine = { who: string; text: string };
export type StoryFoe = {
  /** Posição no capítulo (1…); o último é o mestre. */
  step: number;
  name: string;
  style: string;
  ai: ArenaAiProfile;
  special: ArenaSpecial;
  colors: CpuTier["colors"];
  morph: CpuTier["morph"];
  boss?: boolean;
  /** Visual próprio (acessórios, cabelo, fita…) por cima do visual base da CPU. */
  look?: Partial<FighterLook>;
};
export type ChallengeKind = "individual" | "par" | "grupo";
export type StoryChallenge = {
  id: string;
  kind: ChallengeKind;
  title: string;
  desc: string;
  /** Validação automática: presenças nas aulas, ou nota mínima num exercício do registo físico. */
  auto?: { type: "attendance"; count: number; days: number } | { type: "physical"; exercise: string; minScore: number };
};
export type StoryChapter = {
  n: number;
  title: string;
  master: string;
  place: string;
  stage: StageId;
  modality: ArenaModality;
  icon: string;
  blurb: string;
  intro: StoryLine[];
  outro: StoryLine[];
  foes: StoryFoe[];
  /** Desafio na escola que abre o capítulo seguinte (o último capítulo não tem). */
  challenge: StoryChallenge | null;
};

export const STORY_TITLE = "O Caminho do Dragão";
export const STORY_FINAL_TITLE = "Cavaleiro do Dragão";

const m = (legs: boolean, arms: boolean, shoulders: boolean, height: -1 | 0 | 1 = 0): CpuTier["morph"] => ({ legs, arms, shoulders, height });
const c = (skin: string, hair: string, gloves: string, shorts: string, trim: string): CpuTier["colors"] => ({ skin, hair, gloves, shorts, trim });
const sp = (label: string, pose: ArenaSpecial["pose"]): ArenaSpecial => ({ label, word: `${label}!`, pose });
const ai = (react: number, block: number, aggr: number, kickBias: number, combo: number, extra: Partial<ArenaAiProfile> = {}): ArenaAiProfile => ({ react, block, aggr, kickBias, combo, ...extra });

export const STORY: StoryChapter[] = [
  {
    n: 0, title: "Prólogo", master: "O Velho Guarda", place: "Aldeia das Lanternas", stage: "aldeia", modality: "muaythai", icon: "🏮",
    blurb: "Chegas à aldeia à porta do reino. Antes de tudo, mostra que sabes lutar.",
    intro: [
      { who: "O Velho Guarda", text: "Mais um recruta a querer entrar no reino… Todos dizem que são fortes." },
      { who: "O Velho Guarda", text: "Para lá das muralhas há oito portas, e um mestre em cada uma. Ninguém passa sem provar o que vale." },
      { who: "O Velho Guarda", text: "Primeira lição: quando o «!» por cima de mim ficar azul, toca em DEFENDER. Nem antes, nem depois. O golpe não te faz nada." },
      { who: "O Velho Guarda", text: "Segunda lição: nesse instante fico aberto. Responde logo, que dói mais. Chama-se contra-ataque." },
      { who: "O Velho Guarda", text: "Agora mostra-me as mãos e os pés." },
    ],
    outro: [{ who: "O Velho Guarda", text: "Nada mal. Mas o reino não se conquista só aqui: treina na tua escola, e volta quando estiveres pronto." }],
    foes: [
      { step: 1, name: "Aprendiz Sora", style: "Ainda a aprender, mas não desiste.", ai: ai(30, 0.15, 0.4, 0.3, 0.15), special: sp("TEEP", "teep"), colors: c("#e0ac69", "#1f2937", "#a16207", "#3f2a14", "#fbbf24"), morph: m(false, false, false) },
      { step: 2, name: "O Velho Guarda", style: "Calmo e certeiro. Já viu muitos recrutas cair.", ai: ai(22, 0.35, 0.45, 0.4, 0.3), special: sp("DIRETO", "cross"), colors: c("#c68642", "#d4d4d8", "#78350f", "#292524", "#d6a76b"), morph: m(false, true, false), boss: true, look: { hairStyle: "curto", hairColor: "#d4d4d8", extras: [{ kind: "topknot", color: "#d4d4d8" }, { kind: "beard", color: "#d4d4d8" }] } },
    ],
    challenge: { id: "aulas3", kind: "individual", title: "Vai a 3 aulas", desc: "Treina na escola: 3 presenças nas aulas nos últimos 30 dias.", auto: { type: "attendance", count: 3, days: 30 } },
  },
  {
    n: 1, title: "1.ª Porta", master: "Kaito, o Lobo do Porto", place: "Porto da Névoa", stage: "porto", modality: "boxe", icon: "⚓",
    blurb: "No cais, entre barcos-dragão, um velho lobo do mar só respeita quem tem boas mãos.",
    intro: [
      { who: "Kaito", text: "Nos barcos não há espaço para chutes, miúdo. Aqui luta-se com as mãos." },
      { who: "Kaito", text: "Mantém a guarda alta… ou vais dar um mergulho." },
    ],
    outro: [{ who: "Kaito", text: "Mãos rápidas. A próxima porta é no pico da montanha. Leva um casaco: lá em cima trovoa sempre." }],
    foes: [
      { step: 1, name: "Marinheiro Ren", style: "Jab atrás de jab, como as ondas.", ai: ai(26, 0.25, 0.55, 0.1, 0.5), special: sp("JAB", "jab"), colors: c("#c68642", "#0a0a0a", "#1d4ed8", "#1e3a8a", "#93c5fd"), morph: m(false, true, false) },
      { step: 2, name: "Contramestre Haru", style: "Pesado e lento, mas cada direto dói.", ai: ai(22, 0.3, 0.5, 0.1, 0.35), special: sp("DIRETO", "cross"), colors: c("#8d5524", "#111827", "#0f766e", "#134e4a", "#5eead4"), morph: m(false, true, true) },
      { step: 3, name: "Kaito, o Lobo do Porto", style: "Mestre do gancho. Lê o teu jab antes de o lançares.", ai: ai(16, 0.45, 0.6, 0.1, 0.6), special: sp("GANCHO", "hook"), colors: c("#a16207", "#e5e7eb", "#1e3a8a", "#0f172a", "#fde047"), morph: m(false, true, true, 1), boss: true, look: { extras: [{ kind: "kasa" }, { kind: "beard", color: "#d1d5db" }] } },
    ],
    challenge: { id: "manopla3", kind: "par", title: "3 rounds de manopla com um colega", desc: "Em par: um segura as manoplas, o outro bate. Trocam no fim de cada round. Um professor confirma os dois." },
  },
  {
    n: 2, title: "2.ª Porta", master: "Raiden, Senhor das Tempestades", place: "Pico da Tempestade", stage: "tempestade", modality: "boxe", icon: "⚡",
    blurb: "No topo da montanha, entre relâmpagos, o mais rápido do reino espera por ti.",
    intro: [
      { who: "Raiden", text: "Ouves o trovão? Quando o ouves, o relâmpago já caiu." },
      { who: "Raiden", text: "Comigo é igual. Quando vires o meu soco, já estás no chão." },
    ],
    outro: [{ who: "Raiden", text: "Ninguém me acompanhava há anos… Desce ao fosso. A Mei Lin não é tão simpática como eu." }],
    foes: [
      { step: 1, name: "Faísca", style: "Rápido e nervoso: ataca e foge.", ai: ai(18, 0.3, 0.6, 0.1, 0.55), special: sp("JAB", "jab"), colors: c("#f1c27d", "#facc15", "#4338ca", "#1e1b4b", "#a5b4fc"), morph: m(false, true, false) },
      { step: 2, name: "Nuvem Negra", style: "Defende tudo e responde com uppercuts.", ai: ai(16, 0.55, 0.45, 0.1, 0.4), special: sp("UPPERCUT", "upper"), colors: c("#5c3a21", "#0a0a0a", "#312e81", "#020617", "#818cf8"), morph: m(false, true, true) },
      { step: 3, name: "Raiden, Senhor das Tempestades", style: "Combinações como uma tempestade.", ai: ai(12, 0.5, 0.75, 0.1, 0.75), special: sp("UPPERCUT", "upper"), colors: c("#e0ac69", "#e5e7eb", "#facc15", "#1e1b4b", "#fde047"), morph: m(false, true, true, 1), boss: true, look: { headgear: { kind: "faixa", color: "#fde047" }, extras: [{ kind: "longhair", color: "#f4f4f5" }] } },
    ],
    challenge: { id: "flexoes6", kind: "individual", title: "Nota 6 ou mais em flexões (1 min)", desc: "Pede ao professor para registar as tuas flexões no registo físico. A nota tem em conta a idade e o sexo.", auto: { type: "physical", exercise: "flexoes_1min", minScore: 6 } },
  },
  {
    n: 3, title: "3.ª Porta", master: "Mei Lin, a Garra de Jade", place: "Fosso das Feras", stage: "fosso", modality: "muaythai", icon: "🐯",
    blurb: "No fosso de pedra, à luz das tochas, a guerreira de jade luta como uma fera.",
    intro: [
      { who: "Mei Lin", text: "Aqui em baixo não há regras de ringue. Há joelhos, cotovelos… e quem fica de pé." },
      { who: "Mei Lin", text: "As feras deste fosso eram mais fortes do que tu. Agora são meus alunos." },
    ],
    outro: [{ who: "Mei Lin", text: "Tens garra. Sobe ao mosteiro. O Somchai vai ensinar-te a usar as pernas como deve ser." }],
    foes: [
      { step: 1, name: "Tigre Listrado", style: "Pressiona e procura o clinch.", ai: ai(20, 0.3, 0.6, 0.35, 0.35, { grab: 0.25 }), special: sp("JOELHADA", "knee"), colors: c("#c68642", "#ea580c", "#ea580c", "#431407", "#fdba74"), morph: m(true, true, false) },
      { step: 2, name: "Pantera de Jade", style: "Cola-se a ti e corta com cotovelos.", ai: ai(18, 0.35, 0.65, 0.2, 0.4, { close: true }), special: sp("COTOVELADA", "elbow"), colors: c("#8d5524", "#0a0a0a", "#15803d", "#052e16", "#4ade80"), morph: m(false, true, true) },
      { step: 3, name: "Mei Lin, a Garra de Jade", style: "Clinch de ferro e joelhadas sem fim.", ai: ai(13, 0.45, 0.7, 0.35, 0.45, { grab: 0.4, jump: 0.08 }), special: sp("JOELHADA", "knee"), colors: c("#f1c27d", "#0a0a0a", "#16a34a", "#14532d", "#fde047"), morph: m(true, true, false, 1), boss: true, look: { female: true, hairStyle: "rabo", hairColor: "#0a0a0a", extras: [{ kind: "shoulder", color: "#10b981" }] } },
    ],
    challenge: { id: "burpees500", kind: "grupo", title: "A turma faz 500 burpees numa aula", desc: "Em grupo: juntem-se e contem os burpees de todos até chegar a 500. Um professor confirma para todos os presentes." },
  },
  {
    n: 4, title: "4.ª Porta", master: "Somchai, o Monge das Mil Pernas", place: "Mosteiro da Montanha", stage: "mosteiro", modality: "muaythai", icon: "🌸",
    blurb: "Entre nuvens e cerejeiras, um monge que chuta mais depressa do que o teu olhar.",
    intro: [
      { who: "Somchai", text: "Bem-vindo ao mosteiro. Aqui meditamos… e chutamos." },
      { who: "Somchai", text: "A distância é tudo. Se não entras, não me tocas. Se entras mal, caes." },
    ],
    outro: [{ who: "Somchai", text: "Entraste no momento certo. Na floresta de bambu há um caçador que nunca falha. Cuidado." }],
    foes: [
      { step: 1, name: "Noviço Lek", style: "Teep atrás de teep: não te deixa entrar.", ai: ai(18, 0.35, 0.5, 0.75, 0.3), special: sp("TEEP", "teep"), colors: c("#c68642", "#0a0a0a", "#f59e0b", "#78350f", "#fcd34d"), morph: m(true, false, false) },
      { step: 2, name: "Irmã Dao", style: "Chutes ao corpo que roubam o ar.", ai: ai(16, 0.4, 0.55, 0.8, 0.35, { jump: 0.06 }), special: sp("MIDDLE KICK", "kickMid"), colors: c("#e0ac69", "#111827", "#d97706", "#451a03", "#fde68a"), morph: m(true, false, false), look: { female: true, hairStyle: "rabo", hairColor: "#111827" } },
      { step: 3, name: "Somchai, o Monge das Mil Pernas", style: "Teep, middle e high kick, sempre à distância certa.", ai: ai(11, 0.5, 0.6, 0.85, 0.45, { jump: 0.08 }), special: sp("HIGH KICK", "kickHigh"), colors: c("#8d5524", "#0a0a0a", "#ea580c", "#7c2d12", "#fde047"), morph: m(true, true, false, 1), boss: true, look: { hairStyle: "careca", headgear: { kind: "mongkol", color: "#f5f5f4", trim: "#dc2626" }, bandColors: ["#dc2626"], extras: [{ kind: "sash", color: "#ea580c" }] } },
    ],
    challenge: { id: "teeps100", kind: "par", title: "100 teeps a dois", desc: "Em par: 50 teeps cada um, ao escudo do colega, com técnica. Um professor confirma os dois." },
  },
  {
    n: 5, title: "5.ª Porta", master: "Tetsuo, o Caçador de Bambu", place: "Floresta de Bambu", stage: "bambu", modality: "muaythai", icon: "🏹",
    blurb: "Entre os bambus, um caçador de mão pesada. Quando acerta, celebra com arco e flecha.",
    intro: [
      { who: "Tetsuo", text: "Sabes porque me chamam caçador? Espero. Espero… e um golpe chega." },
      { who: "Tetsuo", text: "Esta esquerda já derrubou ursos. Tu és mais pequeno do que um urso." },
    ],
    outro: [{ who: "Tetsuo", text: "Escapaste à minha flecha… O caminho segue para o castelo. O Xogum espera-te no trono." }],
    foes: [
      { step: 1, name: "Batedor Kenji", style: "Rápido nas pernas, foge e volta.", ai: ai(16, 0.4, 0.55, 0.45, 0.4, { jump: 0.1 }), special: sp("LOW KICK", "kickLow"), colors: c("#c68642", "#3f2a14", "#65a30d", "#1a2e05", "#bef264"), morph: m(true, false, false) },
      { step: 2, name: "Sombra da Floresta", style: "Contra-ataca cada erro teu.", ai: ai(14, 0.55, 0.45, 0.4, 0.45), special: sp("DIRETO", "cross"), colors: c("#5c3a21", "#0a0a0a", "#166534", "#052e16", "#86efac"), morph: m(false, true, true) },
      { step: 3, name: "Tetsuo, o Caçador de Bambu", style: "Paciente, e um gancho de esquerda que derruba.", ai: ai(11, 0.55, 0.55, 0.4, 0.5), special: sp("GANCHO", "hook"), colors: c("#a16207", "#0a0a0a", "#365314", "#1a2e05", "#fde047"), morph: m(false, true, true, 1), boss: true, look: { hairStyle: "curto", hairColor: "#0a0a0a", headgear: { kind: "faixa", color: "#65a30d" }, extras: [{ kind: "topknot", color: "#0a0a0a" }, { kind: "bow" }] } },
    ],
    challenge: { id: "prancha6", kind: "individual", title: "Nota 6 ou mais na prancha", desc: "Pede ao professor para registar a tua prancha no registo físico. A nota tem em conta a idade e o sexo.", auto: { type: "physical", exercise: "prancha", minScore: 6 } },
  },
  {
    n: 6, title: "6.ª Porta", master: "O Xogum Sem Rosto", place: "Salão do Trono", stage: "trono", modality: "muaythai", icon: "👺",
    blurb: "No salão do castelo, entre estandartes, o senhor do reino esconde a cara atrás de uma máscara.",
    intro: [
      { who: "O Xogum", text: "Chegaste ao meu trono. Poucos chegaram. Nenhum voltou a sair de pé." },
      { who: "O Xogum", text: "A minha guarda vai ensinar-te respeito. Depois, eu acabo a lição." },
    ],
    outro: [
      { who: "O Xogum", text: "…Impossível. A máscara caiu. Vai, recruta. Mas o caminho para o templo passa pela forja." },
    ],
    foes: [
      { step: 1, name: "Guarda de Aço", style: "Muralha: defende e empurra.", ai: ai(14, 0.6, 0.45, 0.35, 0.35), special: sp("TEEP", "teep"), colors: c("#c68642", "#0a0a0a", "#71717a", "#27272a", "#d4d4d8"), morph: m(true, true, true) },
      { step: 2, name: "Samurai Vermelho", style: "Ataca sem parar, em combos longos.", ai: ai(12, 0.45, 0.75, 0.45, 0.65), special: sp("MIDDLE KICK", "kickMid"), colors: c("#8d5524", "#0a0a0a", "#b91c1c", "#450a0a", "#fca5a5"), morph: m(true, true, false) },
      { step: 3, name: "Ninja da Corte", style: "Salta, voa e cai de cima.", ai: ai(12, 0.5, 0.65, 0.5, 0.5, { jump: 0.2 }), special: sp("COTOVELADA", "elbow"), colors: c("#5c3a21", "#0a0a0a", "#18181b", "#0a0a0a", "#a1a1aa"), morph: m(true, false, false) },
      { step: 4, name: "O Xogum Sem Rosto", style: "Sabe todos os golpes. No segundo round, fica furioso.", ai: ai(9, 0.6, 0.7, 0.5, 0.6, { jump: 0.08, grab: 0.2 }), special: sp("HIGH KICK", "kickHigh"), colors: c("#4a2c17", "#0a0a0a", "#7f1d1d", "#000000", "#facc15"), morph: m(true, true, true, 1), boss: true, look: { extras: [{ kind: "cape", color: "#7f1d1d" }, { kind: "mask" }, { kind: "shoulder", color: "#10b981" }] } },
    ],
    challenge: { id: "circuito10", kind: "grupo", title: "Circuito de 10 minutos sem parar", desc: "Em grupo: a turma faz um circuito de 10 minutos sem parar (o professor escolhe os exercícios). Um professor confirma para todos os presentes." },
  },
  {
    n: 7, title: "7.ª Porta", master: "Goro, o Martelo da Forja", place: "A Forja", stage: "forja", modality: "muaythai", icon: "⚒️",
    blurb: "Entre bigornas e faíscas, um ferreiro que aguenta tudo e sorri quando leva.",
    intro: [
      { who: "Goro", text: "Bate. Vá, bate! Passei a vida a levar com martelos. Os teus socos fazem-me cócegas." },
      { who: "Goro", text: "Quando te cansares de bater… é a minha vez." },
    ],
    outro: [{ who: "Goro", text: "Ha! Partiste-me o sorriso. Sobe ao templo nas nuvens. O Dragão espera por ti há muito tempo." }],
    foes: [
      { step: 1, name: "Aprendiz de Ferreiro", style: "Forte como o ferro, mas lento.", ai: ai(16, 0.35, 0.6, 0.35, 0.3), special: sp("DIRETO", "cross"), colors: c("#8d5524", "#0a0a0a", "#57534e", "#292524", "#f97316"), morph: m(false, true, true) },
      { step: 2, name: "Fole", style: "Nunca se cansa: avança sempre.", ai: ai(13, 0.4, 0.8, 0.4, 0.5, { grab: 0.25 }), special: sp("JOELHADA", "knee"), colors: c("#c68642", "#0a0a0a", "#9a3412", "#431407", "#fdba74"), morph: m(true, true, false) },
      { step: 3, name: "Goro, o Martelo da Forja", style: "Aguenta tudo e responde com o dobro.", ai: ai(10, 0.3, 0.8, 0.4, 0.55, { grab: 0.3 }), special: sp("COTOVELADA", "elbow"), colors: c("#5c3a21", "#0a0a0a", "#44403c", "#1c1917", "#f97316"), morph: m(true, true, true, 1), boss: true, look: { hairStyle: "curto", hairColor: "#1c1917", extras: [{ kind: "apron" }, { kind: "beard", color: "#1c1917" }] } },
    ],
    challenge: { id: "saco3", kind: "individual", title: "3 rounds no saco sem parar", desc: "Na escola: 3 rounds de 3 minutos no saco, sem parar. Um professor confirma." },
  },
  {
    n: 8, title: "8.ª Porta", master: "Ryu, o Dragão Ancestral", place: "Templo nas Nuvens", stage: "nuvens", modality: "muaythai", icon: "🐉",
    blurb: "Acima das nuvens, ao luar, o último mestre. Quem o vence torna-se Cavaleiro do Dragão.",
    intro: [
      { who: "Ryu", text: "Atravessaste sete portas. Vi cada um dos teus combates, recruta." },
      { who: "Ryu", text: "Treinaste no jogo… e treinaste na tua escola. É isso que faz um guerreiro." },
      { who: "Ryu", text: "Agora mostra-me tudo o que aprendeste." },
    ],
    outro: [
      { who: "Ryu", text: "Já não és recruta. Ajoelha-te… e levanta-te, Cavaleiro do Dragão." },
      { who: "Ryu", text: "O reino é teu para defender. E lembra-te: o caminho não acaba aqui. Continua a treinar." },
    ],
    foes: [
      { step: 1, name: "Guardião do Vento", style: "Chutes voadores que parecem não tocar o chão.", ai: ai(11, 0.5, 0.65, 0.65, 0.5, { jump: 0.2 }), special: sp("HIGH KICK", "kickHigh"), colors: c("#e0ac69", "#e5e7eb", "#0ea5e9", "#082f49", "#7dd3fc"), morph: m(true, false, false) },
      { step: 2, name: "Guardião da Pedra", style: "Clinch e joelhos de pedra.", ai: ai(10, 0.55, 0.65, 0.35, 0.5, { grab: 0.35 }), special: sp("JOELHADA", "knee"), colors: c("#8d5524", "#0a0a0a", "#57534e", "#1c1917", "#d6d3d1"), morph: m(true, true, true) },
      { step: 3, name: "Ryu, o Dragão Ancestral", style: "Domina as oito armas. No segundo round, desperta o dragão.", ai: ai(8, 0.62, 0.72, 0.5, 0.65, { jump: 0.1, grab: 0.25 }), special: sp("HIGH KICK", "kickHigh"), colors: c("#c68642", "#f4f4f5", "#b91c1c", "#0a0a0a", "#facc15"), morph: m(true, true, true, 1), boss: true, look: { headgear: { kind: "mongkol", color: "#f5f5f4", trim: "#b91c1c" }, bandColors: ["#b91c1c", "#facc15"], extras: [{ kind: "cape", color: "#991b1b" }, { kind: "longhair", color: "#f4f4f5" }, { kind: "beard", color: "#f4f4f5" }] } },
    ],
    challenge: null,
  },
];

export const getChapter = (n: number) => STORY.find((c2) => c2.n === n);
export const storyFoe = (n: number, step: number) => getChapter(n)?.foes.find((f) => f.step === step);
export const allStoryChallenges = (): StoryChallenge[] => STORY.flatMap((c2) => (c2.challenge ? [c2.challenge] : []));
export const storyChallenge = (id: string) => allStoryChallenges().find((x) => x.id === id);
/** Capítulo a que pertence um desafio (o desafio abre o capítulo seguinte). */
export const challengeChapter = (id: string) => STORY.find((c2) => c2.challenge?.id === id)?.n ?? null;

/** Dificuldade: os lutadores ficam mais fortes capítulo a capítulo, à volta do nível de quem joga. */
const CHAPTER_OFFSET = [-2.5, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
export function storyFoeAttrs(player: ArenaAttributes, chapter: number, foe: StoryFoe): ArenaAttributes {
  const avg = (player.tecnico + player.tatico + player.fisico + player.mental + player.teorico) / 5;
  const v = Math.max(1, Math.min(10, avg + (CHAPTER_OFFSET[chapter] ?? 0) + (foe.boss ? 1 : (foe.step - 2) * 0.4)));
  return { tecnico: v, tatico: v, fisico: v, mental: v, teorico: v };
}
export function storyFoeAsTier(f: StoryFoe): CpuTier {
  return { tier: 0, name: f.name, style: f.style, attrs: { tecnico: 5, tatico: 5, fisico: 5, mental: 5, teorico: 5 }, ai: f.ai, special: f.special, colors: f.colors, morph: f.morph };
}
/** Pontos de Arena: vencer dá mais à medida que a história avança; o mestre vale o dobro. */
export function storyPoints(won: boolean, chapter: number, boss: boolean): number {
  if (!won) return 2;
  const base = 8 + chapter * 2;
  return boss ? base * 2 : base;
}

// ------------------------------------------------------------------ progresso

export type StoryProgress = {
  /** Vitórias por capítulo e passo. */
  wins: Record<number, Record<number, number>>;
  /** Desafios cumpridos (confirmados ou automáticos). */
  challenges: Set<string>;
};
export type ChapterState = {
  n: number;
  /** Aberto para jogar. */
  open: boolean;
  /** Mestre vencido. */
  beaten: boolean;
  /** Passos vencidos (1…). */
  stepsWon: number[];
  /** Próximo passo a jogar (o primeiro por vencer; os passos abrem por ordem). */
  nextStep: number | null;
  /** O desafio deste capítulo já foi cumprido? */
  challengeDone: boolean;
};

export function chapterStates(p: StoryProgress): ChapterState[] {
  const out: ChapterState[] = [];
  for (const ch of STORY) {
    const prev = out[out.length - 1];
    const prevCh = ch.n > 0 ? getChapter(ch.n - 1) : null;
    const open = ch.n === 0 || (!!prev?.beaten && (!prevCh?.challenge || p.challenges.has(prevCh.challenge.id)));
    const w = p.wins[ch.n] ?? {};
    const stepsWon = ch.foes.filter((f) => (w[f.step] ?? 0) > 0).map((f) => f.step);
    const boss = ch.foes.find((f) => f.boss)!;
    const beaten = (w[boss.step] ?? 0) > 0;
    const nextStep = ch.foes.find((f) => !stepsWon.includes(f.step))?.step ?? null;
    out.push({ n: ch.n, open, beaten, stepsWon, nextStep, challengeDone: !!ch.challenge && p.challenges.has(ch.challenge.id) });
  }
  return out;
}
/** Um passo pode jogar-se se o capítulo está aberto e os passos anteriores foram vencidos. */
export function stepOpen(states: ChapterState[], n: number, step: number): boolean {
  const s = states.find((x) => x.n === n);
  if (!s?.open) return false;
  for (let i = 1; i < step; i++) if (!s.stepsWon.includes(i)) return false;
  return true;
}
