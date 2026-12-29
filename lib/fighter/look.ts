import {
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  getTrait,
  type HairStyleId,
  type SignatureLimb,
  type WardrobeSlot,
} from "./catalog";
import type { FighterLook } from "./pixel-fighter";
import { lookStyle, styleHex, type FighterStyle } from "./style";

/** Dados do avatar tal como vêm da base de dados (ou do formulário do aluno). */
export type FighterAvatarState = {
  signatureCode: number;
  skinTone: string;
  hairStyle: string;
  hairColor: string;
  equipped: Record<WardrobeSlot, string>;
  style: FighterStyle;
};

/** Junta aparência, peças equipadas, grau real e traços do coach no aspeto final do lutador. */
export function buildFighterLook(
  avatar: Omit<FighterAvatarState, "signatureCode" | "equipped">,
  traitCodes: string[],
  bandColors: string[] | null,
  opts: { legend?: boolean } = {}
): FighterLook {
  const skin = SKIN_TONES.find((s) => s.id === avatar.skinTone)?.hex ?? SKIN_TONES[2].hex;
  const hairStyle = (HAIR_STYLES.find((h) => h.id === avatar.hairStyle)?.id ?? "curto") as HairStyleId;
  const hairColor = HAIR_COLORS.find((h) => h.id === avatar.hairColor)?.hex ?? HAIR_COLORS[0].hex;

  const st = avatar.style, headColor = styleHex("headColor", st);

  const traits = new Set(traitCodes);
  const limbs = [...new Set(traitCodes.map((c) => getTrait(c)?.limb).filter(Boolean))] as SignatureLimb[];

  return {
    skin,
    hairStyle,
    hairColor,
    gloves: styleHex("gloves", st),
    shorts: styleHex("shorts", st),
    shortsTrim: styleHex("trim", st),
    headgear: st.head === "faixa" || st.head === "mongkol" ? { kind: st.head, color: headColor, trim: st.headColor === "branco" ? "#dc2626" : "#f4f4f5" } : null,
    aura: st.aura !== "nada" ? styleHex("aura", st) : opts.legend ? "#facc15" : null,
    // O prajied escolhido (ou nenhum) toma o lugar da braçadeira do grau.
    bandColors: st.prajied === "grau" && bandColors && bandColors.length > 0 ? bandColors : null,
    morph: {
      legs: traits.has("pernas_fortes"),
      arms: traits.has("bracos_fortes"),
      shoulders: traits.has("ombros_largos"),
      height: traits.has("alto") ? 1 : traits.has("baixo") ? -1 : 0,
    },
    limbs,
    female: st.body === "top",
    style: lookStyle(st, hairColor),
  };
}
