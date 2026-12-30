import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_SCHOOL_ID } from "@/lib/demo";
import { getCriterionToCategory, getCriterionToDimensionCode } from "@/lib/evaluation-config";
import { FIGHTER_CARD_KIDS_MAX_AGE, calculateAge } from "@/lib/fighter-card-age";
import { loadFighterAvatar, loadFighterGrade, loadFighterTraits, type LoadedFighterAvatar } from "@/lib/fighter/fighter.server";
import { isLegend } from "@/lib/fighter/arena/config";
import { buildFighterLook } from "@/lib/fighter/look";
import { fetchAllPages, inChunks } from "@/lib/graduation/queries";
import { MODALITY_LABELS } from "@/lib/lesson-utils";
import { lisbonMonthBoundsIso, todayYmdLisbon } from "@/lib/lisbon-payment-dates";
import { loadAllEvaluationConfigs } from "@/lib/load-evaluation-config";
import type { ModalityConfig } from "@/lib/performance-utils";
import { rewriteSupabaseLegacyStoragePublicUrl } from "@/lib/supabase/rewrite-storage-public-url";
import { scopedSchoolIds, type SchoolScope } from "@/lib/school-scope-rules";
import { RIVAL_MIN_SHARED, computeArena, computePerformance, computePhysical, computeTraining, pickRivals, topSlots, totalHours, type RetroAttendance, type RetroPhysicalEntry } from "./compute";
import { RETRO_YEAR } from "./config";
import type { RetroSchool, RetroStudent } from "./types";

/** Quem chama tem de validar antes o acesso ao aluno ou à escola: isto lê com a service role. */

const KIDS = /KIDS$/;
const lisbonYmd = (iso: string) => todayYmdLisbon(new Date(iso));

function yearRange(year: number) {
  const today = todayYmdLisbon(), end = `${year}-12-31`;
  return {
    from: `${year}-01-01`,
    to: today < end ? today : end,
    startIso: lisbonMonthBoundsIso(`${year}-01`).startIso,
    endIso: lisbonMonthBoundsIso(`${year}-12`).endExclusiveIso,
  };
}

type LessonEmbed = { modality: string; startTime: string; endTime: string } | null;

async function modalityNames(db: SupabaseClient): Promise<(code: string) => string> {
  const { data } = await db.from("ModalityRef").select("code, name");
  const names = new Map((data ?? []).map((m) => [m.code as string, m.name as string]));
  return (code) => names.get(code) ?? MODALITY_LABELS[code] ?? code;
}

const TEST_FIELDS: [string, string][] = [["pushups1min", "flexoes_1min"], ["situps1min", "abdominais_1min"], ["squats1min", "agach_1min"], ["plankSeconds", "prancha"]];

function physicalFromForm(date: string, formData: unknown): RetroPhysicalEntry[] {
  let fd = formData;
  if (typeof fd === "string") { try { fd = JSON.parse(fd); } catch { return []; } }
  if (!fd || typeof fd !== "object") return [];
  return TEST_FIELDS.map(([field, id]) => ({ id, date, value: Number((fd as Record<string, unknown>)[field]) })).filter((e) => Number.isFinite(e.value) && e.value > 0);
}

/** null = sem treinos confirmados no ano. */
export async function loadStudentRetrospective(db: SupabaseClient, studentId: string, year = RETRO_YEAR): Promise<RetroStudent | null> {
  const r = yearRange(year);
  const [student, attendance] = await Promise.all([
    db.from("Student").select("id, primaryModality, User!Student_userId_fkey(name), StudentProfile(dateOfBirth)").eq("id", studentId).maybeSingle(),
    db.from("Attendance").select("lessonId, occurrenceDate, rpe, Lesson(modality, startTime, endTime)").eq("studentId", studentId).eq("status", "CONFIRMED").gte("occurrenceDate", r.from).lte("occurrenceDate", r.to).limit(1000),
  ]);
  if (student.error) throw new Error(student.error.message);
  if (attendance.error) throw new Error(attendance.error.message);
  if (!student.data) return null;

  const rows: (RetroAttendance & { lessonId: string })[] = ((attendance.data ?? []) as unknown as { lessonId: string; occurrenceDate: string; rpe: number | string | null; Lesson: LessonEmbed }[])
    .filter((a) => a.Lesson)
    .map((a) => ({ lessonId: a.lessonId, date: a.occurrenceDate.slice(0, 10), rpe: a.rpe == null ? null : Number(a.rpe), ...a.Lesson! }));
  const training = computeTraining(rows);
  if (!training) return null;

  const [nameOf, configs, athlete, logs, forms, grades, badges, rank, matches, avatar] = await Promise.all([
    modalityNames(db),
    loadAllEvaluationConfigs(db),
    db.from("Athlete").select("id").eq("studentId", studentId).maybeSingle(),
    db.from("PhysicalTrainingLog").select("exercise, value, performedOn").eq("studentId", studentId).gte("performedOn", r.from).lte("performedOn", r.to).limit(1000),
    db.from("StudentPhysicalAssessment").select("assessedAt, formData").eq("studentId", studentId).eq("status", "SUBMITTED").gte("assessedAt", r.from).lte("assessedAt", r.to),
    // SKIPPED são graus anteriores preenchidos ao saltar: não são a conquista do ano.
    db.from("StudentGrade").select("gradeId, modalityCode, awardedAt").eq("studentId", studentId).neq("source", "SKIPPED").gte("awardedAt", r.startIso).lt("awardedAt", r.endIso).order("awardedAt", { ascending: false }).limit(1),
    db.from("StudentBadge").select("id", { count: "exact", head: true }).eq("studentId", studentId).gte("earnedAt", r.startIso).lt("earnedAt", r.endIso),
    db.from("RankSnapshot").select("rank").eq("studentId", studentId).gte("weekStart", r.from).lte("weekStart", r.to).order("rank", { ascending: true }).limit(1),
    db.from("ArenaMatch").select("mode, won, opponentStudentId").eq("studentId", studentId).gte("createdAt", r.startIso).lt("createdAt", r.endIso).limit(1000),
    loadFighterAvatar(studentId),
  ]);

  const byModality = new Map<string, ModalityConfig>();
  for (const [code, c] of configs) if (c) byModality.set(code, { criterionToCategory: getCriterionToCategory(c), criterionToDimensionCode: getCriterionToDimensionCode(c) });
  const evals = athlete.data
    ? (await db.from("AthleteEvaluation").select("created_at, modality, scores").eq("athleteId", athlete.data.id).gte("created_at", r.startIso).lt("created_at", r.endIso).limit(1000)).data ?? []
    : [];

  const gradeRow = grades.data?.[0];
  const gradeInfo = gradeRow ? (await db.from("GraduationGrade").select("name, colors").eq("id", gradeRow.gradeId).maybeSingle()).data : null;

  const fights = (matches.data ?? []).map((m) => ({ mode: m.mode as string, won: Boolean(m.won), opponentId: (m.opponentStudentId as string | null) ?? null }));
  const opponents = await inChunks([...new Set(fights.flatMap((m) => (m.opponentId ? [m.opponentId] : [])))], async (c) =>
    ((await db.from("Student").select("id, User!Student_userId_fkey(role)").in("id", c)).data ?? []) as unknown as { id: string; User: { role: string } | null }[]);
  const studentsOnly = new Set(opponents.filter((o) => o.User?.role === "ALUNO").map((o) => o.id));
  const arena = computeArena(fights, (id) => studentsOnly.has(id));
  let rivalName: string | null = null;
  if (arena?.rivalId) {
    const { data } = await db.from("Student").select("User!Student_userId_fkey(name), StudentProfile(nickname)").eq("id", arena.rivalId).maybeSingle();
    const x = data as unknown as { User: { name: string | null } | null; StudentProfile: One<{ nickname: string | null }> } | null;
    rivalName = shownName(one(x?.StudentProfile)?.nickname, x?.User?.name) || null;
  }

  const look = avatar.persisted ? await loadLook(studentId, avatar) : null;

  const s = student.data as unknown as { primaryModality: string | null; User: { name: string | null } | null; StudentProfile: One<{ dateOfBirth: string | null }> };
  const age = calculateAge(one(s.StudentProfile)?.dateOfBirth);
  const kids = isKid(s.primaryModality, age);
  const rivals = await loadRivals(db, studentId, rows, kids, r);
  const bestRank = Number(rank.data?.[0]?.rank ?? 0);
  return {
    year,
    firstName: firstName(s.User?.name) || "Atleta",
    training: { ...training, modalityName: nameOf(training.modality) },
    rivals,
    kids,
    performance: computePerformance(evals.map((e) => ({ date: lisbonYmd(e.created_at as string), modality: e.modality as string | null, scores: e.scores as Record<string, number> | null })), byModality),
    physical: computePhysical([
      ...(logs.data ?? []).map((l) => ({ id: l.exercise as string, date: String(l.performedOn).slice(0, 10), value: Number(l.value) })),
      ...(forms.data ?? []).flatMap((f) => physicalFromForm(String(f.assessedAt).slice(0, 10), f.formData)),
    ]),
    look,
    grade: gradeRow && gradeInfo ? { name: gradeInfo.name as string, colors: (gradeInfo.colors as string[] | null) ?? [], modalityName: nameOf(gradeRow.modalityCode as string), date: lisbonYmd(gradeRow.awardedAt as string) } : null,
    badges: badges.count ?? 0,
    bestRank: bestRank > 0 && bestRank <= 10 ? bestRank : null,
    arena: arena ? { wins: arena.wins, fights: arena.fights, challenges: arena.challenges, rivalName } : null,
    canShare: !(age != null && age < 18) && !KIDS.test(s.primaryModality ?? "") && !KIDS.test(training.modality),
  };
}

function isKid(primaryModality: string | null, age: number | null): boolean {
  return KIDS.test(primaryModality ?? "") || (age != null && age <= FIGHTER_CARD_KIDS_MAX_AGE);
}

/** O boneco do aluno; quem ainda não o criou tem o aspeto provisório que já aparece na Arena. */
async function loadLook(studentId: string, known?: LoadedFighterAvatar) {
  const [avatar, traits, grade] = await Promise.all([known ?? loadFighterAvatar(studentId), loadFighterTraits(studentId), loadFighterGrade(studentId)]);
  return buildFighterLook(avatar, traits.map((t) => t.code), grade.colors, { legend: isLegend(studentId) });
}

/** Os colegas com quem mais treinou (só alunos: nem a equipa nem o perfil da escola), só pelo primeiro nome ou alcunha. KIDS só com KIDS, adultos só com adultos. */
async function loadRivals(db: SupabaseClient, studentId: string, mine: { lessonId: string; date: string }[], kids: boolean, r: { from: string; to: string }): Promise<RetroStudent["rivals"]> {
  const key = (lessonId: string, date: string) => `${lessonId}|${date.slice(0, 10)}`;
  const myKeys = new Set(mine.map((a) => key(a.lessonId, a.date)));
  type Row = { studentId: string; lessonId: string; occurrenceDate: string };
  const read = (column: "lessonId" | "studentId", ids: string[]) => inChunks(ids, (c) => fetchAllPages<Row>((a, b) =>
    db.from("Attendance").select("id, studentId, lessonId, occurrenceDate").in(column, c).eq("status", "CONFIRMED").gte("occurrenceDate", r.from).lte("occurrenceDate", r.to).order("id").range(a, b) as never));
  const perStudent = (rows: Row[]) => {
    const m = new Map<string, Set<string>>();
    for (const x of rows) m.set(x.studentId, (m.get(x.studentId) ?? new Set<string>()).add(key(x.lessonId, x.occurrenceDate)));
    return m;
  };

  const together = perStudent((await read("lessonId", [...new Set(mine.map((a) => a.lessonId))])).filter((x) => x.studentId !== studentId && myKeys.has(key(x.lessonId, x.occurrenceDate))));
  const ids = [...together].filter(([, k]) => k.size >= RIVAL_MIN_SHARED).map(([id]) => id);
  if (ids.length === 0) return [];
  type Person = { id: string; primaryModality: string | null; User: { name: string | null; role: string; avatarUrl: string | null } | null; StudentProfile: One<{ nickname: string | null; dateOfBirth: string | null }> };
  const [totals, people] = await Promise.all([
    read("studentId", ids).then(perStudent),
    inChunks(ids, async (c) => {
      const { data, error } = await db.from("Student").select("id, primaryModality, User!Student_userId_fkey(name, role, avatarUrl), StudentProfile(nickname, dateOfBirth)").in("id", c);
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as Person[];
    }),
  ]);
  const shortName = (p: Person) => shownName(one(p.StudentProfile)?.nickname, p.User?.name);
  const byId = new Map(people.filter((p) => p.User?.role === "ALUNO" && shortName(p) && isKid(p.primaryModality, calculateAge(one(p.StudentProfile)?.dateOfBirth)) === kids).map((p) => [p.id, p]));
  const picked = pickRivals(myKeys.size, [...byId.keys()].map((id) => ({ id, shared: together.get(id)!.size, total: totals.get(id)?.size ?? 0 })));
  const names = picked.map((x) => shortName(byId.get(x.id)!));
  // Dois rivais com o mesmo nome: junta-se a inicial do apelido.
  const same = names.length === 2 && names[0].toLowerCase() === names[1].toLowerCase();
  const looks = await Promise.all(picked.map((x) => loadLook(x.id)));
  return picked.map((x, i) => {
    const user = byId.get(x.id)!.User;
    const last = (user?.name ?? "").trim().split(/\s+/).slice(1).pop();
    return { name: same && last ? `${names[i]} ${last[0]}.` : names[i], shared: x.shared, photo: user?.avatarUrl ? rewriteSupabaseLegacyStoragePublicUrl(user.avatarUrl) ?? user.avatarUrl : null, look: looks[i] };
  });
}

type One<T> = T | T[] | null;
/** O PostgREST devolve objeto ou lista conforme a relação. */
function one<T>(v: One<T> | undefined): T | null {
  return Array.isArray(v) ? v[0] ?? null : v ?? null;
}
/** Alcunha ou primeiro nome. Há quem escreva o nome completo na alcunha: aí mostra-se só o primeiro. */
function shownName(nickname: string | null | undefined, name: string | null | undefined): string {
  const nick = nickname?.trim() ?? "";
  return nick && nick.length <= 14 ? nick : firstName(name);
}
function firstName(name: string | null | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

/** Totais do ano para a escola escolhida (ou para todas, menos a Demo). */
export async function loadSchoolRetrospective(db: SupabaseClient, scope: SchoolScope, year = RETRO_YEAR): Promise<RetroSchool> {
  const r = yearRange(year);
  let schoolIds = scopedSchoolIds(scope);
  if (schoolIds === null) {
    const { data, error } = await db.from("School").select("id").neq("id", DEMO_SCHOOL_ID);
    if (error) throw new Error(error.message);
    schoolIds = (data ?? []).map((s) => s.id as string);
  }
  const ids = schoolIds;

  const [nameOf, students, attendance] = await Promise.all([
    modalityNames(db),
    fetchAllPages<{ id: string; status: string; User: { name: string | null } | null }>((a, b) =>
      db.from("Student").select("id, status, User!Student_userId_fkey(name)").in("schoolId", ids).order("id").range(a, b) as never),
    fetchAllPages<{ studentId: string; lessonId: string; occurrenceDate: string; rpe: number | string | null; Lesson: LessonEmbed }>((a, b) =>
      db.from("Attendance").select("id, studentId, lessonId, occurrenceDate, rpe, Lesson(modality, startTime, endTime), Student!inner(schoolId)").in("Student.schoolId", ids).eq("status", "CONFIRMED").gte("occurrenceDate", r.from).lte("occurrenceDate", r.to).order("id").range(a, b) as never),
  ]);

  const studentIds = students.map((s) => s.id);
  const [grades, badges, athletes] = await Promise.all([
    countIn(studentIds, (c) => db.from("StudentGrade").select("id", { count: "exact", head: true }).in("studentId", c).eq("source", "EXAM").gte("awardedAt", r.startIso).lt("awardedAt", r.endIso)),
    countIn(studentIds, (c) => db.from("StudentBadge").select("id", { count: "exact", head: true }).in("studentId", c).gte("earnedAt", r.startIso).lt("earnedAt", r.endIso)),
    inChunks(studentIds, async (c) => ((await db.from("Athlete").select("id, studentId").in("studentId", c)).data ?? []) as { id: string; studentId: string }[]),
  ]);
  const evals = await inChunks(athletes.map((a) => a.id), (c) =>
    fetchAllPages<{ athleteId: string }>((a, b) => db.from("AthleteEvaluation").select("id, athleteId").in("athleteId", c).gte("created_at", r.startIso).lt("created_at", r.endIso).order("id").range(a, b) as never));

  const rows = attendance.filter((a) => a.Lesson).map((a) => ({ studentId: a.studentId, lessonId: a.lessonId, rpe: a.rpe == null ? null : Number(a.rpe), date: a.occurrenceDate.slice(0, 10), ...a.Lesson! }));
  const months = new Map<number, number>(), mods = new Map<string, number>(), per = new Map<string, number>();
  for (const a of rows) {
    const m = Number(a.date.slice(5, 7));
    months.set(m, (months.get(m) ?? 0) + 1);
    mods.set(a.modality, (mods.get(a.modality) ?? 0) + 1);
    per.set(a.studentId, (per.get(a.studentId) ?? 0) + 1);
  }
  const rpes = rows.flatMap((a) => (a.rpe == null ? [] : [a.rpe]));
  const studentOfAthlete = new Map(athletes.map((a) => [a.id, a.studentId]));
  const evaluated = new Set(evals.map((e) => studentOfAthlete.get(e.athleteId)));
  const status = (v: string) => students.filter((s) => s.status === v).length;

  return {
    year,
    attendances: rows.length,
    students: per.size,
    hours: totalHours(rows),
    lessons: new Set(rows.map((a) => `${a.lessonId}|${a.date}`)).size,
    months: [...months].sort((a, b) => a[0] - b[0]).map(([month, count]) => ({ month, count })),
    modalities: [...mods].sort((a, b) => b[1] - a[1]).map(([code, count]) => ({ name: nameOf(code), count })),
    slots: topSlots(rows, 4),
    grades,
    evaluations: evals.length,
    badges,
    effort: rpes.length ? { average: Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10, count: rpes.length } : null,
    withoutEvaluation: [...per.keys()].filter((id) => !evaluated.has(id)).length,
    status: { active: status("ATIVO"), overdue: status("INADIMPLENTE"), inactive: status("INATIVO") },
    people: students.filter((s) => per.has(s.id)).map((s) => ({ id: s.id, name: s.User?.name?.trim() || "Sem nome", classes: per.get(s.id)! })).sort((a, b) => a.name.localeCompare(b.name, "pt")),
  };
}

async function countIn(ids: string[], q: (chunk: string[]) => PromiseLike<{ count: number | null; error: { message: string } | null }>): Promise<number> {
  const parts = await inChunks(ids, async (c) => { const { count, error } = await q(c); if (error) throw new Error(error.message); return [count ?? 0]; });
  return parts.reduce((a, b) => a + b, 0);
}
