"use server";

import { revalidatePath } from "next/cache";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { adminPermissionError } from "@/lib/permissions/assert";
import { schoolAccessErrorForStudent } from "@/lib/school-scope";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { customScore, physicalExercise, physicalScore } from "@/lib/physical-training/exercises";
import { loadPhysicalStudentInfo, loadSchoolExercises, notifyPhysicalLogs } from "@/lib/physical-training/logs.server";

async function guard(studentId: string): Promise<{ error?: string; userId?: string }> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || (dbUser.role !== "COACH" && dbUser.role !== "ADMIN")) return { error: "Sem permissão." };
  const permErr = await adminPermissionError("admin:alunos:write");
  if (permErr) return { error: permErr };
  const schoolErr = await schoolAccessErrorForStudent(studentId);
  if (schoolErr) return { error: schoolErr };
  return { userId: dbUser.id };
}

/**
 * Lança (ou corrige) um registo físico na ficha do aluno: treino fora da aula, ou um valor antigo
 * mal escrito. Um registo por exercício e dia: gravar no mesmo dia substitui.
 */
export async function savePhysicalLogForStudent(input: { studentId: string; exercise: string; value: number; date: string }): Promise<{ error?: string; score?: number }> {
  const studentId = String(input?.studentId ?? "").trim();
  const exerciseId = String(input?.exercise ?? "").trim();
  const day = String(input?.date ?? "").slice(0, 10);
  const value = Math.round(Number(input?.value) * 10) / 10;
  if (!studentId || !exerciseId || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Dados inválidos." };
  if (!(value > 0) || value > 10000) return { error: "Indica um valor válido." };
  const today = new Date().toISOString().slice(0, 10);
  if (day > today) return { error: "A data não pode ser no futuro." };
  const g = await guard(studentId);
  if (g.error) return { error: g.error };
  const admin = getAdminClientOrNull().client;
  if (!admin) return { error: "Configuração do servidor em falta." };

  const { data: st } = await admin.from("Student").select("schoolId").eq("id", studentId).maybeSingle();
  const schoolId = (st as { schoolId?: string | null } | null)?.schoolId ?? null;
  const custom = physicalExercise(exerciseId) ? null : (await loadSchoolExercises(schoolId, admin)).find((x) => x.id === exerciseId) ?? null;
  if (!physicalExercise(exerciseId) && !custom) return { error: "Exercício desconhecido." };
  const info = (await loadPhysicalStudentInfo([studentId], admin))[studentId];
  const score = custom ? customScore(custom, value, info?.age ?? null, info?.sex ?? null) : physicalScore(exerciseId, value, info?.age ?? null, info?.sex ?? null);
  if (score == null) return { error: "Não foi possível calcular a nota." };

  const { data: before } = await admin.from("PhysicalTrainingLog").select("value").eq("studentId", studentId).eq("exercise", exerciseId).eq("performedOn", day).maybeSingle();
  const { error } = await admin.from("PhysicalTrainingLog").upsert(
    { studentId, schoolId, exercise: exerciseId, value, score, performedOn: day, lessonId: null, createdByUserId: g.userId },
    { onConflict: "studentId,exercise,performedOn" },
  );
  if (error) { console.error("[physical-log] ficha:", error.message); return { error: "Não foi possível guardar." }; }
  // Avisa o aluno só se o registo é recente (últimos 30 dias, conta no Físico) e mudou.
  const recent = Date.now() - new Date(`${day}T12:00:00Z`).getTime() <= 30 * 86_400_000;
  if (recent && Number((before as { value?: number } | null)?.value) !== value) await notifyPhysicalLogs([{ studentId, exercise: exerciseId, value, score }], admin);
  revalidatePath(`/coach/alunos/${studentId}/registo-fisico`);
  return { score };
}

/** Apaga um registo físico (ex.: lançado no aluno errado). */
export async function deletePhysicalLog(input: { studentId: string; logId: string }): Promise<{ error?: string }> {
  const studentId = String(input?.studentId ?? "").trim();
  const logId = String(input?.logId ?? "").trim();
  if (!studentId || !logId) return { error: "Dados inválidos." };
  const g = await guard(studentId);
  if (g.error) return { error: g.error };
  const admin = getAdminClientOrNull().client;
  if (!admin) return { error: "Configuração do servidor em falta." };
  const { error } = await admin.from("PhysicalTrainingLog").delete().eq("id", logId).eq("studentId", studentId);
  if (error) return { error: "Não foi possível apagar." };
  revalidatePath(`/coach/alunos/${studentId}/registo-fisico`);
  return {};
}
