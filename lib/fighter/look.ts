import {
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  getTrait,
  getWardrobeItem,
  type HairStyleId,
  type SignatureLimb,
  type WardrobeSlot,
} from "./catalog";
import type { FighterLook } from "./pixel-fighter";

/** Dados do avatar tal como vêm da base de dados (ou do formulário do aluno). */
export type FighterAvatarState = {
  signatureCode: number;
  skinTone: string;
  hairStyle: string;
  hairColor: string;
  equipped: Record<WardrobeSlot, string>;
};

/** Junta aparência, peças equipadas, grau real e traços do coach no aspeto final do lutador. */
export function buildFighterLook(
  avatar: Omit<FighterAvatarState, "signatureCode">,
  traitCodes: string[],
  bandColors: string[] | null,
  opts: { legend?: boolean } = {}
): FighterLook {
  const skin = SKIN_TONES.find((s) => s.id === avatar.skinTone)?.hex ?? SKIN_TONES[2].hex;
  const hairStyle = (HAIR_STYLES.find((h) => h.id === avatar.hairStyle)?.id ?? "curto") as HairStyleId;
  const hairColor = HAIR_COLORS.find((h) => h.id === avatar.hairColor)?.hex ?? HAIR_COLORS[0].hex;

  const gloves = getWardrobeItem(avatar.equipped.luvas);
  const shorts = getWardrobeItem(avatar.equipped.calcoes);
  const head = getWardrobeItem(avatar.equipped.cabeca);
  const fx = getWardrobeItem(avatar.equipped.efeito);

  const traits = new Set(traitCodes);
  const limbs = [...new Set(traitCodes.map((c) => getTrait(c)?.limb).filter(Boolean))] as SignatureLimb[];

  return {
    skin,
    hairStyle,
    hairColor,
    gloves: gloves?.color ?? "#dc2626",
    shorts: shorts?.color ?? "#1d4ed8",
    shortsTrim: shorts?.trim ?? "#facc15",
    headgear: head?.headgear ? { kind: head.headgear, color: head.color ?? "#dc2626", trim: head.trim } : null,
    aura: fx?.color ?? (opts.legend ? "#facc15" : null),
    bandColors: bandColors && bandColors.length > 0 ? bandColors : null,
    morph: {
      legs: traits.has("pernas_fortes"),
      arms: traits.has("bracos_fortes"),
      shoulders: traits.has("ombros_largos"),
      height: traits.has("alto") ? 1 : traits.has("baixo") ? -1 : 0,
    },
    limbs,
  };
}
