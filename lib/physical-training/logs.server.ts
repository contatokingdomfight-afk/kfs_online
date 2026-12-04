import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { calculateAge } from "@/lib/fighter-card-age";
import { PHYSICAL_EXERCISES, PHYSICAL_LOG_DAYS, physicalLogAverage, type CustomExercise, type PhysicalSex } from "./exercises";

export type PhysicalLogRow = { exercise: string; value: number; score: number; performedOn: string };
export type PhysicalStudentInfo = { age: number | null; sex: PhysicalSex };

const client = (c?: SupabaseClient | null) => getAdminClientOrNull().client ?? c ?? null;

function sinceYmd(days = PHYSICAL_LOG_DAYS): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

/** Registos dos últimos 30 dias e a média que entra no Físico (null = sem registos). */
export async function loadPhysicalLogSummary(studentId: string, c?: SupabaseClient | null): Promise<{ average: number | null; logs: PhysicalLogRow[] }> {
  const db = client(c);
  if (!db) return { average: null, logs: [] };
  const { data, error } = await db.from("PhysicalTrainingLog").select("exercise, value, score, performedOn")
    .eq("studentId", studentId).gte("performedOn", sinceYmd()).order("performedOn", { ascending: false }).limit(100);
  if (error) return { average: null, logs: [] }; // tabela ainda não criada: ignora
  const logs = ((data ?? []) as PhysicalLogRow[]).map((r) => ({ ...r, value: Number(r.value), score: Number(r.score) }));
  return { average: physicalLogAverage(logs), logs };
}

/** Só a média (para quem monta o gráfico). */
export async function loadPhysicalLogAverage(studentId: string, c?: SupabaseClient | null): Promise<number | null> {
  return (await loadPhysicalLogSummary(studentId, c)).average;
}

/** Idade e sexo (da última avaliação física) de cada aluno, para a tabela de referência. */
export async function loadPhysicalStudentInfo(ids: string[], c?: SupabaseClient | null): Promise<Record<string, PhysicalStudentInfo>> {
  const out: Record<string, PhysicalStudentInfo> = {};
  const db = client(c);
  if (!db || ids.length === 0) return out;
  const [{ data: profs }, { data: phys }] = await Promise.all([
    db.from("StudentProfile").select("studentId, dateOfBirth").in("studentId", ids),
    db.from("StudentPhysicalAssessment").select("studentId, formData, assessedAt").in("studentId", ids).eq("status", "SUBMITTED").order("assessedAt", { ascending: false }),
  ]);
  for (const id of ids) out[id] = { age: null, sex: null };
  for (const p of (profs ?? []) as { studentId: string; dateOfBirth: string | null }[]) out[p.studentId].age = calculateAge(p.dateOfBirth);
  const seen = new Set<string>();
  for (const r of (phys ?? []) as { studentId: string; formData: unknown }[]) {
    if (seen.has(r.studentId)) continue;
    seen.add(r.studentId);
    let fd = r.formData;
    if (typeof fd === "string") { try { fd = JSON.parse(fd); } catch { fd = null; } }
    const s = (fd as { referenceSex?: string } | null)?.referenceSex;
    if (s === "M" || s === "F") out[r.studentId].sex = s;
  }
  return out;
}

/** Registos já feitos num dia (para preencher o formulário da aula). */
export async function loadPhysicalLogsOn(ids: string[], ymd: string, c?: SupabaseClient | null): Promise<{ studentId: string; exercise: string; value: number }[]> {
  const db = client(c);
  if (!db || ids.length === 0) return [];
  const { data, error } = await db.from("PhysicalTrainingLog").select("studentId, exercise, value").in("studentId", ids).eq("performedOn", ymd);
  if (error) return [];
  return ((data ?? []) as { studentId: string; exercise: string; value: number }[]).map((r) => ({ ...r, value: Number(r.value) }));
}

/** Exercícios criados pela escola (ativos). */
export async function loadSchoolExercises(schoolId: string | null, c?: SupabaseClient | null): Promise<CustomExercise[]> {
  const db = client(c);
  if (!db || !schoolId) return [];
  const { data, error } = await db.from("PhysicalExercise").select("id, name, unit, lowerIsBetter, ref5, ref10").eq("schoolId", schoolId).eq("active", true).order("name");
  if (error) return [];
  return ((data ?? []) as CustomExercise[]).map((r) => ({ ...r, ref5: Number(r.ref5), ref10: Number(r.ref10) }));
}

/** Nome legível de cada exercício (da app ou da escola), para listas. */
export async function exerciseNames(ids: string[], c?: SupabaseClient | null): Promise<Map<string, { name: string; unit: string }>> {
  const out = new Map<string, { name: string; unit: string }>();
  for (const e of PHYSICAL_EXERCISES) out.set(e.id, { name: e.name, unit: e.unit });
  const custom = ids.filter((id) => !out.has(id));
  const db = client(c);
  if (db && custom.length) {
    const { data } = await db.from("PhysicalExercise").select("id, name, unit").in("id", custom);
    for (const r of (data ?? []) as { id: string; name: string; unit: string }[]) out.set(r.id, { name: r.name, unit: r.unit });
  }
  return out;
}
