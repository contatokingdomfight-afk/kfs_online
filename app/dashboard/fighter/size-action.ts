"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { WEIGHT_KG, bodyOf, toCm } from "@/lib/fighter/arena/body";
import type { BodyShape } from "@/lib/fighter/pixel-fighter";

export type SaveFighterSizeResult = { error?: string; body?: BodyShape | null };

/** Altura e peso pedidos na Arena: ficam na ficha do aluno (só estes dois campos) e dão o tamanho ao Fighter. */
export async function saveFighterSize(heightCm: number, weightKg: number): Promise<SaveFighterSizeResult> {
  const studentId = await getCurrentStudentId();
  if (!studentId) return { error: "Sessão inválida. Faz login como aluno." };
  const height = toCm(heightCm), weight = Math.round((Number(weightKg) || 0) * 10) / 10;
  if (!height) return { error: "Altura inválida." };
  if (weight < WEIGHT_KG.min || weight > WEIGHT_KG.max) return { error: "Peso inválido." };

  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase.from("StudentProfile").select("id").eq("studentId", studentId).maybeSingle();
  const row = { heightCm: height, weightKg: weight, updatedAt: new Date().toISOString() };
  const { error } = readError ? { error: readError }
    : existing ? await supabase.from("StudentProfile").update(row).eq("id", existing.id)
    : await supabase.from("StudentProfile").insert({ id: crypto.randomUUID(), studentId, ...row });
  if (error) {
    console.error("[fighter] saveFighterSize:", error.message);
    return { error: "Não foi possível gravar. Tenta de novo." };
  }
  revalidatePath("/dashboard/perfil");
  return { body: bodyOf(height, weight) };
}
