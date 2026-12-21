import type { SupabaseClient } from "@supabase/supabase-js";
import { computeWellnessZone, type WellnessCheckInInput, type WellnessZone } from "@/lib/wellness-score";

/** Registo diário sem aula (respondido na Home num dia sem aula marcada). */
async function findDailyWellnessId(supabase: SupabaseClient, studentId: string, occurrenceDate: string): Promise<string | null> {
  const { data } = await supabase
    .from("PreLessonWellness")
    .select("id")
    .eq("studentId", studentId)
    .is("lessonId", null)
    .eq("occurrenceDate", occurrenceDate)
    .maybeSingle();
  return (data as { id?: string } | null)?.id ?? null;
}

/**
 * Grava (ou actualiza) o bem-estar de um aluno para uma data — ligado a uma aula, ou diário (`lessonId` null).
 * Com aula: se já houver o registo diário desse dia, passa a ficar ligado à aula (não cria um segundo).
 */
export async function upsertPreLessonWellness(
  supabase: SupabaseClient,
  params: { studentId: string; lessonId: string | null; occurrenceDate: string; input: WellnessCheckInInput }
): Promise<{ zone: WellnessZone; error?: string }> {
  const { studentId, lessonId, occurrenceDate, input } = params;
  const zone = computeWellnessZone(input);

  let existing: { id: string } | null = null;
  if (lessonId) {
    const { data } = await supabase
      .from("PreLessonWellness")
      .select("id")
      .eq("studentId", studentId)
      .eq("lessonId", lessonId)
      .eq("occurrenceDate", occurrenceDate)
      .maybeSingle();
    existing = (data as { id: string } | null) ?? null;
  }
  if (!existing) {
    const dailyId = await findDailyWellnessId(supabase, studentId, occurrenceDate);
    if (dailyId) existing = { id: dailyId };
  }

  const row = {
    id: existing?.id ?? crypto.randomUUID(),
    studentId,
    lessonId,
    occurrenceDate,
    sleepHours: input.sleepHours,
    sleepQuality: input.sleepQuality,
    hydrationOk: input.hydrationOk,
    stress: input.stress,
    fatigue: input.fatigue,
    wellnessZone: zone,
  };

  const { error } = existing
    ? await supabase.from("PreLessonWellness").update(row).eq("id", row.id)
    : await supabase.from("PreLessonWellness").insert(row);
  if (error) {
    console.error("upsertPreLessonWellness:", error.message);
    return { zone, error: error.message };
  }
  return { zone };
}

/**
 * Zona já registada para esta aula/data (ex.: respondida na Home antes do check-in).
 * Se só houver o registo diário (sem aula), liga-o a esta aula para o coach o ver na lista da aula.
 */
export async function getPreLessonWellnessZone(
  supabase: SupabaseClient,
  params: { studentId: string; lessonId: string; occurrenceDate: string }
): Promise<WellnessZone | null> {
  const { data } = await supabase
    .from("PreLessonWellness")
    .select("wellnessZone")
    .eq("studentId", params.studentId)
    .eq("lessonId", params.lessonId)
    .eq("occurrenceDate", params.occurrenceDate)
    .maybeSingle();
  const zone = (data as { wellnessZone?: WellnessZone } | null)?.wellnessZone;
  if (zone) return zone;

  const dailyId = await findDailyWellnessId(supabase, params.studentId, params.occurrenceDate);
  if (!dailyId) return null;
  const { data: daily } = await supabase
    .from("PreLessonWellness")
    .update({ lessonId: params.lessonId })
    .eq("id", dailyId)
    .select("wellnessZone")
    .maybeSingle();
  return ((daily as { wellnessZone?: WellnessZone } | null)?.wellnessZone ?? null) as WellnessZone | null;
}
