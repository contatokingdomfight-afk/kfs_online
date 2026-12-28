/**
 * Dados "instantâneo" do dashboard do Admin: composição atual de alunos/coaches,
 * sem depender de período (ver `lib/admin-dashboard-period-stats.ts` para tendências).
 * Suporta filtro por escola (schoolId opcional = todas as escolas).
 */

import { DEMO_SCHOOL_ID } from "@/lib/demo";
import { countsAsLateTuition } from "@/lib/admin-todo-rules";
import { isPauseActiveOn, loadPausesByStudent } from "@/lib/tuition-pause";
import { normalizeDueDay } from "@/lib/lisbon-payment-dates";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";
import { filterSchoolOrReal } from "@/lib/school-scope-rules";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getCachedModalityRefs, getCachedSchools } from "@/lib/cached-reference-data";
import { fetchAdminUserIdSet } from "@/lib/admin-dashboard-exclude-admins";
import { isFamilyPlan } from "@/lib/kingdom-plans-constants";
import { loadFamilyReferencePlanIdByStudent } from "@/lib/family-effective-plan";
import { computeFamilyGroupMonthlyTuition } from "@/lib/family-tuition";
import {
  expandLessonsForDateRange,
  fetchLessonCancellations,
  rowsToLessonDefinitions,
  type ExpandedLessonRow,
} from "@/lib/lesson-occurrences";

export type SchoolOption = { id: string; name: string };

export type DashboardStats = {
  schools: SchoolOption[];
  totalStudents: number;
  studentsByModality: { modalityCode: string; modalityName: string; count: number }[];
  studentsByPlan: { planId: string | null; planName: string; count: number }[];
  /** Coaches com is_active = true (cruzado com CoachSchool quando há filtro de escola) */
  activeCoaches: number;
  /** Alunos com planId e status ATIVO */
  activeStudents: number;
  /** % de alunos ativos com Payment.status = LATE */
  /** `baseCount`: alunos com plano + alunos sem plano que ainda devem mensalidade. */
  delinquencyRate: { percent: number; lateStudentsCount: number; baseCount: number };
  /** Soma mensal esperada dos alunos ativos: preço do plano (ou o total combinado com desconto de cada grupo família). Estimativa por preço de tabela — não reflete descontos pontuais fora do grupo família. */
  projectedMonthlyRevenue: number;
  /** Mensalidades do mês corrente já pagas (referência = este mês). */
  receivedThisMonth: number;
};

export async function fetchExpandedLessonsInRange(
  supabase: SupabaseClient,
  rangeStart: string,
  rangeEnd: string,
  schoolId: string | null
): Promise<ExpandedLessonRow[]> {
  let lessonsQuery = supabase
    .from("Lesson")
    .select(
      "id, modality, date, weekday, startTime, endTime, schoolId, isOneOff, coachId, isOpenClass, locationId, capacity, planningNotes"
    );
  lessonsQuery = filterSchoolOrReal(lessonsQuery, schoolId);
  const { data: lessonsRaw } = await lessonsQuery;
  const defs = rowsToLessonDefinitions(lessonsRaw ?? []);
  const cancellations = await fetchLessonCancellations(
    supabase,
    defs.map((d) => d.id)
  );
  return expandLessonsForDateRange(defs, cancellations, rangeStart, rangeEnd);
}

/** Coaches ativos da escola; em «Todas» não conta os que só estão na Escola Demo. */
async function countActiveCoaches(supabase: SupabaseClient, schoolId: string | null): Promise<number> {
  const [{ data: coaches }, { data: links }] = await Promise.all([
    supabase.from("Coach").select("id").eq("is_active", true),
    supabase.from("CoachSchool").select("coachId, schoolId"),
  ]);
  const schoolsByCoach = new Map<string, string[]>();
  for (const l of (links ?? []) as { coachId: string; schoolId: string }[]) {
    schoolsByCoach.set(l.coachId, [...(schoolsByCoach.get(l.coachId) ?? []), l.schoolId]);
  }
  return ((coaches ?? []) as { id: string }[]).filter((c) => {
    const ids = schoolsByCoach.get(c.id) ?? [];
    return schoolId ? ids.includes(schoolId) : ids.length === 0 || ids.some((id) => id !== DEMO_SCHOOL_ID);
  }).length;
}

export async function getAdminDashboardStats(
  supabase: SupabaseClient,
  schoolId: string | null
): Promise<DashboardStats> {
  const [modalities, schools] = await Promise.all([
    getCachedModalityRefs(supabase),
    getCachedSchools(supabase),
  ]);

  let studentsQuery = supabase
    .from("Student")
    .select("id, userId, schoolId, primaryModality, planId, status, createdAt, paymentDueDay");
  studentsQuery = filterSchoolOrReal(studentsQuery, schoolId);
  const [{ data: rawStudents }, adminUserIds] = await Promise.all([
    studentsQuery,
    fetchAdminUserIdSet(supabase),
  ]);
  const students = (rawStudents ?? []).filter((s) => !adminUserIds.has((s as { userId: string }).userId));

  const totalStudents = students.length;
  const countByModality: Record<string, number> = {};
  for (const m of modalities) countByModality[m.code] = 0;
  countByModality[""] = 0;
  for (const s of students) {
    const code = (s as { primaryModality?: string | null }).primaryModality ?? "";
    if (!(code in countByModality)) countByModality[code] = 0;
    countByModality[code]++;
  }
  const studentsByModality = modalities.map((m) => ({
    modalityCode: m.code,
    modalityName: m.name,
    count: countByModality[m.code] ?? 0,
  }));
  if (countByModality[""] > 0) {
    studentsByModality.push({ modalityCode: "", modalityName: "Sem modalidade", count: countByModality[""] });
  }

  let plansQuery = supabase.from("Plan").select("id, name, priceMonthly");
  plansQuery = filterSchoolOrReal(plansQuery, schoolId);
  const [{ data: plans }, activeCoaches] = await Promise.all([plansQuery, countActiveCoaches(supabase, schoolId)]);
  const planPriceById: Record<string, number> = {};
  for (const p of plans ?? []) {
    planPriceById[(p as { id: string }).id] = Number((p as { priceMonthly?: number }).priceMonthly ?? 0);
  }

  /**
   * No plano família, `Student.planId` = "plan-familia" é só o agrupamento/desconto —
   * a modalidade/plano real de cada membro vem de `FamilyGroupMember.referencePlanId`
   * (ver DOCS/PLANO_FAMILIA.md). Para "Alunos por plano" contar a distribuição real,
   * cada membro entra na contagem do seu plano de referência, não em "Kingdom Família".
   */
  const familyStudentIds = students
    .filter((s) => isFamilyPlan((s as { planId?: string | null }).planId ?? null))
    .map((s) => (s as { id: string }).id);
  const referencePlanByStudent = await loadFamilyReferencePlanIdByStudent(supabase, familyStudentIds);

  const countByPlan: Record<string, number> = {};
  let noPlanCount = 0;
  for (const s of students) {
    const st = s as { id: string; planId?: string | null };
    const rawPlanId = st.planId ?? null;
    const effectivePlanId = rawPlanId && isFamilyPlan(rawPlanId) ? referencePlanByStudent.get(st.id) ?? rawPlanId : rawPlanId;
    if (!effectivePlanId) {
      noPlanCount++;
      continue;
    }
    countByPlan[effectivePlanId] = (countByPlan[effectivePlanId] ?? 0) + 1;
  }
  const studentsByPlan = (plans ?? [])
    .map((p) => ({
      planId: p.id,
      planName: p.name,
      count: countByPlan[p.id] ?? 0,
    }))
    .filter((p) => p.count > 0)
    .sort((a, b) => b.count - a.count);
  if (noPlanCount > 0) {
    studentsByPlan.push({ planId: null, planName: "Sem plano", count: noPlanCount });
  }

  let activeStudents = 0;
  /**
   * Receita mensal prevista: preço de tabela de cada aluno ativo. No plano família a
   * mensalidade é combinada (um só pagamento no titular, com desconto do grupo) — por
   * isso membros de grupo são ignorados aqui e o total de cada grupo ativo é somado à
   * parte, via `computeFamilyGroupMonthlyTuition` (ver `lib/family-tuition.ts`).
   */
  let projectedMonthlyRevenue = 0;
  for (const s of students) {
    const st = s as { id: string; planId?: string | null; status?: string };
    // Ativo = tem plano e está ATIVO ou INADIMPLENTE (mensalidade em atraso continua a ser aluno).
    if (st.planId && (st.status === "ATIVO" || st.status === "INADIMPLENTE")) {
      activeStudents++;
      if (!isFamilyPlan(st.planId)) {
        projectedMonthlyRevenue += planPriceById[st.planId] ?? 0;
      }
    }
  }

  // Inadimplência: entre os alunos ATIVO ou INADIMPLENTE com mensalidade — quem tem plano e quem
  // ficou sem plano mas ainda deve (o cron tira o plano a quem não paga; sem eles a taxa vinha
  // muito abaixo da lista de Financeiro → Receber). Ativos sem plano nem dívida não contam.
  const paying = (students as { id: string; planId?: string | null; status: string; paymentDueDay?: number | null }[]).filter(
    (s) => s.status === "ATIVO" || s.status === "INADIMPLENTE"
  );
  const payingStudentIds = paying.map((s) => s.id);
  const payingById = new Map(paying.map((s) => [s.id, s]));
  const today = calendarDateLisbon(new Date());
  const pauses = await loadPausesByStudent(supabase, payingStudentIds);
  const lateStudentIds = new Set<string>();
  for (let i = 0; i < payingStudentIds.length; i += 200) {
    const { data: latePayments } = await supabase
      .from("Payment")
      .select("studentId, referenceMonth")
      .eq("status", "LATE")
      .eq("paymentType", "TUITION")
      .in("studentId", payingStudentIds.slice(i, i + 200));
    const late = ((latePayments ?? []) as { studentId: string; referenceMonth: string | null }[]).filter((p) => {
      const s = payingById.get(p.studentId)!;
      const paused = (pauses.get(p.studentId) ?? []).some((x) => isPauseActiveOn(x, today));
      return countsAsLateTuition({ today, referenceMonth: p.referenceMonth, dueDay: normalizeDueDay(s.paymentDueDay), status: s.status, paused });
    });
    for (const p of late) lateStudentIds.add(p.studentId);
  }
  const lateStudentsCount = lateStudentIds.size;
  const baseCount = paying.filter((s) => s.planId || lateStudentIds.has(s.id)).length;
  const delinquencyRate = {
    percent: baseCount > 0 ? (lateStudentsCount / baseCount) * 100 : 0,
    lateStudentsCount,
    baseCount,
  };

  // Já recebido: mensalidades pagas com referência ao mês corrente (Lisboa), de qualquer aluno da escola.
  const currentMonth = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" }).slice(0, 7);
  let receivedThisMonth = 0;
  const scopedStudentIds = students.map((s) => (s as { id: string }).id);
  for (let i = 0; i < scopedStudentIds.length; i += 200) {
    const { data: paid } = await supabase
      .from("Payment")
      .select("amount")
      .eq("status", "PAID")
      .eq("paymentType", "TUITION")
      .eq("referenceMonth", currentMonth)
      .in("studentId", scopedStudentIds.slice(i, i + 200));
    for (const p of (paid ?? []) as { amount: number | string }[]) receivedThisMonth += Number(p.amount) || 0;
  }

  // Previsto = recebido + mensalidades do mês ainda por pagar (valores reais, com descontos e
  // famílias), de alunos não inativos. Antes era o preço de tabela só dos ATIVOS — quem não
  // pagava passava a INADIMPLENTE e saía da conta, e o «falta receber» ficava muito abaixo.
  const notInactiveIds = (students as { id: string; status?: string }[]).filter((s) => s.status !== "INATIVO").map((s) => s.id);
  let outstandingThisMonth = 0;
  for (let i = 0; i < notInactiveIds.length; i += 200) {
    const { data: open } = await supabase
      .from("Payment")
      .select("amount")
      .eq("status", "LATE")
      .eq("paymentType", "TUITION")
      .eq("referenceMonth", currentMonth)
      .in("studentId", notInactiveIds.slice(i, i + 200));
    for (const p of (open ?? []) as { amount: number | string }[]) outstandingThisMonth += Number(p.amount) || 0;
  }
  // Até as mensalidades do mês serem geradas (dia 1), mantém a estimativa pelo preço dos planos.
  if (receivedThisMonth + outstandingThisMonth > 0) {
    projectedMonthlyRevenue = receivedThisMonth + outstandingThisMonth;
  } else {
    const { data: groups } = await filterSchoolOrReal(supabase.from("FamilyGroup").select("id").eq("isActive", true), schoolId);
    const totals = await Promise.all(((groups ?? []) as { id: string }[]).map((g) => computeFamilyGroupMonthlyTuition(supabase, g.id)));
    for (const t of totals) if (!("error" in t)) projectedMonthlyRevenue += t.finalMonthlyAmount;
  }

  return {
    schools: schools.map((s) => ({ id: s.id, name: s.name })),
    totalStudents,
    studentsByModality,
    studentsByPlan,
    activeCoaches,
    activeStudents,
    delinquencyRate,
    projectedMonthlyRevenue,
    receivedThisMonth,
  };
}

/** Mesmo pedido: painel e separador «Alunos» partilham o cálculo. */
export const getAdminDashboardStatsCached = cache(getAdminDashboardStats);
