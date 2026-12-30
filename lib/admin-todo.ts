import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAdminUserIdSet } from "@/lib/admin-dashboard-exclude-admins";
import { getInsuranceSettings, isMembershipAgreementCurrent } from "@/lib/insurance-settings";
import { isEnrollmentFormCurrent } from "@/lib/enrollment-form";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";
import { lessonModalityLabel } from "@/lib/lesson-utils";
import { getPublicOrigin } from "@/lib/site-public-url";
import {
  buildBirthdayMessage,
  buildChoosePlanMessage,
  buildDocumentsPendingMessage,
  buildDueSoonMessage,
  buildPauseCheckInMessage,
  buildFarewellMessage,
  buildFeesOverdueMessage,
  buildMissYouMessage,
  buildOrderPaymentMessage,
  buildPaymentOverdueMessage,
  buildTrialFollowUpMessage,
  buildTrialConfirmationMessage,
  buildWeekLimitMessage,
  buildWhatsAppUrl,
} from "@/lib/whatsapp";
import { computeTrainingLoad } from "@/lib/training-load";
import { loadTrainingSessions } from "@/lib/training-load.server";
import { NO_SCHOOL_PAYMENT_INFO, loadSchoolsPaymentInfo, orderPaymentSchoolId } from "@/lib/school-payment-methods";
import { lineLabel, loadOrders, orderReference } from "@/lib/retail/orders";
import { KINGDOM_WEEK_MONTHLY_CAP } from "@/lib/drop-in-sessions-pricing";
import { loadModalityReadiness } from "@/lib/graduation/load-modality-readiness";
import { normalizeDueDay } from "@/lib/lisbon-payment-dates";
import { DEMO_SCHOOL_ID } from "@/lib/demo";
import { studentPaymentReference } from "@/lib/revolut/match";
import { filterSchoolOrReal, filterSchools } from "@/lib/school-scope-rules";
import { loadPausesByStudent, isPauseActiveOn, PAUSE_FOLLOW_UP_DAYS } from "@/lib/tuition-pause";
import {
  ADMIN_TODO_ORDER,
  addDaysYmd,
  birthdaySoon,
  churnRisk,
  countsAsLateTuition,
  noPlanLead,
  PERFORMANCE_STALE_DAYS,
  tuitionDueDate,
  tuitionDueSoon,
  TUITION_DUE_DAY,
  daysBetween,
  inactiveFarewell,
  physicalDue,
  todoDoneKey,
  TRIAL_CONFIRM_DAYS,
  trialToConvert,
  type AdminTodoKind,
} from "@/lib/admin-todo-rules";

export type AdminTodoTone = "red" | "amber" | "blue" | "green";

export type AdminTodoItem = {
  kind: AdminTodoKind;
  /** Chave «Feito» (ver todoDoneKey). */
  key: string;
  studentId: string | null;
  name: string;
  /** Detalhe curto por coluna (a ordem segue `columns` do alerta). */
  cells: { text: string; tone?: AdminTodoTone | "green" }[];
  /** Ordenação dentro do alerta (maior = mais urgente). */
  urgency: number;
  whatsappUrl: string | null;
  /** Ligação para ver/resolver na plataforma. */
  href: string | null;
  /** Já há um pedido de avaliação física pendente. */
  requested?: boolean;
  /** Encomendas da loja: id da encomenda (para «Recebido»). */
  orderId?: string;
  /** Experimentais por confirmar: id da inscrição e se o pedido já foi aceite. */
  trialId?: string;
  accepted?: boolean;
};

export type AdminTodoGroup = {
  kind: AdminTodoKind;
  tone: AdminTodoTone;
  title: string;
  /** Linha curta no painel (ex.: «120 € · o mais antigo: set.»). */
  summary: string;
  info: string;
  columns: string[];
  items: AdminTodoItem[];
};

const MONTHS_PT = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const monthLabel = (ref: string) => {
  const [y, m] = ref.split("-").map(Number);
  return m ? `${MONTHS_PT[m - 1]} ${y}` : ref;
};
const shortDate = (ymd: string) => {
  const [, m, d] = ymd.split("-").map(Number);
  return `${d} ${MONTHS_PT[m - 1]}`;
};
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";
const dayWord = (n: number) => (n === 1 ? "dia" : "dias");

function chunks<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

/** Chaves já marcadas como «Feito». Tolera a tabela ainda não existir (antes da migração). */
export async function loadDoneKeys(supabase: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("AdminTodoDone")
    .select("kind, doneKey")
    .gte("doneAt", new Date(Date.now() - 120 * 86_400_000).toISOString());
  if (error) return new Set();
  return new Set(((data ?? []) as { kind: string; doneKey: string }[]).map((r) => `${r.kind}|${r.doneKey}`));
}

export type AdminTodoOptions = {
  /** Aniversários: dias à frente (omissão: 1, hoje e amanhã; 0 = só hoje). */
  birthdayDays?: number;
  /** Datas por extenso em vez de «hoje»/«amanhã» (um e-mail pode ser lido mais tarde). */
  absoluteDates?: boolean;
  /**
   * Só os alertas deste aluno (abrir um contacto sem ler a escola toda). Encomendas, experimentais
   * e exames não são lidos.
   */
  onlyStudentId?: string;
};

/** Os alertas do «A tratar hoje», já sem os itens marcados como «Feito». */
export async function loadAdminTodo(supabase: SupabaseClient, schoolId: string | null, options: AdminTodoOptions = {}): Promise<AdminTodoGroup[]> {
  const { birthdayDays, absoluteDates = false, onlyStudentId } = options;
  const today = calendarDateLisbon(new Date());
  const origin = getPublicOrigin();

  let studentsQuery = supabase.from("Student").select("id, userId, schoolId, status, statusChangedAt, planId, createdAt, primaryModality, paymentDueDay, paymentCode");
  studentsQuery = filterSchoolOrReal(studentsQuery, schoolId);
  if (onlyStudentId) studentsQuery = studentsQuery.eq("id", onlyStudentId);
  const [{ data: rawStudents }, adminUserIds, done] = await Promise.all([studentsQuery, fetchAdminUserIdSet(supabase), loadDoneKeys(supabase)]);
  type S = { id: string; userId: string; schoolId: string; status: string; statusChangedAt: string | null; planId: string | null; createdAt: string; primaryModality: string | null; paymentDueDay?: number | null };
  const students = ((rawStudents ?? []) as S[]).filter((s) => !adminUserIds.has(s.userId));
  const withPlan = students.filter((s) => s.planId && (s.status === "ATIVO" || s.status === "INADIMPLENTE"));
  // Quem pode estar em atraso: todos os não inativos (também quem ficou sem plano mas ainda deve).
  const feeStudents = students.filter((s) => s.status === "ATIVO" || s.status === "INADIMPLENTE");
  const active = withPlan.filter((s) => s.status === "ATIVO");
  const ids = withPlan.map((s) => s.id);
  const noPlan = students.filter((s) => !s.planId && s.status === "ATIVO" && noPlanLead(today, s.createdAt));
  const inactive = students.filter((s) => s.status === "INATIVO" && inactiveFarewell(today, s.statusChangedAt));
  const profileIds = [...new Set([...students.filter((s) => s.status === "ATIVO" || s.status === "INADIMPLENTE").map((s) => s.id), ...inactive.map((s) => s.id)])];

  const userIds = [...new Set(students.map((s) => s.userId))];
  const nameByUser = new Map<string, string>();
  const phoneByStudent = new Map<string, string | null>();
  const dobByStudent = new Map<string, string | null>();
  const nameOf = (s: S) => nameByUser.get(s.userId) ?? "—";
  const wa = (studentId: string, message: string) => {
    const phone = phoneByStudent.get(studentId);
    return phone ? buildWhatsAppUrl(phone, message) : null;
  };
  const refOf = (s: unknown) => studentPaymentReference((s as { paymentCode?: number | null }).paymentCode ?? null);
  const notDone = (it: AdminTodoItem) => !done.has(`${it.kind}|${it.key}`);
  const planNames = new Map<string, string>();
  const planMonthlyCap = new Map<string, number>();

  // --- Leituras em paralelo (antes eram ~25 idas seguidas à base de dados) ---
  const fees = new Map<string, { total: number; insuranceYears: string[]; enrollment: boolean }>();
  const feeTrainedRecently = new Set<string>();
  const lastTraining = new Map<string, string>();
  const recentCount = new Map<string, number>();
  const datesByStudent = new Map<string, string[]>();
  const since = addDaysYmd(today, -180);
  const docs = new Map<string, { form: boolean; agreement: boolean; waiver: boolean }>();
  const latestAssessment = new Map<string, { assessedAt: string; nextDueAt: string | null }>();
  const pendingRequest = new Set<string>();
  const weekUsed = new Map<string, number>();
  const weekExtra = new Map<string, number>();
  const loadUsers = async () => {
    for (const part of chunks(userIds, 200)) {
      const { data } = await supabase.from("User").select("id, name, email").in("id", part);
      for (const u of (data ?? []) as { id: string; name: string | null; email: string | null }[]) nameByUser.set(u.id, u.name?.trim() || u.email || "—");
    }
  };
  const loadProfiles = async () => {
    for (const part of chunks(profileIds, 200)) {
      const { data } = await supabase.from("StudentProfile").select("studentId, phone, dateOfBirth").in("studentId", part);
      for (const p of (data ?? []) as { studentId: string; phone: string | null; dateOfBirth: string | null }[]) {
        phoneByStudent.set(p.studentId, p.phone);
        dobByStudent.set(p.studentId, p.dateOfBirth);
      }
    }
  };
  const loadPlans = async () => {
    const { data } = await supabase.from("Plan").select("id, name, max_check_ins_per_month");
    for (const p of (data ?? []) as { id: string; name: string; max_check_ins_per_month: number | null }[]) {
      planNames.set(p.id, p.name);
      if (p.max_check_ins_per_month != null) planMonthlyCap.set(p.id, p.max_check_ins_per_month);
    }
  };
  const loadLateRows = async () => {
    const rows = await Promise.all(
      chunks(feeStudents.map((s) => s.id), 200).map((part) =>
        supabase.from("Payment").select("studentId, amount, referenceMonth").eq("status", "LATE").eq("paymentType", "TUITION").in("studentId", part)
      )
    );
    return rows.flatMap((r) => (r.data ?? []) as { studentId: string; amount: number | string; referenceMonth: string | null }[]);
  };
  const loadFees = async () => {
    for (const part of chunks(feeStudents.map((s) => s.id), 200)) {
      const { data } = await supabase
        .from("Payment")
        .select("studentId, amount, paymentType, referenceYear")
        .eq("status", "LATE")
        .in("paymentType", ["INSURANCE", "ENROLLMENT"])
        .in("studentId", part);
      for (const p of (data ?? []) as { studentId: string; amount: number | string; paymentType: string; referenceYear: string | number | null }[]) {
        const cur = fees.get(p.studentId) ?? { total: 0, insuranceYears: [], enrollment: false };
        cur.total += Number(p.amount) || 0;
        if (p.paymentType === "INSURANCE") cur.insuranceYears.push(p.referenceYear != null ? String(p.referenceYear) : "");
        else cur.enrollment = true;
        fees.set(p.studentId, cur);
      }
    }
    for (const part of chunks([...fees.keys()], 200)) {
      const { data } = await supabase
        .from("Attendance")
        .select("studentId")
        .in("studentId", part)
        .eq("status", "CONFIRMED")
        .gte("occurrenceDate", addDaysYmd(today, -30))
        .lte("occurrenceDate", today);
      for (const a of (data ?? []) as { studentId: string }[]) feeTrainedRecently.add(a.studentId);
    }
  };
  const loadPendingOrders = async () => {
    const orderRows = (onlyStudentId ? [] : await loadOrders(supabase, { statuses: ["PENDING_PAYMENT"], limit: 100 })).filter(
      (o) => !o.schoolId || (schoolId ? o.schoolId === schoolId : o.schoolId !== DEMO_SCHOOL_ID)
    );
    const orderStudentIds = [...new Set(orderRows.map((o) => o.studentId).filter((x): x is string => Boolean(x)))];
    const orderCustomer = new Map<string, { name: string; phone: string | null }>();
    if (orderStudentIds.length) {
      const { data: sRows } = await supabase.from("Student").select("id, userId").in("id", orderStudentIds);
      const uIds = [...new Set(((sRows ?? []) as { userId: string }[]).map((r) => r.userId))];
      const [{ data: uRows }, { data: pRows }] = await Promise.all([
        supabase.from("User").select("id, name, email").in("id", uIds),
        supabase.from("StudentProfile").select("studentId, phone").in("studentId", orderStudentIds),
      ]);
      const uName = new Map(((uRows ?? []) as { id: string; name: string | null; email: string | null }[]).map((u) => [u.id, u.name?.trim() || u.email || "—"]));
      const phoneOf = new Map(((pRows ?? []) as { studentId: string; phone: string | null }[]).map((r) => [r.studentId, r.phone]));
      for (const r of (sRows ?? []) as { id: string; userId: string }[]) {
        orderCustomer.set(r.id, { name: uName.get(r.userId) ?? "—", phone: phoneOf.get(r.id) ?? null });
      }
    }
    const orderPayment = await loadSchoolsPaymentInfo(orderRows.map((o) => orderPaymentSchoolId(o.schoolId)));
    return { orderRows, orderCustomer, orderPayment };
  };
  const loadTrainings = async () => {
    for (const part of chunks(active.map((s) => s.id), 100)) {
      for (let offset = 0; ; offset += 1000) {
        const { data } = await supabase
          .from("Attendance")
          .select("studentId, occurrenceDate")
          .in("studentId", part)
          .eq("status", "CONFIRMED")
          .gte("occurrenceDate", since)
          .lte("occurrenceDate", today)
          .range(offset, offset + 999);
        const batch = (data ?? []) as { studentId: string; occurrenceDate: string }[];
        for (const a of batch) {
          const list = datesByStudent.get(a.studentId) ?? [];
          list.push(String(a.occurrenceDate).slice(0, 10));
          datesByStudent.set(a.studentId, list);
        }
        if (batch.length < 1000) break;
      }
    }
    // Último treino e quantos treinos nas 8 semanas antes dele («antes treinava»).
    for (const [id, dates] of datesByStudent) {
      const last = dates.reduce((m, d) => (d > m ? d : m), "");
      lastTraining.set(id, last);
      recentCount.set(id, dates.filter((d) => daysBetween(d, last) <= 56).length);
    }
  };
  const loadDocs = async () => {
    const settings = await getInsuranceSettings(supabase);
    for (const part of chunks(ids, 200)) {
      const [{ data: waivers }, { data: agreements }, { data: forms }] = await Promise.all([
        supabase.from("StudentWaiver").select("studentId, waiverSigned").in("studentId", part),
        supabase.from("StudentMembershipAgreement").select("studentId, agreementSigned, agreementVersion, contractParty").in("studentId", part),
        supabase.from("StudentEnrollmentForm").select("studentId, formCompleted, formVersion").in("studentId", part),
      ]);
      const w = new Map(((waivers ?? []) as { studentId: string; waiverSigned: boolean }[]).map((r) => [r.studentId, Boolean(r.waiverSigned)]));
      const a = new Map(((agreements ?? []) as { studentId: string; agreementSigned: boolean; agreementVersion: string | null; contractParty: unknown }[]).map((r) => [r.studentId, r]));
      const f = new Map(((forms ?? []) as { studentId: string; formCompleted: boolean; formVersion: string | null }[]).map((r) => [r.studentId, r]));
      for (const id of part) {
        docs.set(id, {
          form: isEnrollmentFormCurrent(f.get(id) ?? null, settings.enrollmentFormVersion),
          agreement: isMembershipAgreementCurrent(a.get(id) ?? null, settings.membershipAgreementVersion, withPlan.find((s) => s.id === id)?.schoolId),
          waiver: w.get(id) ?? false,
        });
      }
    }
  };
  const loadAssessments = async () => {
    for (const part of chunks(active.map((s) => s.id), 200)) {
      const [{ data: rows }, { data: reqs }] = await Promise.all([
        supabase.from("StudentPhysicalAssessment").select("studentId, assessedAt, nextDueAt").eq("status", "SUBMITTED").in("studentId", part).order("assessedAt", { ascending: false }),
        supabase.from("PhysicalAssessmentRequest").select("studentId").eq("status", "PENDING").in("studentId", part),
      ]);
      for (const r of (rows ?? []) as { studentId: string; assessedAt: string; nextDueAt: string | null }[]) {
        if (!latestAssessment.has(r.studentId)) latestAssessment.set(r.studentId, r);
      }
      for (const r of (reqs ?? []) as { studentId: string }[]) pendingRequest.add(r.studentId);
    }
  };
  type TrialRow = { id: string; name: string; contact: string | null; modality: string | null; lessonDate: string | null; lessonId: string | null; convertedToStudent: boolean | null };
  const loadTrials = async () => {
    if (onlyStudentId) return { upcoming: [], trialTime: new Map<string, string>(), trials: [] as TrialRow[] };
    // TrialClass não tem schoolId: a escola vem da aula (lessonId). Com escola escolhida, só as
    // inscrições em aulas dessa escola (igual a /admin/experimentais); sem isto o diretor via as das outras.
    const trialLessonScope = schoolId
      ? ((await supabase.from("Lesson").select("id").eq("schoolId", schoolId)).data ?? []).map((l) => l.id as string)
      : null;
    // «Todas»: fora as aulas da Escola Demo (dados fictícios).
    const demoLessonIds = new Set(
      schoolId ? [] : ((await supabase.from("Lesson").select("id").eq("schoolId", DEMO_SCHOOL_ID)).data ?? []).map((l) => l.id as string)
    );
    const isReal = (t: { lessonId: string | null }) => !t.lessonId || !demoLessonIds.has(t.lessonId);

    const { data: upcomingTrials } = await filterSchools(
      supabase
        .from("TrialClass")
        .select("id, name, contact, modality, lessonDate, lessonId, acceptedAt, convertedToStudent")
        .gte("lessonDate", today)
        .lte("lessonDate", addDaysYmd(today, TRIAL_CONFIRM_DAYS)),
      trialLessonScope,
      "lessonId"
    );
    const upcoming = ((upcomingTrials ?? []) as { id: string; name: string; contact: string | null; modality: string | null; lessonDate: string | null; lessonId: string | null; acceptedAt: string | null; convertedToStudent: boolean | null }[]).filter(
      (t) => !t.convertedToStudent && t.lessonDate && isReal(t)
    );
    const trialLessonIds = [...new Set(upcoming.map((t) => t.lessonId).filter((x): x is string => Boolean(x)))];
    const { data: trialLessons } = trialLessonIds.length
      ? await supabase.from("Lesson").select("id, startTime").in("id", trialLessonIds)
      : { data: [] as { id: string; startTime: string | null }[] };
    const trialTime = new Map(((trialLessons ?? []) as { id: string; startTime: string | null }[]).map((l) => [l.id, (l.startTime ?? "").slice(0, 5)]));
    const { data: trials } = await filterSchools(
      supabase
        .from("TrialClass")
        .select("id, name, contact, modality, lessonDate, lessonId, convertedToStudent")
        .gte("lessonDate", addDaysYmd(today, -14))
        .lte("lessonDate", today),
      trialLessonScope,
      "lessonId"
    );
    return { upcoming, trialTime, trials: ((trials ?? []) as TrialRow[]).filter(isReal) };
  };
  const loadReadiness = async () => {
    if (onlyStudentId) return [];
    const { data: publishedTemplates } = await supabase.from("GraduationTemplate").select("modalityCode").eq("isPublished", true);
    return Promise.all(
      ((publishedTemplates ?? []) as { modalityCode: string }[]).map(async (t) => ({ t, readiness: await loadModalityReadiness(supabase, t.modalityCode).catch(() => null) }))
    );
  };
  const [pausesByStudent, lateRows, { orderRows, orderCustomer, orderPayment }, { upcoming, trialTime, trials }, readinessByTemplate] = await Promise.all([
    loadPausesByStudent(supabase, students.map((s) => s.id)),
    loadLateRows(),
    loadPendingOrders(),
    loadTrials(),
    loadReadiness(),
    loadUsers(),
    loadProfiles(),
    loadPlans(),
    loadFees(),
    loadTrainings(),
    loadDocs(),
    loadAssessments(),
  ]);

  // Segunda volta: o que depende do último treino ou do plano de cada um.
  const weekStudents = active.filter((s) => s.planId && planMonthlyCap.get(s.planId) === KINGDOM_WEEK_MONTHLY_CAP);
  const month = today.slice(0, 7);
  const staleSince = addDaysYmd(today, -PERFORMANCE_STALE_DAYS);
  const evalCandidates = active.filter((s) => (lastTraining.get(s.id) ?? "") >= staleSince);
  const athleteByStudent = new Map<string, string>();
  const lastEvalByAthlete = new Map<string, string>();
  const trainedIds = active.filter((s) => (lastTraining.get(s.id) ?? "") >= addDaysYmd(today, -7)).map((s) => s.id);
  const loadEvaluations = async () => {
    for (const part of chunks(evalCandidates.map((s) => s.id), 200)) {
      const { data } = await supabase.from("Athlete").select("id, studentId").in("studentId", part);
      for (const a of (data ?? []) as { id: string; studentId: string }[]) athleteByStudent.set(a.studentId, a.id);
    }
    for (const part of chunks([...athleteByStudent.values()], 100)) {
      for (let offset = 0; ; offset += 1000) {
        const { data } = await supabase
          .from("AthleteEvaluation")
          .select("athleteId, created_at")
          .in("athleteId", part)
          .gte("created_at", `${since}T00:00:00Z`)
          .range(offset, offset + 999);
        const batch = (data ?? []) as { athleteId: string; created_at: string }[];
        for (const e of batch) {
          const d = String(e.created_at).slice(0, 10);
          if (d > (lastEvalByAthlete.get(e.athleteId) ?? "")) lastEvalByAthlete.set(e.athleteId, d);
        }
        if (batch.length < 1000) break;
      }
    }
  };
  const loadWeek = async () => {
    for (const part of chunks(weekStudents.map((s) => s.id), 100)) {
      const [{ data: att }, { data: extra }] = await Promise.all([
        supabase.from("Attendance").select("studentId").in("studentId", part).eq("status", "CONFIRMED").gte("occurrenceDate", `${month}-01`).lte("occurrenceDate", today),
        supabase.from("StudentExtraSessions").select("studentId, quantity").in("studentId", part).eq("referenceMonth", month),
      ]);
      for (const a of (att ?? []) as { studentId: string }[]) weekUsed.set(a.studentId, (weekUsed.get(a.studentId) ?? 0) + 1);
      for (const e of (extra ?? []) as { studentId: string; quantity: number | null }[]) weekExtra.set(e.studentId, (weekExtra.get(e.studentId) ?? 0) + (e.quantity ?? 0));
    }
  };
  const [sessions] = await Promise.all([loadTrainingSessions(supabase, trainedIds, today), loadEvaluations(), loadWeek()]);

  // Dia de pagamento de cada aluno e pausas (atestado médico: nem atraso nem «a vencer»).
  const dueDayOf = new Map(students.map((s) => [s.id, normalizeDueDay(s.paymentDueDay)]));
  const pausedNow = new Set([...pausesByStudent.entries()].filter(([, ps]) => ps.some((p) => isPauseActiveOn(p, today))).map(([id]) => id));

  // --- Pagamentos em atraso (mensalidades, como a inadimplência do painel) ---
  const late = new Map<string, { total: number; months: string[] }>();
  const dueSoon = new Map<string, { total: number; ref: string; daysLeft: number; dueDay: number }>();
  for (const p of lateRows) {
    const ref = p.referenceMonth ? String(p.referenceMonth).slice(0, 7) : null;
    if (pausedNow.has(p.studentId)) continue;
    const dueDay = dueDayOf.get(p.studentId) ?? TUITION_DUE_DAY;
    // A mensalidade é criada no dia 1 mas só vence no dia de pagamento do aluno: antes disso não está em atraso.
    if (!countsAsLateTuition({ today, referenceMonth: ref, dueDay, status: "ATIVO", paused: false }) && ref) {
      const soon = tuitionDueSoon(today, ref, dueDay);
      if (soon) {
        const d = dueSoon.get(p.studentId) ?? { total: 0, ref, daysLeft: soon.daysLeft, dueDay };
        d.total += Number(p.amount) || 0;
        dueSoon.set(p.studentId, d);
      }
      continue;
    }
    const cur = late.get(p.studentId) ?? { total: 0, months: [] };
    cur.total += Number(p.amount) || 0;
    if (p.referenceMonth) cur.months.push(String(p.referenceMonth).slice(0, 7));
    late.set(p.studentId, cur);
  }
  const pagamentosAll: AdminTodoItem[] = feeStudents
    .filter((s) => late.has(s.id))
    .map((s) => {
      const l = late.get(s.id)!;
      const months = [...new Set(l.months)].sort();
      const oldest = months[0] ?? null;
      return {
        kind: "pagamentos" as const,
        key: todoDoneKey("pagamentos", { id: s.id, ref: oldest, today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: s.planId ? planNames.get(s.planId) ?? "—" : "—" },
          { text: `${l.total.toFixed(0)} €` },
          { text: oldest ? `desde ${monthLabel(oldest)}` : "—", tone: months.length > 1 ? ("red" as const) : ("amber" as const) },
          { text: `${months.length} ${months.length === 1 ? "mês" : "meses"}` },
        ],
        urgency: l.total,
        whatsappUrl: wa(s.id, buildPaymentOverdueMessage(firstName(nameOf(s)), refOf(s))),
        href: `/admin/alunos/${s.id}`,
      };
    })
    .sort((a, b) => b.urgency - a.urgency);
  const pagamentos = pagamentosAll.filter(notDone);
  const lateHandled = pagamentosAll.length - pagamentos.length;
  const lateTotal = pagamentos.reduce((acc, it) => acc + (late.get(it.studentId!)?.total ?? 0), 0);

  // --- Seguros e matrículas em atraso (alunos não inativos; quem está a treinar primeiro) ---
  const seguros: AdminTodoItem[] = feeStudents
    .filter((s) => fees.has(s.id))
    .map((s) => {
      const f = fees.get(s.id)!;
      const years = [...new Set(f.insuranceYears.filter(Boolean))].sort();
      const parts = [
        f.insuranceYears.length ? (years.length ? `Seguro ${years.join(", ")}` : "Seguro") : null,
        f.enrollment ? "Matrícula" : null,
      ].filter(Boolean) as string[];
      const trained = feeTrainedRecently.has(s.id);
      const what =
        f.insuranceYears.length && f.enrollment
          ? `o seguro desportivo e a matrícula (${f.total.toFixed(0)} €)`
          : f.insuranceYears.length
            ? `o seguro desportivo${years.length ? ` de ${years.join(" e ")}` : ""} (${f.total.toFixed(0)} €)`
            : `a matrícula (${f.total.toFixed(0)} €)`;
      return {
        kind: "seguros" as const,
        key: todoDoneKey("seguros", { id: s.id, ref: parts.join("+"), today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: parts.join(" + ") },
          { text: `${f.total.toFixed(0)} €` },
          { text: trained ? "está a treinar" : "sem treinos em 30 dias", tone: trained ? ("red" as const) : undefined },
        ],
        // Quem treinou nos últimos 30 dias vem primeiro; depois o valor.
        urgency: (trained ? 1_000_000 : 0) + f.total,
        whatsappUrl: wa(s.id, buildFeesOverdueMessage(firstName(nameOf(s)), what, refOf(s))),
        href: `/admin/alunos/${s.id}/plano-seguro`,
      };
    })
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);
  const feesTotal = seguros.reduce((acc, it) => acc + (fees.get(it.studentId!)?.total ?? 0), 0);
  const feesTraining = seguros.filter((it) => feeTrainedRecently.has(it.studentId!)).length;

  // --- Encomendas da loja por pagar ---
  const encomendas: AdminTodoItem[] = orderRows
    .map((o) => {
      const c = o.studentId ? orderCustomer.get(o.studentId) : null;
      const name = c?.name ?? o.customerName ?? "Cliente";
      const phone = c?.phone ?? o.customerPhone ?? null;
      const days = Math.max(0, daysBetween(o.createdAt.slice(0, 10), today));
      const items = o.lines.map((l) => `${l.quantity}× ${l.productName} ${lineLabel(l)}`).join(", ");
      const total = `${o.totalAmount % 1 === 0 ? o.totalAmount.toFixed(0) : o.totalAmount.toFixed(2).replace(".", ",")} €`;
      const msg = buildOrderPaymentMessage(name, {
        reference: orderReference(o.number),
        descriptor: [...new Set(o.lines.map((l) => l.productName))].join(", "),
        total,
        items,
        payment: orderPayment.get(orderPaymentSchoolId(o.schoolId)) ?? NO_SCHOOL_PAYMENT_INFO,
      });
      return {
        kind: "encomendas" as const,
        key: todoDoneKey("encomendas", { id: o.id, ref: null, today }),
        studentId: o.studentId,
        name,
        cells: [
          { text: `${orderReference(o.number)} · ${items}` },
          { text: total },
          { text: days === 0 ? "hoje" : `há ${days} ${dayWord(days)}`, tone: days >= 7 ? ("red" as const) : undefined },
        ],
        urgency: days,
        whatsappUrl: phone ? buildWhatsAppUrl(phone, msg) : null,
        href: "/admin/loja/encomendas",
        orderId: o.id,
      };
    })
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);
  const ordersTotal = orderRows.reduce((acc, o) => (encomendas.some((e) => e.orderId === o.id) ? acc + o.totalAmount : acc), 0);

  // --- Em risco de sair: ativos com plano sem treinar há 7+ dias ---
  // Quem está em pausa (atestado médico) não conta: já é acompanhado no quadro «Pausas».
  const risco: AdminTodoItem[] = active
    .filter((s) => !pausedNow.has(s.id))
    .map((s) => {
      const last = lastTraining.get(s.id) ?? null;
      const r = churnRisk({ today, lastTraining: last, createdAt: s.createdAt });
      if (!r) return null;
      const perWeek = (recentCount.get(s.id) ?? 0) / 8;
      return {
        kind: "risco" as const,
        key: todoDoneKey("risco", { id: s.id, ref: last ?? "never", today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: s.primaryModality ? lessonModalityLabel(s.primaryModality) : "—" },
          {
            // Só lemos 6 meses de presenças: sem treinos nesse período e conta mais antiga = «há mais de 6 meses».
            text: r.neverTrained ? (r.daysSince > 180 ? "há mais de 6 meses" : "nunca treinou") : `há ${r.daysSince} ${dayWord(r.daysSince)}`,
            tone: r.daysSince >= 21 ? ("red" as const) : ("amber" as const),
          },
          { text: r.neverTrained ? "—" : perWeek >= 0.5 ? `${perWeek.toFixed(1).replace(".", ",")}× por semana` : "pouco frequente" },
          { text: s.planId ? planNames.get(s.planId) ?? "—" : "—" },
        ],
        urgency: r.daysSince,
        whatsappUrl: wa(s.id, buildMissYouMessage(firstName(nameOf(s)))),
        href: `/admin/alunos/${s.id}`,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Alunos inativados: mensagem de despedida; só sai da lista quando for removido do grupo de WhatsApp ---
  const inativos: AdminTodoItem[] = inactive
    .map((s) => {
      const { days } = inactiveFarewell(today, s.statusChangedAt)!;
      const hasPhone = Boolean(phoneByStudent.get(s.id));
      return {
        kind: "inativos" as const,
        key: todoDoneKey("inativos", { id: s.id, ref: String(s.statusChangedAt).slice(0, 10), today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: s.primaryModality ? lessonModalityLabel(s.primaryModality) : "—" },
          { text: days === 0 ? "hoje" : `há ${days} ${dayWord(days)}` },
          { text: hasPhone ? "com telefone" : "sem telefone", tone: hasPhone ? undefined : ("amber" as const) },
        ],
        urgency: days,
        whatsappUrl: wa(s.id, buildFarewellMessage(firstName(nameOf(s)))),
        href: `/admin/alunos/${s.id}`,
      };
    })
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Carga de treino alta (> 2× o normal; a zona «alta» do aluno continua em 1,5×, aqui a régua é mais alta para não alertar por treinos técnicos) ---
  const carga: AdminTodoItem[] = active
    .filter((s) => trainedIds.includes(s.id))
    .map((s) => ({ s, load: computeTrainingLoad(sessions.get(s.id) ?? [], today) }))
    .filter(({ load }) => load.ratio != null && load.ratio > 2)
    .map(({ s, load }) => ({
      kind: "carga" as const,
      key: todoDoneKey("carga", { id: s.id, today }),
      studentId: s.id,
      name: nameOf(s),
      cells: [
        { text: s.primaryModality ? lessonModalityLabel(s.primaryModality) : "—" },
        { text: `${load.ratio!.toFixed(2).replace(".", ",")}×`, tone: "red" as const },
        { text: `${load.sessions7d} treinos em 7 dias` },
      ],
      urgency: load.ratio!,
      whatsappUrl: null,
      href: `/coach/carga?turma=todas&aluno=${s.id}`,
    }))
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Adesões por concluir (com plano, documentos em falta) ---
  const adesao: AdminTodoItem[] = withPlan
    .map((s) => {
      const d = docs.get(s.id);
      if (!d || (d.form && d.agreement && d.waiver)) return null;
      const missing = [!d.form && "ficha de inscrição", !d.agreement && "contrato", !d.waiver && "termo"].filter(Boolean) as string[];
      const age = daysBetween(s.createdAt.slice(0, 10), today);
      return {
        kind: "adesao" as const,
        key: todoDoneKey("adesao", { id: s.id, today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: s.planId ? planNames.get(s.planId) ?? "—" : "—" },
          { text: missing.join(", "), tone: "amber" as const },
          { text: `há ${age} ${dayWord(age)}` },
        ],
        urgency: age,
        whatsappUrl: wa(s.id, buildDocumentsPendingMessage(firstName(nameOf(s)), `${origin}/adesao`)),
        href: `/admin/alunos/${s.id}`,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Avaliações físicas a renovar ---
  const fisicas: AdminTodoItem[] = active
    .filter((s) => !pausedNow.has(s.id)) // em pausa (atestado): não faz avaliação
    .map((s) => {
      const last = latestAssessment.get(s.id);
      const due = last ? physicalDue(today, last.nextDueAt) : null;
      if (!last || !due) return null;
      const dueYmd = String(last.nextDueAt).slice(0, 10);
      return {
        kind: "fisicas" as const,
        key: todoDoneKey("fisicas", { id: s.id, ref: dueYmd, today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: shortDate(String(last.assessedAt).slice(0, 10)) },
          { text: due.daysLeft < 0 ? `venceu a ${shortDate(dueYmd)}` : `vence a ${shortDate(dueYmd)}`, tone: due.daysLeft < 0 ? ("red" as const) : due.daysLeft <= 7 ? ("amber" as const) : undefined },
          { text: pendingRequest.has(s.id) ? "pedido feito" : "—", tone: pendingRequest.has(s.id) ? ("green" as const) : undefined },
        ],
        urgency: -due.daysLeft,
        whatsappUrl: null,
        href: `/admin/alunos/${s.id}/avaliacao-fisica`,
        requested: pendingRequest.has(s.id),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Performance por avaliar: a treinar nos últimos 30 dias e sem AthleteEvaluation há 30+ dias (ou nunca) ---
  const performance: AdminTodoItem[] = evalCandidates
    .map((s) => {
      const athleteId = athleteByStudent.get(s.id);
      const lastEval = athleteId ? lastEvalByAthlete.get(athleteId) ?? null : null;
      const days = lastEval ? daysBetween(lastEval, today) : null;
      if (days != null && days < PERFORMANCE_STALE_DAYS) return null;
      const lastTrain = lastTraining.get(s.id)!;
      const trainDays = daysBetween(lastTrain, today);
      return {
        kind: "performance" as const,
        key: todoDoneKey("performance", { id: s.id, today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: s.primaryModality ? lessonModalityLabel(s.primaryModality) : "—" },
          // Só lemos 6 meses de avaliações: sem nenhuma nesse período = «nunca / há mais de 6 meses».
          { text: days == null ? "nunca (ou há mais de 6 meses)" : `há ${days} ${dayWord(days)}`, tone: days == null || days >= 60 ? ("red" as const) : ("amber" as const) },
          { text: trainDays === 0 ? "hoje" : `há ${trainDays} ${dayWord(trainDays)}` },
        ],
        urgency: days ?? 10_000,
        whatsappUrl: null,
        href: `/coach/alunos/${s.id}`,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  const confirmar: AdminTodoItem[] = upcoming
    .map((t) => {
      const date = (t.lessonDate as string).slice(0, 10);
      const daysAhead = daysBetween(today, date);
      const time = t.lessonId ? trialTime.get(t.lessonId) ?? "" : "";
      const modality = t.modality ? lessonModalityLabel(t.modality) : "a aula";
      const dayLabel =
        daysAhead === 0 && !absoluteDates
          ? "hoje"
          : daysAhead === 1 && !absoluteDates
            ? "amanhã"
            : new Date(`${date}T12:00:00Z`).toLocaleDateString("pt-PT", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Lisbon" });
      const accepted = Boolean(t.acceptedAt);
      return {
        kind: "confirmar" as const,
        key: todoDoneKey("confirmar", { id: t.id, ref: date, today }),
        studentId: null,
        name: t.name || "—",
        cells: [
          { text: modality },
          { text: time ? `${dayLabel} · ${time}` : dayLabel, tone: daysAhead === 0 ? ("red" as const) : undefined },
          { text: accepted ? "Aceite" : "Pedido por aceitar", tone: accepted ? ("green" as const) : ("amber" as const) },
          { text: t.contact || "sem contacto", tone: t.contact ? undefined : ("amber" as const) },
        ],
        urgency: TRIAL_CONFIRM_DAYS - daysAhead,
        whatsappUrl: t.contact ? buildWhatsAppUrl(t.contact, buildTrialConfirmationMessage(t.name || "", modality, time || "à hora marcada", dayLabel === "amanhã" ? "amanhã" : dayLabel)) : null,
        href: "/admin/experimentais",
        trialId: t.id,
        accepted,
      };
    })
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Experimentais por converter ---
  const experimentais: AdminTodoItem[] = trials
    .map((t) => {
      const r = trialToConvert(today, t.lessonDate, Boolean(t.convertedToStudent));
      if (!r) return null;
      const modality = t.modality ? lessonModalityLabel(t.modality) : "a aula";
      return {
        kind: "experimentais" as const,
        key: todoDoneKey("experimentais", { id: t.id, today }),
        studentId: null,
        name: t.name || "—",
        cells: [
          { text: modality },
          { text: r.daysAgo === 0 ? "hoje" : `há ${r.daysAgo} ${dayWord(r.daysAgo)}` },
          { text: t.contact || "sem contacto", tone: t.contact ? undefined : ("amber" as const) },
        ],
        urgency: r.daysAgo,
        whatsappUrl: t.contact ? buildWhatsAppUrl(t.contact, buildTrialFollowUpMessage(t.name || "", modality, `${origin}/planos`)) : null,
        href: "/admin/experimentais",
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Mensalidades a vencer (nos 3 dias antes do dia de pagamento de cada aluno) ---
  const vencer: AdminTodoItem[] = withPlan
    .filter((s) => dueSoon.has(s.id))
    .map((s) => {
      const d = dueSoon.get(s.id)!;
      const dueLabel = d.daysLeft === 0 && !absoluteDates ? "hoje" : d.daysLeft === 1 && !absoluteDates ? "amanhã" : `a ${shortDate(tuitionDueDate(d.ref, d.dueDay))}`;
      return {
        kind: "vencer" as const,
        key: todoDoneKey("vencer", { id: s.id, ref: d.ref, today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: s.planId ? planNames.get(s.planId) ?? "—" : "—" },
          { text: `${d.total.toFixed(0)} €` },
          { text: `vence ${dueLabel}`, tone: d.daysLeft <= 1 ? ("amber" as const) : undefined },
        ],
        urgency: -d.daysLeft,
        whatsappUrl: wa(s.id, buildDueSoonMessage(firstName(nameOf(s)), dueLabel, refOf(s))),
        href: `/admin/alunos/${s.id}`,
      };
    })
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Kingdom Week (5 aulas/mês): na 4.ª aula (ou já esgotado) avisar por WhatsApp ---
  const semana: AdminTodoItem[] = weekStudents
    .map((s) => {
      const used = weekUsed.get(s.id) ?? 0;
      const limit = KINGDOM_WEEK_MONTHLY_CAP + (weekExtra.get(s.id) ?? 0);
      if (used < limit - 1) return null;
      const exhausted = used >= limit;
      return {
        kind: "semana" as const,
        key: todoDoneKey("semana", { id: s.id, ref: `${month}:${used}`, today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: `${used} de ${limit} aulas`, tone: exhausted ? ("red" as const) : ("amber" as const) },
          { text: exhausted ? "esgotado" : `falta ${limit - used}` },
          { text: monthLabel(month) },
        ],
        urgency: used,
        whatsappUrl: wa(s.id, buildWeekLimitMessage(firstName(nameOf(s)), used, limit)),
        href: `/admin/alunos/${s.id}`,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Registados sem plano (contas dos últimos 60 dias) ---
  const semplano: AdminTodoItem[] = noPlan
    .map((s) => {
      const lead = noPlanLead(today, s.createdAt)!;
      return {
        kind: "semplano" as const,
        key: todoDoneKey("semplano", { id: s.id, today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: s.primaryModality ? lessonModalityLabel(s.primaryModality) : "—" },
          { text: `há ${lead.days} ${dayWord(lead.days)}`, tone: lead.days >= 7 ? ("amber" as const) : undefined },
          { text: phoneByStudent.get(s.id) ? "com telefone" : "sem telefone", tone: phoneByStudent.get(s.id) ? undefined : ("amber" as const) },
        ],
        urgency: -lead.days,
        whatsappUrl: wa(s.id, buildChoosePlanMessage(firstName(nameOf(s)), `${origin}/escolher-plano`)),
        href: `/admin/alunos/${s.id}`,
      };
    })
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Aptos para exame (modalidades com graduação publicada, sem convocatória ativa) ---
  // Em pausa (atestado) fica de fora: não vai ser convocado enquanto estiver de baixa.
  const inScope = new Set(active.filter((s) => !pausedNow.has(s.id)).map((s) => s.id));
  const exame: AdminTodoItem[] = [];
  for (const { t, readiness } of readinessByTemplate) {
    for (const r of readiness?.students ?? []) {
      if (!inScope.has(r.studentId) || !r.progress.isReadyForExam || r.activeConvocation || !r.progress.next) continue;
      const item: AdminTodoItem = {
        kind: "exame",
        key: todoDoneKey("exame", { id: r.studentId, ref: `${t.modalityCode}:${r.progress.next.id}`, today }),
        studentId: r.studentId,
        name: r.name,
        cells: [
          { text: lessonModalityLabel(t.modalityCode) },
          { text: r.progress.current?.name ?? "sem graduação" },
          { text: r.progress.next.name, tone: "green" },
        ],
        urgency: r.progress.qualifyingMonthsSinceLastGrade,
        whatsappUrl: null,
        href: "/coach/graduacao",
      };
      if (notDone(item)) exame.push(item);
    }
  }
  exame.sort((a, b) => b.urgency - a.urgency);

  // --- Aniversários (hoje e amanhã) ---
  const aniversarios: AdminTodoItem[] = students
    .filter((s) => s.status === "ATIVO" || s.status === "INADIMPLENTE")
    .map((s) => {
      const b = birthdaySoon(today, dobByStudent.get(s.id) ?? null, birthdayDays);
      if (!b) return null;
      return {
        kind: "aniversarios" as const,
        key: todoDoneKey("aniversarios", { id: s.id, today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: absoluteDates || b.inDays > 1 ? shortDate(addDaysYmd(today, b.inDays)) : b.inDays === 0 ? "hoje" : "amanhã", tone: b.inDays === 0 ? ("green" as const) : undefined },
          { text: b.age > 0 && b.age < 110 ? `faz ${b.age} anos` : "—" },
        ],
        urgency: -b.inDays,
        whatsappUrl: wa(s.id, buildBirthdayMessage(firstName(nameOf(s)))),
        href: `/admin/alunos/${s.id}`,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .filter(notDone)
    .sort((a, b) => b.urgency - a.urgency);

  // --- Pausas (atestado médico): regressos recentes (data ou 1.º check-in) e acompanhamento
  //     de 15 em 15 dias por WhatsApp enquanto a pausa dura (cada «Feito» vale para 15 dias) ---
  const pausas: AdminTodoItem[] = [];
  for (const s of students) {
    for (const p of pausesByStudent.get(s.id) ?? []) {
      const since = daysBetween(p.startDate, today);
      const returnedRecently = Boolean(p.endDate && p.endDate <= today && daysBetween(p.endDate, today) <= 3);
      const followUp = isPauseActiveOn(p, today) && since >= PAUSE_FOLLOW_UP_DAYS;
      if (!returnedRecently && !followUp) continue;
      const cycle = Math.floor(since / PAUSE_FOLLOW_UP_DAYS);
      const sinceLabel = since >= 60 ? `há ${Math.floor(since / 30)} meses` : `há ${since} dias`;
      pausas.push({
        kind: "pausas" as const,
        key: todoDoneKey("pausas", { id: s.id, ref: returnedRecently ? `${p.id}:fim` : `${p.id}:${cycle}`, today }),
        studentId: s.id,
        name: nameOf(s),
        cells: [
          { text: shortDate(p.startDate) },
          { text: p.endDate ? shortDate(p.endDate) : p.expectedEndDate ? `prev. ${shortDate(p.expectedEndDate)}` : "sem data" },
          returnedRecently
            ? { text: `Regressou a ${shortDate(p.endDate!)}`, tone: "green" as const }
            : { text: `Em pausa ${sinceLabel}`, tone: since >= 90 && !p.expectedEndDate ? ("amber" as const) : undefined },
        ],
        urgency: returnedRecently ? 1000 : since,
        whatsappUrl: returnedRecently ? null : wa(s.id, buildPauseCheckInMessage(firstName(nameOf(s)))),
        href: `/admin/alunos/${s.id}`,
      });
    }
  }
  pausas.sort((a, b) => b.urgency - a.urgency);
  const pausasVisible = pausas.filter(notDone);
  pausas.length = 0;
  pausas.push(...pausasVisible);

  const groups: Record<AdminTodoKind, AdminTodoGroup> = {
    pagamentos: {
      kind: "pagamentos", tone: "red", title: "Pagamentos em atraso", items: pagamentos,
      summary: pagamentos.length ? `${lateTotal.toFixed(0)} € em mensalidades em atraso${lateHandled ? ` · mais ${lateHandled} já ${lateHandled === 1 ? "tratado" : "tratados"}` : ""}` : "",
      info: "Alunos com a mensalidade por pagar depois do dia de pagamento deles (a mesma regra de Alunos e do Financeiro). Quem marcas como «Feito» sai daqui e volta a aparecer na semana seguinte se continuar por pagar.",
      columns: ["Aluno", "Plano", "Valor", "Em atraso", "Meses", ""],
    },
    seguros: {
      kind: "seguros", tone: "red", title: "Seguros e matrículas em atraso", items: seguros,
      summary: seguros.length ? `${feesTotal.toFixed(0)} € · ${feesTraining} a treinar sem seguro pago` : "",
      info: "Alunos ativos ou inadimplentes com o seguro desportivo ou a matrícula em atraso. Primeiro quem treinou nos últimos 30 dias (está a treinar sem seguro pago). Ao marcar «Feito», volta na semana seguinte se continuar por pagar.",
      columns: ["Aluno", "Falta", "Valor", "Treinos", ""],
    },
    encomendas: {
      kind: "encomendas", tone: "amber", title: "Encomendas por pagar", items: encomendas,
      summary: encomendas.length ? `${ordersTotal.toFixed(0)} € por receber · a mais antiga: há ${encomendas[0].urgency} ${dayWord(encomendas[0].urgency)}` : "",
      info: "Encomendas da loja ainda por pagar (pré-encomendas dos alunos e dos amigos). Confirma o pagamento aqui ou envia o lembrete por WhatsApp. Sai da lista quando é paga ou cancelada.",
      columns: ["Cliente", "Encomenda", "Valor", "Feita", ""],
    },
    vencer: {
      kind: "vencer", tone: "amber", title: "Mensalidades a vencer", items: vencer,
      summary: vencer.length ? "Vencem nos próximos 3 dias (prazo: dia de pagamento de cada aluno)" : "",
      info: "Mensalidades do mês ainda por pagar a 3 dias ou menos do dia de pagamento do aluno. Um lembrete antes evita atrasos.",
      columns: ["Aluno", "Plano", "Valor", "Prazo", ""],
    },
    pausas: {
      kind: "pausas", tone: "blue", title: "Pausas", items: pausas,
      summary: pausas.length ? "Acompanhar quem está de baixa (de 15 em 15 dias) e regressos" : "",
      info: "Alunos em pausa de mensalidade (ex.: atestado médico). A cada 15 dias de pausa aparecem para uma mensagem de acompanhamento por WhatsApp; «Feito» esconde até aos 15 dias seguintes. Também mostra quem regressou nos últimos 3 dias (pela data prevista ou pelo primeiro check-in) — a cobrança volta no dia de pagamento.",
      columns: ["Aluno", "Desde", "Regresso", "Situação", ""],
    },
    semana: {
      kind: "semana", tone: "amber", title: "Pack 5 Aulas no limite", items: semana,
      summary: semana.length ? "Na última aula do mês (ou já esgotaram)" : "",
      info: "Alunos do plano Pack 5 Aulas (5 aulas/mês) que já fizeram a 4.ª aula do mês ou esgotaram o limite. Avisa por WhatsApp e, se quiserem treinar mais, concede aulas extra na ficha. Volta a aparecer se fizerem mais uma aula.",
      columns: ["Aluno", "Aulas", "Estado", "Mês", ""],
    },
    semplano: {
      kind: "semplano", tone: "blue", title: "Registados sem plano", items: semplano,
      summary: semplano.length ? "Criaram conta nos últimos 60 dias e não escolheram plano" : "",
      info: "Contas de aluno ativas, criadas há 1 a 60 dias, ainda sem plano. É receita à porta: um contacto ajuda a decidir.",
      columns: ["Aluno", "Modalidade", "Registado", "Contacto", ""],
    },
    exame: {
      kind: "exame", tone: "green", title: "Aptos para exame", items: exame,
      summary: exame.length ? "Cumprem os requisitos do próximo grau e ainda não foram convocados" : "",
      info: "Alunos que cumprem todos os requisitos do próximo grau (presenças, média, avaliação física, requisitos) nas modalidades com graduação publicada, sem convocatória ativa.",
      columns: ["Aluno", "Modalidade", "Grau atual", "Próximo grau", ""],
    },
    aniversarios: {
      kind: "aniversarios", tone: "green", title: "Aniversários", items: aniversarios,
      summary: aniversarios.length ? "Hoje e amanhã" : "",
      info: "Alunos ativos que fazem anos hoje ou amanhã (data de nascimento do perfil).",
      columns: ["Aluno", "Quando", "Idade", ""],
    },
    risco: {
      kind: "risco", tone: "red", title: "Em risco de sair", items: risco,
      summary: risco.length ? "Sem treinar há mais de 7 dias, com plano ativo" : "",
      info: "Alunos ativos com plano cujo último treino confirmado foi há 7 dias ou mais (ou que nunca treinaram). Ao marcar «Feito», só volta se o aluno treinar e deixar outra vez.",
      columns: ["Aluno", "Modalidade", "Último treino", "Antes treinava", "Plano", ""],
    },
    inativos: {
      kind: "inativos", tone: "amber", title: "Alunos inativados", items: inativos,
      summary: inativos.length ? "Enviar a despedida e remover do grupo de WhatsApp" : "",
      info: "Alunos que passaram a inativos nos últimos 90 dias (à mão ou por 2+ meses em atraso). Envia a mensagem de despedida e, depois, remove-os do grupo de WhatsApp. Só marca «Removido do grupo» no fim: é isso que tira o aluno da lista.",
      columns: ["Aluno", "Modalidade", "Inativado", "Contacto", ""],
    },
    carga: {
      kind: "carga", tone: "amber", title: "Carga de treino alta", items: carga,
      summary: carga.length ? "Mais do dobro do normal nos últimos 7 dias" : "",
      info: "Esforço (RPE) × minutos dos últimos 7 dias comparado com a média das 4 semanas anteriores. Só alerta acima de 2×; o aluno vê o aviso a partir de 1,5×.",
      columns: ["Aluno", "Modalidade", "Rácio", "Treinos", ""],
    },
    adesao: {
      kind: "adesao", tone: "amber", title: "Adesões por concluir", items: adesao,
      summary: adesao.length ? "Têm plano mas faltam documentos" : "",
      info: "Alunos com plano a quem falta a ficha de inscrição, o contrato ou o termo de responsabilidade na versão atual.",
      columns: ["Aluno", "Plano", "Falta", "Inscrito", ""],
    },
    fisicas: {
      kind: "fisicas", tone: "blue", title: "Avaliações físicas a renovar", items: fisicas,
      summary: fisicas.length ? "Vencem nos próximos 30 dias ou já venceram" : "",
      info: "A avaliação física renova a cada 6 meses. Aparecem os alunos ativos cuja próxima avaliação vence nos próximos 30 dias ou já passou.",
      columns: ["Aluno", "Última", "Vencimento", "Pedido", ""],
    },
    performance: {
      kind: "performance", tone: "blue", title: "Performance por avaliar", items: performance,
      summary: performance.length ? `A treinar e sem avaliação de performance há ${PERFORMANCE_STALE_DAYS}+ dias` : "",
      info: `Alunos ativos que treinaram nos últimos ${PERFORMANCE_STALE_DAYS} dias e cuja última avaliação de performance foi há ${PERFORMANCE_STALE_DAYS} dias ou mais (ou que nunca foram avaliados). Ao marcar «Feito», volta na semana seguinte se continuar por avaliar.`,
      columns: ["Aluno", "Modalidade", "Última avaliação", "Último treino", ""],
    },
    confirmar: {
      kind: "confirmar", tone: "amber", title: "Experimentais por confirmar", items: confirmar,
      summary: confirmar.length ? "Aulas experimentais de hoje e dos próximos 2 dias" : "",
      info: "Aulas experimentais marcadas para hoje e para os próximos 2 dias. Aceita o pedido, se ainda não estiver aceite, e confirma a presença por WhatsApp com a mensagem padrão.",
      columns: ["Nome", "Aula", "Quando", "Estado", "Contacto", ""],
    },
    experimentais: {
      kind: "experimentais", tone: "blue", title: "Experimentais por converter", items: experimentais,
      summary: experimentais.length ? "Fizeram aula experimental nos últimos 14 dias" : "",
      info: "Aulas experimentais dos últimos 14 dias que ainda não passaram a aluno.",
      columns: ["Nome", "Aula", "Quando", "Contacto", ""],
    },
  };
  return ADMIN_TODO_ORDER.map((k) => groups[k]);
}
