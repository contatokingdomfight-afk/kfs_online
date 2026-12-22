"use server";

import { revalidatePath } from "next/cache";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { adminPermissionError } from "@/lib/permissions/assert";
import { schoolAccessErrorForStudent } from "@/lib/school-scope";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { storyChallenge } from "@/lib/fighter/arena/story";
import { saveChallengeDone } from "@/lib/fighter/arena/story.server";

async function guard(): Promise<{ error?: string; userId?: string }> {
  const dbUser = await getCurrentDbUser();
  // Modo História em teste: só admins.
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Só os admins podem confirmar desafios (Modo História em teste)." };
  const permErr = await adminPermissionError("admin:alunos:write");
  if (permErr) return { error: permErr };
  return { userId: dbUser.id };
}

/**
 * Confirma um desafio do Modo História para vários alunos (qualquer professor ou admin).
 * Em par, cada entrada pode trazer o colega, que também fica com o desafio cumprido.
 */
export async function confirmStoryChallenge(input: {
  challengeId: string;
  entries: { studentId: string; partnerStudentId?: string | null }[];
  doneOn: string;
  lessonId?: string | null;
}): Promise<{ error?: string; saved?: number }> {
  const g = await guard();
  if (g.error) return { error: g.error };
  const ch = storyChallenge(String(input?.challengeId ?? ""));
  if (!ch) return { error: "Desafio desconhecido." };
  const day = String(input?.doneOn ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > new Date().toISOString().slice(0, 10)) return { error: "Data inválida." };
  const entries = (input?.entries ?? []).filter((e) => typeof e?.studentId === "string" && e.studentId).slice(0, 200);
  if (entries.length === 0) return { error: "Escolhe pelo menos um aluno." };
  if (ch.kind === "par" && entries.some((e) => !e.partnerStudentId)) return { error: "Num desafio em par, escolhe o colega de cada aluno." };
  for (const id of new Set(entries.flatMap((e) => [e.studentId, e.partnerStudentId].filter(Boolean) as string[]))) {
    const err = await schoolAccessErrorForStudent(id);
    if (err) return { error: err };
  }
  try {
    const res = await saveChallengeDone({ challengeId: ch.id, entries, doneOn: day, lessonId: input.lessonId ?? null, confirmedByUserId: g.userId! });
    revalidatePath("/coach/historia");
    revalidatePath("/coach/aula");
    return { saved: res.saved };
  } catch (e) {
    console.error("[story] confirmar:", e instanceof Error ? e.message : e);
    return { error: "Não foi possível guardar." };
  }
}

/** Anula uma confirmação (engano no aluno ou no desafio). */
export async function undoStoryChallenge(id: string): Promise<{ error?: string }> {
  const g = await guard();
  if (g.error) return { error: g.error };
  const admin = getAdminClientOrNull().client;
  if (!admin) return { error: "Configuração do servidor em falta." };
  const { data } = await admin.from("StoryChallengeDone").select("studentId").eq("id", String(id)).maybeSingle();
  const sid = (data as { studentId?: string } | null)?.studentId;
  if (!sid) return { error: "Confirmação não encontrada." };
  const err = await schoolAccessErrorForStudent(sid);
  if (err) return { error: err };
  const { error } = await admin.from("StoryChallengeDone").delete().eq("id", String(id));
  if (error) return { error: "Não foi possível anular." };
  revalidatePath("/coach/historia");
  return {};
}
