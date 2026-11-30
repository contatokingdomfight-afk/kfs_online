import type { SupabaseClient } from "@supabase/supabase-js";
import { wellnessSummaryText } from "@/lib/wellness-score";
import { isLessonParticipationAllowedByPlan } from "@/lib/dashboard-lesson-filter";
import { isFamilyPlan } from "@/lib/kingdom-plans-constants";
import { loadFamilyReferencePlanIdByStudent } from "@/lib/family-effective-plan";
import { currentReferenceMonthLisbon } from "@/lib/lisbon-payment-dates";

const MODALITIES_LIST = ["MUAY_THAI", "BOXING", "KICKBOXING", "MMA"] as const;

/** Quem pode aparecer na lista de check-in: ativos e inadimplentes (mensalidade em atraso continua a treinar). */
const CHECK_IN_STATUSES = new Set(["ATIVO", "INADIMPLENTE"]);

export type CoachLessonWellnessZone = "GREEN" | "YELLOW" | "RED";

export type CoachLessonStudentRow = {
  studentId: string;
  name: string | null;
  email: string;
  planLabel: string | null;
  attendanceId: string | null;
  status: string | null;
  checkedInAt: string | null;
  avatarUrl: string | null;
  phone: string | null;
  weightKg: number | null;
  heightCm: number | null;
  medicalNotes: string | null;
  emergencyContact: string | null;
  evaluatedInThisLesson: boolean;
  lastEvalScoresByModality?: Record<string, Record<string, number>>;
  preLessonWellness: { zone: CoachLessonWellnessZone; tooltip: string } | null;
  /** Zona de carga de treino (rácio agudo/crónico), preenchida pela página da aula. */
  trainingLoad?: { zone: "low" | "ideal" | "caution" | "high" | "insufficient"; ratio: number | null; trained7d: number } | null;
  rpe: number | null;
  rpeRecordedAt: string | null;
  /** Quem deu a nota: STUDENT (o aluno) ou COACH (estimativa na aula). */
  rpeSource: "STUDENT" | "COACH" | null;
  /** Nota do próprio professor (guardada à parte, mesmo que o aluno tenha respondido). */
  coachRpe: number | null;
  /** Carga cognitiva dada pelo aluno: 1 Leve, 2 Médio, 3 Muito, 4 No limite. */
  mindLoad: number | null;
  /** null quando o plano não tem limite mensal de check-ins. */
  monthlyLimit: { used: number; limit: number; remaining: number } | null;
  /** true = "check-in avulso" (aluno de outra modalidade/plano, marcado manualmente). */
  isCrossModality: boolean;
  /** Seguro e/ou matrícula em atraso (ex.: «Seguro por pagar») — só aviso, não bloqueia. */
  feesDue: string | null;
  /** Mensalidade em atraso (aluno INADIMPLENTE) — só aviso, não bloqueia a presença. */
  tuitionLate?: boolean;
};

export type CoachLessonContext = {
  lessonId: string;
  occurrenceYmd: string;
  schoolId: string;
  modality: string;
  isOpenClass: boolean;
  /** true = restrita a alunos marcados como "atleta de competição" (Student.competitionAthlete). */
  athletesOnly?: boolean;
};

type PlanRow = {
  id: string;
  name: string;
  modalityScope: string | null;
  includes_check_in: boolean | null;
  isActive: boolean | null;
  max_check_ins_per_month?: number | null;
};

type StudentRow = {
  id: string;
  userId: string;
  planId: string | null;
  primaryModality: string | null;
  /** Plano de 2 modalidades (DUAL): a 2.ª modalidade escolhida. */
  secondaryModality?: string | null;
  status: string;
  competitionAthlete?: boolean;
  /** Modalidades extra (ex.: KIDS que também treina nos adultos). */
  extraModalities?: string[] | null;
};

function buildPlanAccessInput(
  student: StudentRow,
  plan: PlanRow | undefined
): {
  hasPlan: boolean;
  hasCheckIn: boolean;
  allowedModalities: string[];
  studentPrimaryModality: string | null;
  modalitiesListLength: number;
  extraModalities: string[];
} {
  if (!student.planId || !plan || plan.isActive === false) {
    return {
      hasPlan: false,
      hasCheckIn: false,
      allowedModalities: [],
      studentPrimaryModality: null,
      modalitiesListLength: MODALITIES_LIST.length,
      extraModalities: [],
    };
  }

  const modalityScope = plan.modalityScope ?? "NONE";
  const primaryModality = student.primaryModality ?? null;

  let allowedModalities: string[] = [];
  if (modalityScope === "NONE") {
    allowedModalities = [];
  } else if (modalityScope === "SINGLE" && primaryModality) {
    allowedModalities = [primaryModality];
  } else if (modalityScope === "DUAL" && primaryModality) {
    const secondary = student.secondaryModality ?? null;
    allowedModalities = secondary && secondary !== primaryModality ? [primaryModality, secondary] : [primaryModality];
  } else {
    allowedModalities = [...MODALITIES_LIST];
  }

  return {
    hasPlan: true,
    hasCheckIn: (plan.includes_check_in ?? true) === true,
    allowedModalities,
    studentPrimaryModality: primaryModality,
    modalitiesListLength: MODALITIES_LIST.length,
    extraModalities: student.extraModalities ?? [],
  };
}

/** Verifica se o aluno (dados em memória) pode participar nesta aula. */
export function isStudentEligibleForCoachLesson(
  student: StudentRow,
  plan: PlanRow | undefined,
  lesson: Pick<CoachLessonContext, "modality" | "isOpenClass" | "athletesOnly">
): boolean {
  if (!CHECK_IN_STATUSES.has(student.status)) return false;
  if (lesson.athletesOnly && !student.competitionAthlete) return false;
  const access = buildPlanAccessInput(student, plan);
  return isLessonParticipationAllowedByPlan(
    {
      modality: lesson.modality,
      isOpenClass: lesson.isOpenClass,
    },
    access
  );
}

/** Aluno só com créditos avulsos (sem plano com check-in incluído). */
export function isStudentEligibleForDropInLesson(
  student: StudentRow,
  lesson: Pick<CoachLessonContext, "modality" | "isOpenClass" | "athletesOnly">
): boolean {
  if (!CHECK_IN_STATUSES.has(student.status)) return false;
  if (lesson.athletesOnly && !student.competitionAthlete) return false;
  if (lesson.isOpenClass) return true;
  if (!student.primaryModality) return false;
  return student.primaryModality === lesson.modality;
}

function isDropInOnlyStudent(student: StudentRow, plan: PlanRow | undefined): boolean {
  return !buildPlanAccessInput(student, plan).hasCheckIn;
}

/**
 * Verifica se o aluno pode ser marcado presente via "check-in avulso" — ignora a
 * modalidade/âmbito do plano (é exatamente para quando não bate), mas continua a exigir
 * plano ativo com check-in incluído, e "só atletas" quando aplicável.
 */
export function isStudentEligibleForCrossModalityCheckIn(
  student: StudentRow,
  plan: PlanRow | undefined,
  lesson: Pick<CoachLessonContext, "athletesOnly">
): boolean {
  if (!CHECK_IN_STATUSES.has(student.status)) return false;
  if (lesson.athletesOnly && !student.competitionAthlete) return false;
  const access = buildPlanAccessInput(student, plan);
  return access.hasPlan && access.hasCheckIn;
}

function rosterSortRank(status: string | null): number {
  if (status === "CONFIRMED") return 0;
  if (status === "PENDING") return 1;
  if (status == null) return 2;
  if (status === "ABSENT") return 3;
  return 4;
}

function compareRosterRows(a: CoachLessonStudentRow, b: CoachLessonStudentRow): number {
  const rank = rosterSortRank(a.status) - rosterSortRank(b.status);
  if (rank !== 0) return rank;
  const nameA = (a.name ?? a.email).toLowerCase();
  const nameB = (b.name ?? b.email).toLowerCase();
  return nameA.localeCompare(nameB, "pt");
}

export type LoadCoachLessonRosterParams = CoachLessonContext;

/**
 * Lista alunos ATIVOS da escola elegíveis para a aula (plano/modalidade),
 * unidos com Attendance da ocorrência.
 */
export async function loadCoachLessonRoster(
  supabase: SupabaseClient,
  params: LoadCoachLessonRosterParams
): Promise<{ students: CoachLessonStudentRow[] }> {
  const { lessonId, occurrenceYmd, schoolId, modality, isOpenClass, athletesOnly } = params;

  const [{ data: schoolStudents }, { data: attList }] = await Promise.all([
    supabase
      .from("Student")
      .select("id, userId, planId, primaryModality, secondaryModality, status, competitionAthlete, extraModalities")
      .eq("schoolId", schoolId)
      .in("status", [...CHECK_IN_STATUSES]),
    supabase
      .from("Attendance")
      .select("id, studentId, status, checkedInAt, rpe, rpeRecordedAt, rpeSource, coachRpe, mindLoad, isCrossModality")
      .eq("lessonId", lessonId)
      .eq("occurrenceDate", occurrenceYmd),
  ]);

  const students = (schoolStudents ?? []) as StudentRow[];
  if (students.length === 0) {
    return { students: [] };
  }

  const planIds = [...new Set(students.map((s) => s.planId).filter(Boolean))] as string[];
  const familyStudentIds = students
    .filter((s) => s.planId && isFamilyPlan(s.planId))
    .map((s) => s.id);
  const referencePlanIdByStudent = await loadFamilyReferencePlanIdByStudent(supabase, familyStudentIds);
  const allPlanIds = [
    ...new Set([...planIds, ...referencePlanIdByStudent.values()]),
  ];
  const { data: plans } =
    allPlanIds.length > 0
      ? await supabase
          .from("Plan")
          .select("id, name, modalityScope, includes_check_in, isActive, max_check_ins_per_month")
          .in("id", allPlanIds)
      : { data: [] as PlanRow[] };

  const planById = new Map((plans ?? []).map((p) => [p.id, p as PlanRow]));

  const planForStudent = (student: StudentRow): PlanRow | undefined => {
    if (!student.planId) return undefined;
    if (isFamilyPlan(student.planId)) {
      const refId = referencePlanIdByStudent.get(student.id);
      return refId ? planById.get(refId) : undefined;
    }
    return planById.get(student.planId);
  };

  const crossModalityIds = new Set(
    (attList ?? [])
      .filter((a) => (a as { isCrossModality?: boolean }).isCrossModality)
      .map((a) => a.studentId as string)
  );

  const attendanceByStudent = new Map(
    (attList ?? []).map((a) => [
      a.studentId as string,
      a as {
        id: string;
        studentId: string;
        status: string;
        checkedInAt: string | null;
        rpe: number | null;
        rpeRecordedAt: string | null;
        rpeSource?: string | null;
        coachRpe?: number | null;
        mindLoad?: number | null;
        isCrossModality?: boolean;
      },
    ])
  );

  const referenceMonth = currentReferenceMonthLisbon(new Date());
  const dropInOnlyStudents = students.filter((s) => isDropInOnlyStudent(s, planForStudent(s)));
  const dropInRemainingByStudent = new Map<string, number>();
  const dropInLimitByStudent = new Map<string, { used: number; limit: number; remaining: number }>();

  if (dropInOnlyStudents.length > 0) {
    const dropInIds = dropInOnlyStudents.map((s) => s.id);
    const [ry, rm] = referenceMonth.split("-").map(Number);
    const lastDay = new Date(ry, rm, 0).getDate();
    const monthStart = `${referenceMonth}-01`;
    const monthEnd = `${referenceMonth}-${String(lastDay).padStart(2, "0")}`;

    const [{ data: dropInAtt }, { data: dropInExtra }] = await Promise.all([
      supabase
        .from("Attendance")
        .select("studentId")
        .in("studentId", dropInIds)
        .eq("status", "CONFIRMED")
        .gte("occurrenceDate", monthStart)
        .lte("occurrenceDate", monthEnd),
      supabase
        .from("StudentExtraSessions")
        .select("studentId, quantity")
        .in("studentId", dropInIds)
        .eq("referenceMonth", referenceMonth),
    ]);

    const usedDropIn = new Map<string, number>();
    for (const row of dropInAtt ?? []) {
      const sid = (row as { studentId: string }).studentId;
      usedDropIn.set(sid, (usedDropIn.get(sid) ?? 0) + 1);
    }
    const extraDropIn = new Map<string, number>();
    for (const row of dropInExtra ?? []) {
      const r = row as { studentId: string; quantity: number };
      extraDropIn.set(r.studentId, (extraDropIn.get(r.studentId) ?? 0) + (r.quantity ?? 0));
    }

    for (const s of dropInOnlyStudents) {
      const limit = extraDropIn.get(s.id) ?? 0;
      const used = usedDropIn.get(s.id) ?? 0;
      const remaining = Math.max(0, limit - used);
      dropInRemainingByStudent.set(s.id, remaining);
      if (limit > 0) {
        dropInLimitByStudent.set(s.id, { used, limit, remaining });
      }
    }
  }

  const lessonCtx = { modality, isOpenClass, athletesOnly };
  const eligibleIds = students
    .filter((s) => {
      if (isStudentEligibleForCoachLesson(s, planForStudent(s), lessonCtx)) return true;
      if (crossModalityIds.has(s.id)) return true;
      if (attendanceByStudent.has(s.id) && isStudentEligibleForDropInLesson(s, lessonCtx)) return true;
      return (
        (dropInRemainingByStudent.get(s.id) ?? 0) > 0 && isStudentEligibleForDropInLesson(s, lessonCtx)
      );
    })
    .map((s) => s.id);

  if (eligibleIds.length === 0) {
    return { students: [] };
  }

  const eligibleStudents = students.filter((s) => eligibleIds.includes(s.id));
  const userIds = [...new Set(eligibleStudents.map((s) => s.userId))];

  // Seguro / matrícula em atraso: aviso para o coach lembrar o aluno (não bloqueia o check-in).
  const lateFeesByStudent = new Map<string, Set<string>>();
  {
    const { data: lateFees } = await supabase
      .from("Payment")
      .select("studentId, paymentType")
      .eq("status", "LATE")
      .in("paymentType", ["INSURANCE", "ENROLLMENT"])
      .in("studentId", eligibleIds);
    for (const p of (lateFees ?? []) as { studentId: string; paymentType: string }[]) {
      const set = lateFeesByStudent.get(p.studentId) ?? new Set<string>();
      set.add(p.paymentType);
      lateFeesByStudent.set(p.studentId, set);
    }
  }
  const feesDueLabel = (id: string): string | null => {
    const set = lateFeesByStudent.get(id);
    if (!set) return null;
    if (set.has("INSURANCE") && set.has("ENROLLMENT")) return "Seguro e matrícula por pagar";
    return set.has("INSURANCE") ? "Seguro por pagar" : "Matrícula por pagar";
  };

  const monthlyCapStudentIds = eligibleStudents
    .filter((s) => (planForStudent(s)?.max_check_ins_per_month ?? null) !== null)
    .map((s) => s.id);

  const monthlyLimitByStudent = new Map<string, { used: number; limit: number; remaining: number }>(
    dropInLimitByStudent
  );
  if (monthlyCapStudentIds.length > 0) {
    const [ry, rm] = referenceMonth.split("-").map(Number);
    const lastDay = new Date(ry, rm, 0).getDate();
    const monthStart = `${referenceMonth}-01`;
    const monthEnd = `${referenceMonth}-${String(lastDay).padStart(2, "0")}`;

    const [{ data: monthAtt }, { data: extraRows }] = await Promise.all([
      supabase
        .from("Attendance")
        .select("studentId")
        .in("studentId", monthlyCapStudentIds)
        .eq("status", "CONFIRMED")
        .gte("occurrenceDate", monthStart)
        .lte("occurrenceDate", monthEnd),
      supabase
        .from("StudentExtraSessions")
        .select("studentId, quantity")
        .in("studentId", monthlyCapStudentIds)
        .eq("referenceMonth", referenceMonth),
    ]);

    const usedByStudent = new Map<string, number>();
    for (const row of monthAtt ?? []) {
      const sid = (row as { studentId: string }).studentId;
      usedByStudent.set(sid, (usedByStudent.get(sid) ?? 0) + 1);
    }
    const extraByStudent = new Map<string, number>();
    for (const row of extraRows ?? []) {
      const r = row as { studentId: string; quantity: number };
      extraByStudent.set(r.studentId, (extraByStudent.get(r.studentId) ?? 0) + (r.quantity ?? 0));
    }

    for (const s of eligibleStudents) {
      if (!monthlyCapStudentIds.includes(s.id)) continue;
      const base = planForStudent(s)?.max_check_ins_per_month ?? 0;
      const limit = base + (extraByStudent.get(s.id) ?? 0);
      const used = usedByStudent.get(s.id) ?? 0;
      monthlyLimitByStudent.set(s.id, { used, limit, remaining: Math.max(0, limit - used) });
    }
  }

  const [{ data: users }, { data: profiles }, { data: athletes }, { data: wellnessList }] = await Promise.all([
    supabase.from("User").select("id, name, email, avatarUrl").in("id", userIds),
    supabase
      .from("StudentProfile")
      .select("studentId, weightKg, heightCm, medicalNotes, emergencyContact, phone")
      .in("studentId", eligibleIds),
    supabase.from("Athlete").select("id, studentId").in("studentId", eligibleIds),
    supabase
      .from("PreLessonWellness")
      .select("studentId, wellnessZone, sleepHours, sleepQuality, hydrationOk, stress, fatigue")
      // Desta aula, ou o registo diário do aluno (respondido na Home, ainda sem aula ligada).
      .or(`lessonId.eq.${lessonId},lessonId.is.null`)
      .eq("occurrenceDate", occurrenceYmd)
      .in("studentId", eligibleIds),
  ]);

  const athleteByStudentId = new Map((athletes ?? []).map((a) => [a.studentId, a.id]));
  const athleteIds = [...athleteByStudentId.values()];

  const [{ data: evals }, { data: lastEvals }] = await Promise.all([
    athleteIds.length > 0
      ? supabase.from("AthleteEvaluation").select("athleteId").eq("lessonId", lessonId).in("athleteId", athleteIds)
      : Promise.resolve({ data: [] as { athleteId: string }[] }),
    athleteIds.length > 0 && modality
      ? supabase
          .from("AthleteEvaluation")
          .select("athleteId, scores")
          .eq("modality", modality)
          .in("athleteId", athleteIds)
          .not("scores", "is", null)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as { athleteId: string; scores: Record<string, number> | null }[] }),
  ]);

  const evaluatedAthleteIds = new Set((evals ?? []).map((e) => e.athleteId));
  const lastScoresByAthleteId = new Map<string, Record<string, number>>();
  for (const e of lastEvals ?? []) {
    if (!lastScoresByAthleteId.has(e.athleteId) && e.scores && typeof e.scores === "object" && Object.keys(e.scores).length > 0) {
      lastScoresByAthleteId.set(e.athleteId, e.scores as Record<string, number>);
    }
  }

  const userById = new Map((users ?? []).map((u) => [u.id, u]));
  const profileByStudentId = new Map((profiles ?? []).map((p) => [p.studentId, p]));
  const wellnessByStudent = new Map<
    string,
    {
      zone: CoachLessonWellnessZone;
      sleepHours: number;
      sleepQuality: number | null;
      hydrationOk: boolean | null;
      stress: number;
      fatigue: number;
    }
  >();
  for (const row of wellnessList ?? []) {
    const w = row as {
      studentId: string;
      wellnessZone: CoachLessonWellnessZone;
      sleepHours: number;
      sleepQuality: number | null;
      hydrationOk: boolean | null;
      stress: number;
      fatigue: number;
    };
    wellnessByStudent.set(w.studentId, {
      zone: w.wellnessZone,
      sleepHours: w.sleepHours,
      sleepQuality: w.sleepQuality,
      hydrationOk: w.hydrationOk,
      stress: w.stress,
      fatigue: w.fatigue,
    });
  }

  const rows: CoachLessonStudentRow[] = eligibleStudents.map((s) => {
    const u = userById.get(s.userId);
    const prof = profileByStudentId.get(s.id);
    const att = attendanceByStudent.get(s.id);
    const plan = planForStudent(s);
    const aid = athleteByStudentId.get(s.id);
    const evaluatedInThisLesson = aid ? evaluatedAthleteIds.has(aid) : false;
    const lastScores = aid ? lastScoresByAthleteId.get(aid) : undefined;
    const lastEvalScoresByModality =
      lastScores && modality ? { [modality]: lastScores } : undefined;
    const wdata = wellnessByStudent.get(s.id);
    const preLessonWellness = wdata
      ? {
          zone: wdata.zone,
          tooltip: wellnessSummaryText(wdata),
        }
      : null;

    return {
      studentId: s.id,
      name: u?.name ?? null,
      email: u?.email ?? "",
      planLabel: plan?.name ?? (isDropInOnlyStudent(s, plan) ? "Aula avulsa" : null),
      attendanceId: att?.id ?? null,
      status: att?.status ?? null,
      checkedInAt: att?.checkedInAt ?? null,
      avatarUrl: (u as { avatarUrl?: string | null } | undefined)?.avatarUrl ?? null,
      phone: prof?.phone ?? null,
      weightKg: prof?.weightKg != null ? Number(prof.weightKg) : null,
      heightCm: prof?.heightCm != null ? Number(prof.heightCm) : null,
      medicalNotes: prof?.medicalNotes ?? null,
      emergencyContact: prof?.emergencyContact ?? null,
      evaluatedInThisLesson,
      lastEvalScoresByModality,
      preLessonWellness,
      rpe: att?.rpe != null ? Number(att.rpe) : null,
      rpeRecordedAt: att?.rpeRecordedAt ?? null,
      rpeSource: att?.rpe == null ? null : att?.rpeSource === "COACH" ? "COACH" : "STUDENT",
      coachRpe: att?.coachRpe != null ? Number(att.coachRpe) : null,
      mindLoad: att?.mindLoad != null ? Number(att.mindLoad) : null,
      monthlyLimit: monthlyLimitByStudent.get(s.id) ?? null,
      isCrossModality: Boolean(att?.isCrossModality),
      feesDue: feesDueLabel(s.id),
      tuitionLate: s.status === "INADIMPLENTE",
    };
  });

  rows.sort(compareRosterRows);
  return { students: rows };
}

/** Valida elegibilidade de um aluno para check-in manual (server action). */
export async function assertStudentEligibleForCoachLesson(
  supabase: SupabaseClient,
  studentId: string,
  params: Omit<CoachLessonContext, "lessonId" | "occurrenceYmd"> & { lessonId: string }
): Promise<{ error?: string; student?: StudentRow; plan?: PlanRow }> {
  const { data: student } = await supabase
    .from("Student")
    .select("id, userId, planId, primaryModality, secondaryModality, status, schoolId, competitionAthlete, extraModalities")
    .eq("id", studentId)
    .maybeSingle();

  if (!student) return { error: "Aluno não encontrado." };
  if ((student as { schoolId?: string }).schoolId !== params.schoolId) {
    return { error: "Este aluno não pertence à escola desta aula." };
  }

  const row = student as StudentRow;
  if (!CHECK_IN_STATUSES.has(row.status)) return { error: "Só alunos ativos (ou com a mensalidade em atraso) podem ser marcados presentes." };

  let plan: PlanRow | undefined;
  if (row.planId) {
    const effectivePlanId = isFamilyPlan(row.planId)
      ? (await loadFamilyReferencePlanIdByStudent(supabase, [studentId])).get(studentId)
      : row.planId;
    if (effectivePlanId) {
      const { data: planRow } = await supabase
        .from("Plan")
        .select("id, name, modalityScope, includes_check_in, isActive")
        .eq("id", effectivePlanId)
        .maybeSingle();
      plan = planRow as PlanRow | undefined;
    }
  }

  if (!isStudentEligibleForCoachLesson(row, plan, params)) {
    return {
      error: params.athletesOnly && !row.competitionAthlete
        ? "Esta aula é só para atletas de competição."
        : "Este aluno não está elegível para esta aula (plano ou modalidade).",
    };
  }

  return { student: row, plan };
}

/** Valida elegibilidade de um aluno para "check-in avulso" (ignora modalidade/âmbito do plano). */
export async function assertStudentEligibleForCrossModalityCheckIn(
  supabase: SupabaseClient,
  studentId: string,
  params: { schoolId: string; athletesOnly?: boolean }
): Promise<{ error?: string; student?: StudentRow; plan?: PlanRow }> {
  const { data: student } = await supabase
    .from("Student")
    .select("id, userId, planId, primaryModality, secondaryModality, status, schoolId, competitionAthlete, extraModalities")
    .eq("id", studentId)
    .maybeSingle();

  if (!student) return { error: "Aluno não encontrado." };
  if ((student as { schoolId?: string }).schoolId !== params.schoolId) {
    return { error: "Este aluno não pertence à escola desta aula." };
  }

  const row = student as StudentRow;
  if (!CHECK_IN_STATUSES.has(row.status)) return { error: "Só alunos ativos (ou com a mensalidade em atraso) podem ser marcados presentes." };

  let plan: PlanRow | undefined;
  if (row.planId) {
    const effectivePlanId = isFamilyPlan(row.planId)
      ? (await loadFamilyReferencePlanIdByStudent(supabase, [studentId])).get(studentId)
      : row.planId;
    if (effectivePlanId) {
      const { data: planRow } = await supabase
        .from("Plan")
        .select("id, name, modalityScope, includes_check_in, isActive")
        .eq("id", effectivePlanId)
        .maybeSingle();
      plan = planRow as PlanRow | undefined;
    }
  }

  if (!isStudentEligibleForCrossModalityCheckIn(row, plan, params)) {
    return {
      error: params.athletesOnly && !row.competitionAthlete
        ? "Esta aula é só para atletas de competição."
        : "Este aluno não tem um plano ativo com check-in incluído.",
    };
  }

  return { student: row, plan };
}

export type CrossModalityCandidate = {
  studentId: string;
  name: string | null;
  email: string;
  primaryModality: string | null;
};

/**
 * Alunos ativos da escola que NÃO aparecem no roster normal desta aula (candidatos a
 * "check-in avulso"). `excludeStudentIds` deve vir do roster já carregado.
 */
export async function loadCrossModalityCandidates(
  supabase: SupabaseClient,
  schoolId: string,
  excludeStudentIds: string[]
): Promise<CrossModalityCandidate[]> {
  const { data: schoolStudents } = await supabase
    .from("Student")
    .select("id, userId, primaryModality")
    .eq("schoolId", schoolId)
    .in("status", [...CHECK_IN_STATUSES]);

  const excludeSet = new Set(excludeStudentIds);
  const candidates = (schoolStudents ?? []).filter((s) => !excludeSet.has(s.id));
  if (candidates.length === 0) return [];

  const userIds = [...new Set(candidates.map((s) => s.userId))];
  const { data: users } = await supabase.from("User").select("id, name, email").in("id", userIds);
  const userById = new Map((users ?? []).map((u) => [u.id, u]));

  return candidates
    .map((s) => {
      const u = userById.get(s.userId);
      return {
        studentId: s.id,
        name: u?.name ?? null,
        email: u?.email ?? "",
        primaryModality: (s as { primaryModality?: string | null }).primaryModality ?? null,
      };
    })
    .sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email, "pt"));
}
