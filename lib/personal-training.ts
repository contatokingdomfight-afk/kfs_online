import type { SupabaseClient } from "@supabase/supabase-js";

/** Professor que pode receber aulas personal numa escola. */
export type PersonalCoachOption = { id: string; name: string; sharePct: number };

/** As tabelas das aulas personal ainda não existem nesta base (migração por aplicar): tratar como vazio. */
export function isPersonalTableMissing(error: { code?: string; message?: string } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

/** «50», «47,5» → número entre 0 (exclusive) e 100, com 2 casas; null se vazio; undefined se inválido. */
export function parseSharePct(raw: string | null | undefined): number | null | undefined {
  const s = (raw ?? "").trim().replace("%", "").trim().replace(",", ".");
  if (!s) return null;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return undefined;
  const n = Number(s);
  return n > 0 && n <= 100 ? n : undefined;
}

/** Professores ativos com percentagem de personal, por escola. */
export async function loadPersonalCoachOptions(db: SupabaseClient, schoolIds: string[]): Promise<Map<string, PersonalCoachOption[]>> {
  const out = new Map<string, PersonalCoachOption[]>();
  if (schoolIds.length === 0) return out;
  const { data: rates, error } = await db.from("CoachPersonalRate").select("coachId, schoolId, sharePct").in("schoolId", schoolIds);
  if (error && !isPersonalTableMissing(error)) throw new Error(error.message);
  const coachIds = [...new Set((rates ?? []).map((r) => r.coachId as string))];
  if (coachIds.length === 0) return out;
  const [{ data: coaches }, { data: links }] = await Promise.all([
    db.from("Coach").select("id, userId, is_active").in("id", coachIds),
    db.from("CoachSchool").select("coachId, schoolId").in("coachId", coachIds),
  ]);
  const active = (coaches ?? []).filter((c) => c.is_active !== false);
  const { data: users } = active.length
    ? await db.from("User").select("id, name, email").in("id", active.map((c) => c.userId as string))
    : { data: [] as { id: string; name: string | null; email: string }[] };
  const userName = new Map((users ?? []).map((u) => [u.id as string, (u.name as string | null)?.trim() || (u.email as string)]));
  const coachName = new Map(active.map((c) => [c.id as string, userName.get(c.userId as string) ?? "Professor"]));
  const teaches = new Set((links ?? []).map((l) => `${l.coachId}|${l.schoolId}`));
  for (const r of rates ?? []) {
    const id = r.coachId as string;
    const schoolId = r.schoolId as string;
    const name = coachName.get(id);
    if (!name || !teaches.has(`${id}|${schoolId}`)) continue;
    out.set(schoolId, [...(out.get(schoolId) ?? []), { id, name, sharePct: Number(r.sharePct) }]);
  }
  for (const list of out.values()) list.sort((a, b) => a.name.localeCompare(b.name, "pt"));
  return out;
}

/** Professor das aulas personal de cada aluno. */
export async function loadStudentPersonalCoaches(db: SupabaseClient, studentIds: string[]): Promise<Map<string, string>> {
  if (studentIds.length === 0) return new Map();
  const { data, error } = await db.from("StudentPersonalCoach").select("studentId, coachId").in("studentId", studentIds);
  if (error && !isPersonalTableMissing(error)) throw new Error(error.message);
  return new Map((data ?? []).map((r) => [r.studentId as string, r.coachId as string]));
}
