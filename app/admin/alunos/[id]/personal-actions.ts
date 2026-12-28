"use server";

import { revalidatePath } from "next/cache";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { loadPersonalCoachOptions } from "@/lib/personal-training";
import { adminPermissionError } from "@/lib/permissions/assert";
import { schoolAccessErrorForStudent } from "@/lib/school-scope";
import { createAdminClient } from "@/lib/supabase/admin";

export type PersonalCoachResult = { error?: string; ok?: boolean } | null;

/** Liga o aluno ao professor das aulas personal (vazio = sem professor). */
export async function setStudentPersonalCoach(_prev: PersonalCoachResult, formData: FormData): Promise<PersonalCoachResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };
  const studentId = String(formData.get("studentId") ?? "").trim();
  const coachId = String(formData.get("coachId") ?? "").trim();
  if (!studentId) return { error: "Pedido inválido." };
  const schoolErr = await schoolAccessErrorForStudent(studentId);
  if (schoolErr) return { error: schoolErr };

  const db = createAdminClient();
  if (!coachId) {
    const { error } = await db.from("StudentPersonalCoach").delete().eq("studentId", studentId);
    if (error) return { error: "Não foi possível guardar." };
  } else {
    const { data: student } = await db.from("Student").select("schoolId").eq("id", studentId).maybeSingle();
    const schoolId = (student?.schoolId as string | null) ?? null;
    if (!schoolId) return { error: "Aluno não encontrado." };
    const options = (await loadPersonalCoachOptions(db, [schoolId])).get(schoolId) ?? [];
    if (!options.some((o) => o.id === coachId)) return { error: "Este professor não tem percentagem de aulas personal nesta escola." };
    const { error } = await db
      .from("StudentPersonalCoach")
      .upsert({ studentId, coachId, updatedAt: new Date().toISOString() }, { onConflict: "studentId" });
    if (error) return { error: "Não foi possível guardar." };
  }
  revalidatePath(`/admin/alunos/${studentId}`, "layout");
  revalidatePath("/admin/financeiro/novo");
  return { ok: true };
}
