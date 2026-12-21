"use server";

import { revalidatePath } from "next/cache";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { adminPermissionError } from "@/lib/permissions/assert";
import { schoolAccessErrorForStudent } from "@/lib/school-scope";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { MAX_SIGNATURE_TECHNIQUES, TRAITS, getTrait } from "@/lib/fighter/catalog";

export type ToggleTraitResult = { error?: string; codes?: string[] };

/** Coach/admin liga ou desliga um traço (técnica de assinatura ou morfologia) no Fighter do aluno. */
export async function toggleFighterTrait(studentId: string, code: string, on: boolean): Promise<ToggleTraitResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser) return { error: "Sessão inválida." };
  if (dbUser.role !== "COACH" && dbUser.role !== "ADMIN") return { error: "Sem permissão." };
  const permErr = await adminPermissionError("admin:alunos:write");
  if (permErr) return { error: permErr };
  if (!studentId) return { error: "Aluno em falta." };
  const schoolErr = await schoolAccessErrorForStudent(studentId);
  if (schoolErr) return { error: schoolErr };

  const trait = getTrait(code);
  if (!trait) return { error: "Traço inválido." };

  const db = getAdminClientOrNull().client;
  if (!db) return { error: "Configuração do servidor em falta." };

  const { data: rows, error: readErr } = await db.from("FighterTrait").select("code").eq("studentId", studentId);
  if (readErr) {
    console.error("[fighter] toggleFighterTrait read:", readErr.message);
    return { error: "O Fighter ainda não está ativo." };
  }
  const current = new Set((rows ?? []).map((r) => r.code as string));

  if (on) {
    if (trait.kind === "TECNICA") {
      const techniques = [...current].filter((c) => getTrait(c)?.kind === "TECNICA");
      if (!current.has(code) && techniques.length >= MAX_SIGNATURE_TECHNIQUES) {
        return { error: `Máximo de ${MAX_SIGNATURE_TECHNIQUES} técnicas de assinatura. Tira uma primeiro.` };
      }
    }
    if (trait.group) {
      const rivals = TRAITS.filter((t) => t.group === trait.group && t.code !== code).map((t) => t.code);
      if (rivals.some((r) => current.has(r))) {
        await db.from("FighterTrait").delete().eq("studentId", studentId).in("code", rivals);
        rivals.forEach((r) => current.delete(r));
      }
    }
    const { error } = await db
      .from("FighterTrait")
      .upsert({ studentId, code, kind: trait.kind, createdByUserId: dbUser.id }, { onConflict: "studentId,code", ignoreDuplicates: true });
    if (error) {
      console.error("[fighter] toggleFighterTrait insert:", error.message);
      return { error: "Não foi possível gravar." };
    }
    current.add(code);
  } else {
    const { error } = await db.from("FighterTrait").delete().eq("studentId", studentId).eq("code", code);
    if (error) {
      console.error("[fighter] toggleFighterTrait delete:", error.message);
      return { error: "Não foi possível gravar." };
    }
    current.delete(code);
  }

  revalidatePath(`/coach/alunos/${studentId}/fighter`);
  revalidatePath("/dashboard/fighter");
  return { codes: [...current] };
}
