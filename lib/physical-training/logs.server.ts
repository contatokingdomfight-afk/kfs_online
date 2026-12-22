import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { calculateAge } from "@/lib/fighter-card-age";
import { normalizeValue, PHYSICAL_EXERCISES, PHYSICAL_LOG_DAYS, physicalLogAverage, type CustomExercise, type PhysicalSex } from "./exercises";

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
  const list = ((data ?? []) as CustomExercise[]).map((r) => ({ ...r, ref5: r.ref5 == null ? null : Number(r.ref5), ref10: r.ref10 == null ? null : Number(r.ref10), samples: [] as number[] }));
  // Média automática: valores já registados na escola (último ano), convertidos para «adulto homem».
  const auto = list.filter((x) => !(x.ref5 && x.ref10));
  if (auto.length) {
    const since = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
    const { data: logs } = await db.from("PhysicalTrainingLog").select("studentId, exercise, value").in("exercise", auto.map((x) => x.id)).gte("performedOn", since).limit(3000);
    const rows = (logs ?? []) as { studentId: string; exercise: string; value: number }[];
    const info = await loadPhysicalStudentInfo([...new Set(rows.map((r) => r.studentId))], db);
    for (const r of rows) {
      const ex = auto.find((x) => x.id === r.exercise);
      if (ex) ex.samples.push(normalizeValue(Number(r.value), info[r.studentId]?.age ?? null, info[r.studentId]?.sex ?? null));
    }
  }
  return list;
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

// ------------------------------------------------------------------ evolução e avisos

export type PhysicalHistory = {
  exercise: string; name: string; unit: string; lowerIsBetter: boolean;
  points: { id: string; date: string; value: number; score: number }[];
};

/** Todos os registos do aluno, por exercício (do mais antigo ao mais recente). */
export async function loadPhysicalHistory(studentId: string, c?: SupabaseClient | null): Promise<PhysicalHistory[]> {
  const db = client(c);
  if (!db) return [];
  const { data, error } = await db.from("PhysicalTrainingLog").select("id, exercise, value, score, performedOn")
    .eq("studentId", studentId).order("performedOn", { ascending: true }).limit(500);
  if (error) return [];
  const rows = (data ?? []) as { id: string; exercise: string; value: number; score: number; performedOn: string }[];
  const names = await exerciseNames([...new Set(rows.map((r) => r.exercise))], db);
  const lower = new Set<string>();
  const customIds = rows.map((r) => r.exercise).filter((id) => !PHYSICAL_EXERCISES.some((e) => e.id === id));
  if (customIds.length) {
    const { data: cx } = await db.from("PhysicalExercise").select("id, lowerIsBetter").in("id", [...new Set(customIds)]);
    for (const x of (cx ?? []) as { id: string; lowerIsBetter: boolean }[]) if (x.lowerIsBetter) lower.add(x.id);
  }
  const by = new Map<string, PhysicalHistory>();
  for (const r of rows) {
    let h = by.get(r.exercise);
    if (!h) {
      const n = names.get(r.exercise);
      h = { exercise: r.exercise, name: n?.name ?? "Exercício", unit: n?.unit ?? "", lowerIsBetter: lower.has(r.exercise), points: [] };
      by.set(r.exercise, h);
    }
    h.points.push({ id: r.id, date: r.performedOn, value: Number(r.value), score: Number(r.score) });
  }
  // Os mais recentes primeiro.
  return [...by.values()].sort((a, b) => (b.points.at(-1)!.date > a.points.at(-1)!.date ? 1 : -1));
}

/**
 * Avisa cada aluno do registo novo, com o Físico atualizado (o mesmo do gráfico).
 * Só para registos novos ou com valor diferente (gravar outra vez o mesmo não repete o aviso).
 */
export async function notifyPhysicalLogs(rows: { studentId: string; exercise: string; value: number; score: number }[], c?: SupabaseClient | null): Promise<void> {
  const db = client(c);
  if (!db || rows.length === 0) return;
  const [{ createInAppNotification }, { loadFighterAttributes }] = await Promise.all([
    import("@/lib/notifications/in-app"),
    import("@/lib/fighter/fighter-attributes.server"),
  ]);
  const names = await exerciseNames([...new Set(rows.map((r) => r.exercise))], db);
  const fmt = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
  // Em grupos de 5 para não demorar demasiado com turmas grandes.
  for (let i = 0; i < rows.length; i += 5) {
    await Promise.all(rows.slice(i, i + 5).map(async (r) => {
      try {
        const attrs = await loadFighterAttributes(db, r.studentId);
        const fisico = attrs?.scores.find((s) => s.id === "fisico")?.value ?? null;
        const ex = names.get(r.exercise);
        await createInAppNotification(db, {
          studentId: r.studentId, type: "GENERAL", href: "/dashboard/performance",
          title: `💪 ${ex?.name ?? "Treino físico"}: ${fmt(r.value)}${ex?.unit ? ` ${ex.unit}` : ""} · nota ${fmt(r.score)}`,
          body: fisico != null
            ? `O teu Físico está agora em ${fmt(fisico)}. Os registos dos últimos 30 dias contam 25%.`
            : "O teu professor registou o teu treino físico. Conta 25% no Físico durante 30 dias.",
        });
      } catch (e) {
        console.error("[physical-log] aviso:", e instanceof Error ? e.message : e);
      }
    }));
  }
}
