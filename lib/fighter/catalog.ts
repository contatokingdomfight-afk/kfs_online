/**
 * Catálogos do Fighter (avatar pixel do aluno). Sem dependências de servidor: usado também no cliente.
 * A aparência é escolha do aluno; as peças do armário desbloqueiam com o progresso real;
 * os traços (técnica de assinatura, morfologia) só o coach marca.
 */

export const SKIN_TONES = [
  { id: "s1", label: "Muito clara", hex: "#f3d2b8" },
  { id: "s2", label: "Clara", hex: "#e6b48f" },
  { id: "s3", label: "Média", hex: "#c68a5c" },
  { id: "s4", label: "Morena", hex: "#a0663e" },
  { id: "s5", label: "Escura", hex: "#7a4a2a" },
  { id: "s6", label: "Muito escura", hex: "#4f2f1c" },
] as const;

export const HAIR_STYLES = [
  { id: "curto", label: "Curto" },
  { id: "rapado", label: "Rapado" },
  { id: "careca", label: "Careca" },
  { id: "moicano", label: "Moicano" },
  { id: "rabo", label: "Rabo-de-cavalo" },
  { id: "afro", label: "Afro" },
  { id: "degrade", label: "Degradê" },
  { id: "espetado", label: "Espetado" },
  { id: "trancas", label: "Tranças" },
  { id: "dreads", label: "Dreads" },
  { id: "comprido", label: "Comprido" },
  { id: "coque", label: "Coque" },
] as const;
/** Cabelos que entram no aspeto inicial (os seis de sempre: os alunos que não mexeram no Fighter ficam iguais). */
const INITIAL_HAIRS = 6;

export const HAIR_COLORS = [
  { id: "h1", label: "Preto", hex: "#1f1a17" },
  { id: "h2", label: "Castanho", hex: "#5a3a22" },
  { id: "h3", label: "Louro", hex: "#d6b46a" },
  { id: "h4", label: "Ruivo", hex: "#b4532a" },
  { id: "h5", label: "Grisalho", hex: "#9ca3af" },
  { id: "h6", label: "Roxo", hex: "#7c3aed" },
  { id: "h7", label: "Platinado", hex: "#f1e9d2" },
  { id: "h8", label: "Vermelho", hex: "#dc2626" },
  { id: "h9", label: "Rosa", hex: "#ec4899" },
  { id: "h10", label: "Azul", hex: "#1d4ed8" },
  { id: "h11", label: "Verde", hex: "#16a34a" },
] as const;

export type SkinToneId = (typeof SKIN_TONES)[number]["id"];
export type HairStyleId = (typeof HAIR_STYLES)[number]["id"];
export type HairColorId = (typeof HAIR_COLORS)[number]["id"];

// ---------------------------------------------------------------- Armário

export type WardrobeSlot = "luvas" | "calcoes" | "cabeca" | "efeito";
export type Rarity = "comum" | "rara" | "epica" | "lendaria";

export type UnlockRule =
  | { kind: "free" }
  | { kind: "level"; min: number }
  | { kind: "classes"; min: number }
  | { kind: "weeks"; min: number }
  | { kind: "grade" }
  /** Ganhou um torneio da Arena. */ | { kind: "trophy" };

export type WardrobeItem = {
  id: string;
  slot: WardrobeSlot;
  label: string;
  rarity: Rarity;
  /** Cor principal (luvas/calções/efeito) ou estilo (cabeça). */
  color?: string;
  trim?: string;
  headgear?: "faixa" | "mongkol";
  unlock: UnlockRule;
};

export const WARDROBE_SLOTS: { id: WardrobeSlot; label: string }[] = [
  { id: "luvas", label: "Luvas" },
  { id: "calcoes", label: "Calções" },
  { id: "cabeca", label: "Cabeça" },
  { id: "efeito", label: "Efeito" },
];

export const WARDROBE: WardrobeItem[] = [
  { id: "luvas_vermelhas", slot: "luvas", label: "Luvas vermelhas", rarity: "comum", color: "#dc2626", unlock: { kind: "free" } },
  { id: "luvas_azuis", slot: "luvas", label: "Luvas azuis", rarity: "comum", color: "#2563eb", unlock: { kind: "free" } },
  { id: "luvas_pretas", slot: "luvas", label: "Luvas pretas", rarity: "rara", color: "#27272a", unlock: { kind: "level", min: 5 } },
  { id: "luvas_brancas", slot: "luvas", label: "Luvas brancas", rarity: "epica", color: "#f4f4f5", unlock: { kind: "classes", min: 50 } },
  { id: "luvas_douradas", slot: "luvas", label: "Luvas douradas", rarity: "lendaria", color: "#eab308", unlock: { kind: "level", min: 15 } },

  { id: "calcoes_azuis", slot: "calcoes", label: "Calções azuis", rarity: "comum", color: "#1d4ed8", trim: "#facc15", unlock: { kind: "free" } },
  { id: "calcoes_vermelhos", slot: "calcoes", label: "Calções vermelhos", rarity: "comum", color: "#b91c1c", trim: "#f4f4f5", unlock: { kind: "free" } },
  { id: "calcoes_pretos", slot: "calcoes", label: "Calções pretos", rarity: "rara", color: "#18181b", trim: "#f97316", unlock: { kind: "level", min: 3 } },
  { id: "calcoes_sintra", slot: "calcoes", label: "Calções Sintra", rarity: "epica", color: "#166534", trim: "#eab308", unlock: { kind: "weeks", min: 3 } },
  { id: "calcoes_dourados", slot: "calcoes", label: "Calções dourados", rarity: "lendaria", color: "#ca8a04", trim: "#18181b", unlock: { kind: "level", min: 10 } },

  { id: "cabeca_nada", slot: "cabeca", label: "Nada", rarity: "comum", unlock: { kind: "free" } },
  { id: "cabeca_faixa", slot: "cabeca", label: "Faixa", rarity: "rara", headgear: "faixa", color: "#dc2626", unlock: { kind: "classes", min: 10 } },
  { id: "cabeca_mongkol", slot: "cabeca", label: "Mongkol", rarity: "epica", headgear: "mongkol", color: "#f4f4f5", trim: "#dc2626", unlock: { kind: "grade" } },

  { id: "efeito_nada", slot: "efeito", label: "Nenhum", rarity: "comum", unlock: { kind: "free" } },
  { id: "efeito_aura_laranja", slot: "efeito", label: "Aura de fogo", rarity: "epica", color: "#f97316", unlock: { kind: "level", min: 8 } },
  { id: "efeito_aura_dourada", slot: "efeito", label: "Aura dourada", rarity: "lendaria", color: "#facc15", unlock: { kind: "level", min: 20 } },
];

export const DEFAULT_EQUIPPED: Record<WardrobeSlot, string> = {
  luvas: "luvas_vermelhas",
  calcoes: "calcoes_azuis",
  cabeca: "cabeca_nada",
  efeito: "efeito_nada",
};

export type UnlockContext = {
  level: number;
  totalClasses: number;
  consecutiveWeeks: number;
  /** Já tem um grau atribuído (exame ou migração) em alguma modalidade. */
  hasGrade: boolean;
  /** Torneios da Arena ganhos. */
  trophies?: number;
  /** Lendas da escola: o armário inteiro está desbloqueado. */
  everything?: boolean;
};

export function isUnlocked(rule: UnlockRule, ctx: UnlockContext): boolean {
  if (ctx.everything) return true;
  switch (rule.kind) {
    case "free":
      return true;
    case "level":
      return ctx.level >= rule.min;
    case "classes":
      return ctx.totalClasses >= rule.min;
    case "weeks":
      return ctx.consecutiveWeeks >= rule.min;
    case "grade":
      return ctx.hasGrade;
    case "trophy":
      return (ctx.trophies ?? 0) > 0;
  }
}

export function unlockLabel(rule: UnlockRule): string {
  switch (rule.kind) {
    case "free":
      return "Disponível";
    case "level":
      return `Nível ${rule.min}`;
    case "classes":
      return `${rule.min} aulas`;
    case "weeks":
      return `${rule.min} semanas seguidas`;
    case "grade":
      return "Primeiro grau";
    case "trophy":
      return "Ganhar um torneio";
  }
}

export function getWardrobeItem(id: string | null | undefined): WardrobeItem | undefined {
  return id ? WARDROBE.find((i) => i.id === id) : undefined;
}

/** Equipamento efetivo: o gravado quando existe, é do slot certo e está desbloqueado; senão o padrão. */
export function resolveEquipped(
  raw: Record<string, unknown> | null | undefined,
  ctx: UnlockContext | null
): Record<WardrobeSlot, string> {
  const out = { ...DEFAULT_EQUIPPED };
  for (const slot of Object.keys(out) as WardrobeSlot[]) {
    const item = getWardrobeItem(typeof raw?.[slot] === "string" ? (raw[slot] as string) : null);
    if (item && item.slot === slot && (!ctx || isUnlocked(item.unlock, ctx))) out[slot] = item.id;
  }
  return out;
}

// ---------------------------------------------------------------- Traços (coach)

export type TraitKind = "TECNICA" | "MORFOLOGIA";
export type SignatureLimb = "perna" | "joelho" | "cotovelo" | "braco";

export type TraitDef = {
  code: string;
  kind: TraitKind;
  label: string;
  /** Título mostrado ao aluno, ex. «Especialista em Teep». */
  title: string;
  limb?: SignatureLimb;
  /** Traços do mesmo grupo excluem-se (ex. alto/baixo). */
  group?: string;
};

export const MAX_SIGNATURE_TECHNIQUES = 2;

export const TRAITS: TraitDef[] = [
  { code: "teep", kind: "TECNICA", label: "Teep", title: "Especialista em Teep", limb: "perna" },
  { code: "low_kick", kind: "TECNICA", label: "Low kick", title: "Corta-pernas", limb: "perna" },
  { code: "middle_kick", kind: "TECNICA", label: "Middle kick", title: "Chicote ao corpo", limb: "perna" },
  { code: "high_kick", kind: "TECNICA", label: "High kick", title: "Pontapé de cabeça", limb: "perna" },
  { code: "joelhada", kind: "TECNICA", label: "Joelhada", title: "Joelho de ferro", limb: "joelho" },
  { code: "cotovelada", kind: "TECNICA", label: "Cotovelada", title: "Cotovelo afiado", limb: "cotovelo" },
  { code: "jab", kind: "TECNICA", label: "Jab", title: "Jab certeiro", limb: "braco" },
  { code: "direto", kind: "TECNICA", label: "Direto", title: "Mão pesada", limb: "braco" },
  { code: "gancho", kind: "TECNICA", label: "Gancho", title: "Gancho perigoso", limb: "braco" },
  { code: "uppercut", kind: "TECNICA", label: "Uppercut", title: "Uppercut traiçoeiro", limb: "braco" },
  { code: "clinch", kind: "TECNICA", label: "Clinch", title: "Rei do clinch", limb: "braco" },

  { code: "pernas_fortes", kind: "MORFOLOGIA", label: "Pernas fortes", title: "Pernas de aço" },
  { code: "bracos_fortes", kind: "MORFOLOGIA", label: "Braços fortes", title: "Braços de ferro" },
  { code: "ombros_largos", kind: "MORFOLOGIA", label: "Ombros largos", title: "Ombros largos" },
  { code: "alto", kind: "MORFOLOGIA", label: "Alto", title: "Gigante", group: "altura" },
  { code: "baixo", kind: "MORFOLOGIA", label: "Baixo e compacto", title: "Compacto", group: "altura" },
];

export function getTrait(code: string): TraitDef | undefined {
  return TRAITS.find((t) => t.code === code);
}

// ---------------------------------------------------------------- Marca única

/** Pares [frente, fundo] da Marca. */
export const EMBLEM_PALETTES: [string, string][] = [
  ["#f97316", "#1c1917"],
  ["#facc15", "#1e3a8a"],
  ["#22c55e", "#14532d"],
  ["#ef4444", "#f5f5f4"],
  ["#38bdf8", "#0c4a6e"],
  ["#a855f7", "#2e1065"],
  ["#f4f4f5", "#b91c1c"],
  ["#eab308", "#18181b"],
  ["#14b8a6", "#042f2e"],
  ["#fb7185", "#4c0519"],
  ["#f4f4f5", "#1d4ed8"],
  ["#84cc16", "#1a2e05"],
];

export const EMBLEM_BITS = 15;
export const EMBLEM_CODE_SPACE = EMBLEM_PALETTES.length << EMBLEM_BITS;

function popcount(n: number): number {
  let c = 0;
  for (let x = n; x; x &= x - 1) c++;
  return c;
}

/** Emblemas demasiado vazios ou cheios não se distinguem bem: ficam fora do sorteio. */
export function isGoodEmblemCode(code: number): boolean {
  const bits = code & ((1 << EMBLEM_BITS) - 1);
  const p = popcount(bits);
  return p >= 6 && p <= 11;
}

/** Grelha 5×5 (true = pixel aceso), simétrica na vertical, e cores da Marca. */
export function decodeEmblem(code: number): { grid: boolean[][]; fg: string; bg: string } {
  const bits = code & ((1 << EMBLEM_BITS) - 1);
  const [fg, bg] = EMBLEM_PALETTES[(code >>> EMBLEM_BITS) % EMBLEM_PALETTES.length];
  const grid: boolean[][] = [];
  for (let y = 0; y < 5; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < 5; x++) {
      const col = x < 3 ? x : 4 - x;
      row.push(((bits >> (y * 3 + col)) & 1) === 1);
    }
    grid.push(row);
  }
  return { grid, fg, bg };
}

/** Número curto e legível da Marca (ex. «#0A3F7»), para o aluno a reconhecer. */
export function emblemTag(code: number): string {
  return `#${code.toString(16).toUpperCase().padStart(5, "0")}`;
}

// ---------------------------------------------------------------- Aspeto inicial

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Aspeto inicial: o cabelo varia por aluno; o tom de pele começa neutro e é sempre escolha do aluno
 * (não se sorteia a aparência física de ninguém).
 */
export function defaultLookFor(studentId: string): { skinTone: SkinToneId; hairStyle: HairStyleId; hairColor: HairColorId } {
  const h = hashString(studentId);
  return {
    skinTone: "s3",
    hairStyle: HAIR_STYLES[(h >>> 8) % INITIAL_HAIRS].id,
    // Cabelos mais comuns primeiro (preto/castanho/louro).
    hairColor: HAIR_COLORS[(h >>> 16) % 3].id,
  };
}
