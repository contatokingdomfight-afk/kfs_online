"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import {
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  unlockLabel,
} from "@/lib/fighter/catalog";
import { STYLE_KEYS, lockedStyle, styleOption, type FighterStyle } from "@/lib/fighter/style";
import { loadFighterAvatar, loadUnlockContext } from "@/lib/fighter/fighter.server";

export type SaveFighterLookInput = {
  skinTone: string;
  hairStyle: string;
  hairColor: string;
  style: FighterStyle;
};

export type SaveFighterLookResult = { error?: string; success?: boolean };

/** O aluno grava a aparência e as peças equipadas; tudo é validado contra o catálogo e o progresso real. */
export async function saveFighterLook(input: SaveFighterLookInput): Promise<SaveFighterLookResult> {
  const studentId = await getCurrentStudentId();
  if (!studentId) return { error: "Sessão inválida. Faz login como aluno." };

  if (!SKIN_TONES.some((s) => s.id === input.skinTone)) return { error: "Tom de pele inválido." };
  if (!HAIR_STYLES.some((h) => h.id === input.hairStyle)) return { error: "Cabelo inválido." };
  if (!HAIR_COLORS.some((h) => h.id === input.hairColor)) return { error: "Cor de cabelo inválida." };

  const supabase = await createClient();
  const ctx = await loadUnlockContext(supabase, studentId);
  const style = {} as FighterStyle;
  for (const k of STYLE_KEYS) {
    const option = styleOption(k, input.style?.[k]);
    if (!option) return { error: "Escolha inválida no armário." };
    style[k] = option.id;
  }

  const avatar = await loadFighterAvatar(studentId, { create: true });
  if (!avatar.persisted) return { error: "O Fighter ainda não está ativo. Tenta mais tarde." };
  const locked = lockedStyle(style, ctx, avatar.style);
  if (locked?.unlock) return { error: `«${locked.label}» ainda está bloqueado: ${unlockLabel(locked.unlock)}.` };

  const db = getAdminClientOrNull().client;
  if (!db) return { error: "Configuração do servidor em falta." };
  const { error } = await db
    .from("FighterAvatar")
    .update({
      skinTone: input.skinTone,
      hairStyle: input.hairStyle,
      hairColor: input.hairColor,
      equipped: { ...avatar.equipped, estilo: style },
      updatedAt: new Date().toISOString(),
    })
    .eq("studentId", studentId);
  if (error) {
    console.error("[fighter] saveFighterLook:", error.message);
    return { error: "Não foi possível gravar. Tenta de novo." };
  }

  revalidatePath("/dashboard/fighter");
  return { success: true };
}
