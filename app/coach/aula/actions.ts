"use server";

import { schoolAccessErrorForRows, schoolAccessErrorForStudent } from "@/lib/school-scope";
import { createClient } from "@/lib/supabase/server";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { adminPermissionError, adminPermissionErrorOrSchoolAssistant } from "@/lib/permissions/assert";
import { getCurrentCoachId } from "@/lib/auth/get-current-coach";
import { revalidatePath } from "next/cache";
import { sendCheckInConfirmation } from "@/lib/notifications/email";
import { createPresenceConfirmedNotification, notifyStudentOfNewCoachEvaluation } from "@/lib/notifications/in-app";
import { grantBadgesIfEligible } from "@/lib/gamification";
import { getActiveSchoolAssistantForUserId } from "@/lib/school-assistant-coach";
import {
  assertStudentEligibleForCrossModalityCheckIn,
} from "@/lib/coach-lesson-eligible-students";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { LESSON_FOCUS_MAX, isLessonFocus, parseRpe } from "@/lib/rpe-labels";
import { assertEvaluationNotRateLimited } from "@/lib/evaluation-rate-limit";
import {
  assertStudentEligibleForCoachLessonCheckIn,
  assertStudentMonthlyCheckInAllowed,
} from "@/lib/drop-in-check-in-access";
import type { SupabaseClient } from "@supabase/supabase-js";
import { coachLateCheckInDateError } from "@/lib/coach-late-check-in";

async function assertMonthlyCheckInLimitNotExceeded(
  supabase: SupabaseClient,
  studentId: string,
  occurrenceYmd: string,
  lessonId: string
): Promise<{ error?: string }> {
  return assertStudentMonthlyCheckInAllowed(supabase, studentId, occurrenceYmd, lessonId);
}

async function onAttendanceConfirmed(supabase: SupabaseClient, attendanceId: string): Promise<void> {
  const { data: att } = await supabase
    .from("Attendance")
    .select("lessonId, studentId, occurrenceDate")
    .eq("id", attendanceId)
    .single();
  if (!att) return;

  await grantBadgesIfEligible(supabase, att.studentId);

  const { data: lesson } = await supabase
    .from("Lesson")
    .select("modality, date, startTime, endTime")
    .eq("id", att.lessonId)
    .single();
  const { data: student } = await supabase.from("Student").select("userId").eq("id", att.studentId).single();

  if (!lesson || !student) return;

  const occurrenceDate =
    (att as { occurrenceDate?: string | null }).occurrenceDate?.slice(0, 10) ??
    (lesson.date ? String(lesson.date).slice(0, 10) : new Date().toISOString().slice(0, 10));

  await createPresenceConfirmedNotification(supabase, att.studentId, {
    modality: lesson.modality,
    date: occurrenceDate,
    startTime: lesson.startTime,
    endTime: lesson.endTime,
  });

  const { data: user } = await supabase.from("User").select("email, name").eq("id", student.userId).single();
  if (user?.email) {
    await sendCheckInConfirmation(user.email, user.name ?? null, {
      modality: lesson.modality,
      date: occurrenceDate,
      startTime: lesson.startTime,
      endTime: lesson.endTime,
    });
  }
}

async function assertCoachCanManageLesson(
  supabase: SupabaseClient,
  dbUser: { id: string; role: string },
  lessonId: string
): Promise<{ error?: string; schoolAssistant?: Awaited<ReturnType<typeof getActiveSchoolAssistantForUserId>> }> {
  const schoolAssistant =
    dbUser.role === "ALUNO" ? await getActiveSchoolAssistantForUserId(supabase, dbUser.id) : null;
  if (dbUser.role !== "COACH" && dbUser.role !== "ADMIN" && !schoolAssistant) {
    return { error: "Sem permissão." };
  }
  const permErr = await adminPermissionErrorOrSchoolAssistant("admin:turmas:write");
  if (permErr) return { error: permErr };

  if (schoolAssistant) {
    const { data: lesson } = await supabase.from("Lesson").select("schoolId").eq("id", lessonId).single();
    if (!lesson?.schoolId || lesson.schoolId !== schoolAssistant.schoolId) {
      return { error: "Esta aula não pertence à tua escola." };
    }
  }

  return { schoolAssistant: schoolAssistant ?? undefined };
}

export async function setAttendanceStatusFromForm(
  _prev: { error?: string } | null,
  formData: FormData
): Promise<{ error?: string } | null> {
  const attendanceId = formData.get("attendanceId") as string | null;
  const status = formData.get("status") as string | null;
  if (!attendanceId || (status !== "CONFIRMED" && status !== "ABSENT"))
    return { error: "Dados inválidos." };
  return setAttendanceStatus(attendanceId, status);
}

export async function setAttendanceStatus(
  attendanceId: string,
  status: "CONFIRMED" | "ABSENT"
): Promise<{ error?: string }> {
  { const schoolErr = await attendanceSchoolError(attendanceId); if (schoolErr) return { error: schoolErr }; }
  const dbUser = await getCurrentDbUser();
  if (!dbUser) return { error: "Sessão inválida." };

  const supabase = await createClient();
  const schoolAssistant =
    dbUser.role === "ALUNO" ? await getActiveSchoolAssistantForUserId(supabase, dbUser.id) : null;
  if (dbUser.role !== "COACH" && dbUser.role !== "ADMIN" && !schoolAssistant) return { error: "Sem permissão." };
  const permErr = await adminPermissionErrorOrSchoolAssistant("admin:turmas:write");
  if (permErr) return { error: permErr };

  if (schoolAssistant) {
    const { data: att } = await supabase.from("Attendance").select("lessonId").eq("id", attendanceId).single();
    if (!att?.lessonId) return { error: "Presença não encontrada." };
    const { data: lesson } = await supabase.from("Lesson").select("schoolId").eq("id", att.lessonId).single();
    if (!lesson?.schoolId || lesson.schoolId !== schoolAssistant.schoolId) {
      return { error: "Esta aula não pertence à tua escola." };
    }
  }

  const updatePayload: { status: "CONFIRMED" | "ABSENT"; checkedInAt?: string | null } = { status };
  if (status === "CONFIRMED") {
    const { data: existing } = await supabase
      .from("Attendance")
      .select("checkedInAt, status, studentId, lessonId, occurrenceDate")
      .eq("id", attendanceId)
      .maybeSingle();
    const existingRow = existing as
      | { checkedInAt?: string | null; status?: string; studentId: string; lessonId: string; occurrenceDate: string }
      | null;
    if (!existingRow) return { error: "Presença não encontrada." };
    if (existingRow.status !== "CONFIRMED") {
      const adminSupabase = getAdminClientOrNull().client ?? supabase;
      const limitCheck = await assertMonthlyCheckInLimitNotExceeded(
        adminSupabase,
        existingRow.studentId,
        existingRow.occurrenceDate.slice(0, 10),
        existingRow.lessonId
      );
      if (limitCheck.error) return limitCheck;
    }
    if (!existingRow.checkedInAt) {
      updatePayload.checkedInAt = new Date().toISOString();
    }
  }

  const { error } = await supabase.from("Attendance").update(updatePayload).eq("id", attendanceId);

  if (error) {
    console.error("setAttendanceStatus error:", error);
    return { error: error.message };
  }

  if (status === "CONFIRMED") {
    await onAttendanceConfirmed(supabase, attendanceId);
  }

  revalidatePath("/coach/aula");
  revalidatePath("/dashboard");
  return {};
}

export async function coachCheckInStudent(
  lessonId: string,
  occurrenceDate: string,
  studentId: string,
  options?: { crossModality?: boolean }
): Promise<{ error?: string }> {
  { const schoolErr = await schoolAccessErrorForRows("Lesson", lessonId ? [lessonId] : []); if (schoolErr) return { error: schoolErr }; }
  { const schoolErr = await schoolAccessErrorForStudent(studentId); if (schoolErr) return { error: schoolErr }; }
  const dbUser = await getCurrentDbUser();
  if (!dbUser) return { error: "Sessão inválida." };

  const occ = occurrenceDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occ)) return { error: "Data da aula inválida." };
  const lateErr = coachLateCheckInDateError(occ);
  if (lateErr) return { error: lateErr };

  const supabase = await createClient();
  const access = await assertCoachCanManageLesson(supabase, dbUser, lessonId);
  if (access.error) return { error: access.error };

  const { data: lesson } = await supabase
    .from("Lesson")
    .select("id, schoolId, modality, isOpenClass, athletesOnly")
    .eq("id", lessonId)
    .single();
  if (!lesson?.schoolId) return { error: "Aula não encontrada." };

  // Student tem RLS restrita a "própria linha" (student_select_own); o coach precisa do
  // cliente admin para verificar a elegibilidade de outro aluno (mesmo padrão da listagem
  // em app/coach/aula/page.tsx, que já usa getAdminClientOrNull para o roster).
  const adminSupabase = getAdminClientOrNull().client ?? supabase;
  const crossModality = Boolean(options?.crossModality);
  const eligibility = crossModality
    ? await assertStudentEligibleForCrossModalityCheckIn(adminSupabase, studentId, {
        schoolId: lesson.schoolId,
        athletesOnly: Boolean((lesson as { athletesOnly?: boolean }).athletesOnly),
      })
    : await assertStudentEligibleForCoachLessonCheckIn(adminSupabase, studentId, {
        lessonId,
        occurrenceYmd: occ,
        schoolId: lesson.schoolId,
        modality: lesson.modality ?? "",
        isOpenClass: Boolean((lesson as { isOpenClass?: boolean }).isOpenClass),
        athletesOnly: Boolean((lesson as { athletesOnly?: boolean }).athletesOnly),
      });
  if (eligibility.error) return { error: eligibility.error };

  const now = new Date().toISOString();
  const { data: existing } = await supabase
    .from("Attendance")
    .select("id, status")
    .eq("lessonId", lessonId)
    .eq("studentId", studentId)
    .eq("occurrenceDate", occ)
    .maybeSingle();

  if ((existing as { status?: string } | null)?.status !== "CONFIRMED") {
    const limitCheck = await assertMonthlyCheckInLimitNotExceeded(adminSupabase, studentId, occ, lessonId);
    if (limitCheck.error) return limitCheck;
  }

  let attendanceId: string;

  if (existing) {
    attendanceId = (existing as { id: string }).id;
    const { error } = await supabase
      .from("Attendance")
      .update({
        status: "CONFIRMED",
        checkedInAt: now,
        ...(crossModality ? { isCrossModality: true } : {}),
      })
      .eq("id", attendanceId);
    if (error) {
      console.error("coachCheckInStudent update error:", error);
      return { error: error.message };
    }
  } else {
    attendanceId = crypto.randomUUID();
    const { error } = await supabase.from("Attendance").insert({
      id: attendanceId,
      lessonId,
      studentId,
      status: "CONFIRMED",
      checkedInAt: now,
      isExperimental: false,
      isCrossModality: crossModality,
      occurrenceDate: occ,
    });
    if (error) {
      console.error("coachCheckInStudent insert error:", error);
      return { error: error.message };
    }
  }

  await onAttendanceConfirmed(supabase, attendanceId);

  revalidatePath("/coach/aula");
  revalidatePath("/coach/presenca");
  revalidatePath("/dashboard");
  return {};
}

export async function coachCheckInStudentFromForm(
  _prev: { error?: string } | null,
  formData: FormData
): Promise<{ error?: string } | null> {
  const lessonId = (formData.get("lessonId") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForRows("Lesson", lessonId ? [lessonId] : []); if (schoolErr) return { error: schoolErr }; }
  const studentId = (formData.get("studentId") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForStudent(studentId); if (schoolErr) return { error: schoolErr }; }
  const occurrenceDate = (formData.get("occurrenceDate") as string)?.trim().slice(0, 10) ?? "";
  const crossModality = formData.get("crossModality") === "true";
  if (!lessonId || !studentId) return { error: "Dados inválidos." };
  return coachCheckInStudent(lessonId, occurrenceDate, studentId, { crossModality });
}

export type SaveEvaluationFromLessonResult = { error?: string; success?: boolean };

/** Guarda avaliação feita pelo coach na aula (qualquer aluno presente). Cria Athlete se não existir. */
export async function saveEvaluationFromLesson(
  _prev: SaveEvaluationFromLessonResult | null,
  formData: FormData
): Promise<SaveEvaluationFromLessonResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser) return { error: "Sessão inválida." };

  const supabaseCheck = await createClient();
  const assistantUser = await getActiveSchoolAssistantForUserId(supabaseCheck, dbUser.id);
  if (assistantUser) return { error: "Treinadores assistentes não podem registar avaliações." };

  if (dbUser.role !== "COACH" && dbUser.role !== "ADMIN") return { error: "Sem permissão." };
  const permErr = await adminPermissionError("admin:turmas:write");
  if (permErr) return { error: permErr };

  const currentCoachId = await getCurrentCoachId();
  if (dbUser.role === "COACH" && !currentCoachId) return { error: "Perfil de coach não encontrado." };

  const lessonId = (formData.get("lessonId") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForRows("Lesson", lessonId ? [lessonId] : []); if (schoolErr) return { error: schoolErr }; }
  const studentId = (formData.get("studentId") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForStudent(studentId); if (schoolErr) return { error: schoolErr }; }
  const modality = (formData.get("modality") as string)?.trim();
  const scoresJson = (formData.get("scoresJson") as string)?.trim() || null;
  const note = (formData.get("note") as string)?.trim() || null;

  if (!lessonId || !studentId || !modality) return { error: "Dados da aula ou aluno em falta." };

  let scores: Record<string, number> | null = null;
  let gas: number | null = null;
  let technique: number | null = null;
  let strength: number | null = null;
  let theory: number | null = null;

  if (scoresJson) {
    try {
      const parsed = JSON.parse(scoresJson) as Record<string, unknown>;
      if (parsed && typeof parsed === "object") {
        scores = {};
        for (const [k, v] of Object.entries(parsed)) {
          const n = typeof v === "number" ? v : parseInt(String(v), 10);
          if (!Number.isNaN(n) && n >= 1 && n <= 10) scores[k] = n;
        }
        if (Object.keys(scores).length === 0) return { error: "Indica pelo menos um critério (1–10)." };
      }
    } catch {
      return { error: "Scores inválidos." };
    }
  } else {
    gas = parseInt(String(formData.get("gas")), 10);
    technique = parseInt(String(formData.get("technique")), 10);
    strength = parseInt(String(formData.get("strength")), 10);
    theory = parseInt(String(formData.get("theory")), 10);
    const valid = (n: number) => !Number.isNaN(n) && n >= 1 && n <= 5;
    if (!valid(gas) || !valid(technique) || !valid(strength) || !valid(theory)) {
      return { error: "Cada dimensão deve ser entre 1 e 5." };
    }
  }

  const supabase = await createClient();

  const { data: lesson } = await supabase
    .from("Lesson")
    .select("id, coachId, modality")
    .eq("id", lessonId)
    .single();
  if (!lesson) return { error: "Aula não encontrada." };
  if (lesson.coachId !== currentCoachId && dbUser.role !== "ADMIN") return { error: "Não és o coach desta aula." };
  if (lesson.modality !== modality) return { error: "Modalidade não corresponde à aula." };

  const effectiveCoachId = currentCoachId ?? (dbUser.role === "ADMIN" ? lesson.coachId : null);
  if (!effectiveCoachId) return { error: "A aula não tem coach atribuído. Atribui um coach à aula para registar avaliações." };

  let { data: athlete } = await supabase.from("Athlete").select("id").eq("studentId", studentId).maybeSingle();
  if (!athlete) {
    const newId = crypto.randomUUID();
    const { error: insertErr } = await supabase.from("Athlete").insert({
      id: newId,
      studentId,
      level: "INICIANTE",
      mainCoachId: effectiveCoachId,
    });
    if (insertErr) {
      console.error("saveEvaluationFromLesson Athlete insert:", insertErr);
      return { error: insertErr.message };
    }
    athlete = { id: newId };
  }

  const rateLimit = await assertEvaluationNotRateLimited(supabase, athlete.id, modality);
  if (rateLimit.error) return { error: rateLimit.error };

  const { error } = await supabase.from("AthleteEvaluation").insert({
    athleteId: athlete.id,
    coachId: effectiveCoachId,
    modality,
    lessonId,
    gas: gas ?? null,
    technique: technique ?? null,
    strength: strength ?? null,
    theory: theory ?? null,
    scores: scores ?? null,
    note,
  });

  if (error) {
    console.error("saveEvaluationFromLesson insert:", error);
    return { error: error.message };
  }

  const { processMissionAwards } = await import("@/lib/xp-missions");
  await processMissionAwards(supabase, athlete.id);

  await notifyStudentOfNewCoachEvaluation(supabase, { studentId, coachId: effectiveCoachId });

  revalidatePath("/coach/aula");
  revalidatePath("/coach/atletas");
  revalidatePath("/dashboard/performance");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/notificacoes");
  return { success: true };
}

/**
 * Esforço (RPE) registado pelo coach na aula — para um aluno ou para vários de uma vez
 * («Esforço da aula»). Nunca substitui a nota dada pelo próprio aluno (só preenche vazias
 * ou acerta as do coach); a nota do coach não dá XP.
 */
export async function setCoachRpeFromForm(
  _prev: { error?: string; updated?: number } | null,
  formData: FormData
): Promise<{ error?: string; updated?: number }> {
  const lessonId = String(formData.get("lessonId") ?? "").trim();
  { const schoolErr = await schoolAccessErrorForRows("Lesson", lessonId ? [lessonId] : []); if (schoolErr) return { error: schoolErr }; }
  const occurrenceDate = String(formData.get("occurrenceDate") ?? "").trim().slice(0, 10);
  const rpe = parseRpe(formData.get("rpe"));
  const attendanceIds = formData
    .getAll("attendanceId")
    .map((v) => String(v).trim())
    .filter(Boolean);
  if (!lessonId || !/^\d{4}-\d{2}-\d{2}$/.test(occurrenceDate) || attendanceIds.length === 0) return { error: "Dados inválidos." };
  const clear = formData.get("clear") === "1";
  // «quiet»: nota de um aluno na linha — o ecrã já mostra o valor; o cliente atualiza a página em segundo plano.
  const quiet = formData.get("quiet") === "1";
  if (rpe == null && !clear) return { error: "Escolhe uma nota de 1 a 10." };

  const dbUser = await getCurrentDbUser();
  if (!dbUser) return { error: "Sessão inválida." };
  const supabase = await createClient();
  const access = await assertCoachCanManageLesson(supabase, dbUser, lessonId);
  if (access.error) return { error: access.error };

  const ids = attendanceIds.slice(0, 200);

  // «Desfazer» de uma nota do coach que antes não existia: apaga-a (a do aluno nunca é tocada).
  if (clear) {
    const { error: e1 } = await supabase
      .from("Attendance")
      .update({ coachRpe: null })
      .in("id", ids)
      .eq("lessonId", lessonId)
      .eq("occurrenceDate", occurrenceDate);
    const { error: e2 } = await supabase
      .from("Attendance")
      .update({ rpe: null, rpeRecordedAt: null, rpeSource: null })
      .in("id", ids)
      .eq("lessonId", lessonId)
      .eq("occurrenceDate", occurrenceDate)
      .eq("rpeSource", "COACH");
    if (e1 || e2) return { error: (e1 ?? e2)!.message };
    if (!quiet) revalidatePath("/coach/aula");
    return { updated: ids.length };
  }

  // 1) A nota do professor fica sempre guardada à parte (permite compará-la com a do aluno).
  const { data: coachRows, error: coachErr } = await supabase
    .from("Attendance")
    .update({ coachRpe: rpe })
    .in("id", ids)
    .eq("lessonId", lessonId)
    .eq("occurrenceDate", occurrenceDate)
    .eq("status", "CONFIRMED")
    .select("id");
  if (coachErr) {
    console.error("setCoachRpeFromForm coachRpe error:", coachErr);
    return { error: coachErr.message };
  }

  // 2) A nota que conta (carga de treino, XP) só é preenchida/ajustada se o aluno ainda não deu a sua.
  const { error } = await supabase
    .from("Attendance")
    .update({ rpe, rpeRecordedAt: new Date().toISOString(), rpeSource: "COACH" })
    .in("id", ids)
    .eq("lessonId", lessonId)
    .eq("occurrenceDate", occurrenceDate)
    .eq("status", "CONFIRMED")
    .or("rpe.is.null,rpeSource.eq.COACH");
  if (error) {
    console.error("setCoachRpeFromForm error:", error);
    return { error: error.message };
  }

  if (!quiet) {
    revalidatePath("/coach/aula");
    revalidatePath("/coach/carga");
  }
  return { updated: (coachRows ?? []).length };
}

/** Multi-escola: a presença pertence à escola da aula. */
async function attendanceSchoolError(attendanceId: string): Promise<string | null> {
  const admin = getAdminClientOrNull().client;
  if (!admin || !attendanceId) return null;
  const { data } = await admin.from("Attendance").select("lessonId").eq("id", attendanceId).maybeSingle();
  return data?.lessonId ? schoolAccessErrorForRows("Lesson", [data.lessonId as string]) : null;
}

/** Foco da aula num dia (até 2: Técnica, Tática, Sparring, Físico). Lista vazia apaga. */
export async function setLessonFocusAction(input: {
  lessonId: string;
  occurrenceDate: string;
  focus: string[];
}): Promise<{ error?: string }> {
  const lessonId = String(input.lessonId ?? "").trim();
  const occurrenceDate = String(input.occurrenceDate ?? "").trim().slice(0, 10);
  const focus = [...new Set((input.focus ?? []).filter(isLessonFocus))].slice(0, LESSON_FOCUS_MAX);
  if (!lessonId || !/^\d{4}-\d{2}-\d{2}$/.test(occurrenceDate)) return { error: "Dados inválidos." };
  { const schoolErr = await schoolAccessErrorForRows("Lesson", [lessonId]); if (schoolErr) return { error: schoolErr }; }

  const dbUser = await getCurrentDbUser();
  if (!dbUser) return { error: "Sessão inválida." };
  const supabase = await createClient();
  const access = await assertCoachCanManageLesson(supabase, dbUser, lessonId);
  if (access.error) return { error: access.error };

  const admin = getAdminClientOrNull().client;
  if (!admin) return { error: "Configuração do servidor em falta." };
  const { error } = focus.length
    ? await admin
        .from("LessonOccurrenceFocus")
        .upsert({ lessonId, occurrenceDate, focus, setByUserId: dbUser.id, updatedAt: new Date().toISOString() }, { onConflict: "lessonId,occurrenceDate" })
    : await admin.from("LessonOccurrenceFocus").delete().eq("lessonId", lessonId).eq("occurrenceDate", occurrenceDate);
  if (error) {
    console.error("setLessonFocusAction error:", error);
    return { error: error.message };
  }
  return {};
}

/**
 * Registo físico da turma: um exercício e o valor de cada aluno presente. A nota (1–10) é calculada
 * aqui pela idade e sexo; gravar de novo no mesmo dia substitui. Valor vazio apaga o registo do dia.
 */
export async function savePhysicalLogs(input: {
  lessonId: string;
  occurrenceDate: string;
  exercise: string;
  entries: { studentId: string; value: number | null }[];
}): Promise<{ error?: string; saved?: number }> {
  const { physicalExercise, physicalScore, customScore } = await import("@/lib/physical-training/exercises");
  const { loadPhysicalStudentInfo, loadSchoolExercises } = await import("@/lib/physical-training/logs.server");
  const lessonId = String(input?.lessonId ?? "").trim();
  const day = String(input?.occurrenceDate ?? "").slice(0, 10);
  const exerciseId = String(input?.exercise ?? "").trim();
  if (!lessonId || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !exerciseId) return { error: "Dados inválidos." };
  { const schoolErr = await schoolAccessErrorForRows("Lesson", [lessonId]); if (schoolErr) return { error: schoolErr }; }
  const dbUser = await getCurrentDbUser();
  if (!dbUser) return { error: "Sessão inválida." };
  const supabase = await createClient();
  const access = await assertCoachCanManageLesson(supabase, dbUser, lessonId);
  if (access.error) return { error: access.error };
  const admin = getAdminClientOrNull().client;
  if (!admin) return { error: "Configuração do servidor em falta." };

  const entries = (input.entries ?? []).slice(0, 200).filter((e) => typeof e?.studentId === "string" && e.studentId);
  for (const e of entries) {
    const err = await schoolAccessErrorForStudent(e.studentId);
    if (err) return { error: err };
  }
  const { data: lesson } = await admin.from("Lesson").select("schoolId").eq("id", lessonId).maybeSingle();
  const schoolId = (lesson as { schoolId?: string | null } | null)?.schoolId ?? null;
  // Exercício da app ou da escola desta aula.
  const custom = physicalExercise(exerciseId) ? null : (await loadSchoolExercises(schoolId, admin)).find((x) => x.id === exerciseId) ?? null;
  if (!physicalExercise(exerciseId) && !custom) return { error: "Exercício desconhecido." };
  const info = await loadPhysicalStudentInfo(entries.map((e) => e.studentId), admin);

  const rows = [];
  const clear: string[] = [];
  for (const e of entries) {
    const v = e.value == null ? null : Math.round(Number(e.value) * 10) / 10;
    if (v == null || !Number.isFinite(v) || v <= 0) { clear.push(e.studentId); continue; }
    if (v > 10000) return { error: "Valor demasiado alto." };
    const age = info[e.studentId]?.age ?? null, sex = info[e.studentId]?.sex ?? null;
    const score = custom ? customScore(custom, v, age, sex) : physicalScore(exerciseId, v, age, sex);
    if (score == null) continue;
    rows.push({ studentId: e.studentId, schoolId, exercise: exerciseId, value: v, score, performedOn: day, lessonId, createdByUserId: dbUser.id });
  }
  if (rows.length) {
    // O que já estava gravado hoje: só avisa o aluno se o registo é novo ou mudou.
    const { data: before } = await admin.from("PhysicalTrainingLog").select("studentId, value")
      .in("studentId", rows.map((r) => r.studentId)).eq("exercise", exerciseId).eq("performedOn", day);
    const prev = new Map(((before ?? []) as { studentId: string; value: number }[]).map((b) => [b.studentId, Number(b.value)]));
    const { error } = await admin.from("PhysicalTrainingLog").upsert(rows, { onConflict: "studentId,exercise,performedOn" });
    if (error) { console.error("[physical-log] save:", error.message); return { error: "Não foi possível guardar os registos." }; }
    const { notifyPhysicalLogs } = await import("@/lib/physical-training/logs.server");
    await notifyPhysicalLogs(rows.filter((r) => prev.get(r.studentId) !== r.value), admin);
  }
  if (clear.length) await admin.from("PhysicalTrainingLog").delete().in("studentId", clear).eq("exercise", exerciseId).eq("performedOn", day);
  revalidatePath("/coach/aula");
  return { saved: rows.length };
}

/** Novo exercício da escola (professor ou admin): nome, unidade e os valores de um adulto para nota 5 e 10. */
export async function createPhysicalExercise(input: {
  lessonId: string;
  name: string;
  unit: string;
  lowerIsBetter: boolean;
  ref5: number;
  ref10: number;
}): Promise<{ error?: string; exercise?: { id: string; name: string; unit: string; lowerIsBetter: boolean; ref5: number; ref10: number } }> {
  const { CUSTOM_UNITS } = await import("@/lib/physical-training/exercises");
  const lessonId = String(input?.lessonId ?? "").trim();
  const name = String(input?.name ?? "").trim().replace(/\s+/g, " ");
  const unit = String(input?.unit ?? "");
  const lower = !!input?.lowerIsBetter;
  const ref5 = Math.round(Number(input?.ref5) * 10) / 10, ref10 = Math.round(Number(input?.ref10) * 10) / 10;
  if (!lessonId) return { error: "Dados inválidos." };
  if (name.length < 2 || name.length > 60) return { error: "O nome deve ter entre 2 e 60 caracteres." };
  if (!(CUSTOM_UNITS as readonly string[]).includes(unit)) return { error: "Unidade inválida." };
  if (!(ref5 > 0) || !(ref10 > 0) || ref5 > 100000 || ref10 > 100000) return { error: "Indica os dois valores de referência." };
  if (lower ? ref10 >= ref5 : ref10 <= ref5) return { error: lower ? "Quando menos é melhor, o valor excelente tem de ser menor do que o médio." : "O valor excelente tem de ser maior do que o médio." };
  { const schoolErr = await schoolAccessErrorForRows("Lesson", [lessonId]); if (schoolErr) return { error: schoolErr }; }
  const dbUser = await getCurrentDbUser();
  if (!dbUser) return { error: "Sessão inválida." };
  const supabase = await createClient();
  const access = await assertCoachCanManageLesson(supabase, dbUser, lessonId);
  if (access.error) return { error: access.error };
  const admin = getAdminClientOrNull().client;
  if (!admin) return { error: "Configuração do servidor em falta." };
  const { data: lesson } = await admin.from("Lesson").select("schoolId").eq("id", lessonId).maybeSingle();
  const schoolId = (lesson as { schoolId?: string | null } | null)?.schoolId ?? null;
  if (!schoolId) return { error: "Aula sem escola." };
  const { data: dup } = await admin.from("PhysicalExercise").select("id").eq("schoolId", schoolId).eq("active", true).ilike("name", name).maybeSingle();
  if (dup) return { error: "Já existe um exercício com esse nome." };
  const { data, error } = await admin.from("PhysicalExercise")
    .insert({ schoolId, name, unit, lowerIsBetter: lower, ref5, ref10, createdByUserId: dbUser.id })
    .select("id, name, unit, lowerIsBetter, ref5, ref10").single();
  if (error || !data) { console.error("[physical-exercise] create:", error?.message); return { error: "Não foi possível criar o exercício." }; }
  revalidatePath("/coach/aula");
  const r = data as { id: string; name: string; unit: string; lowerIsBetter: boolean; ref5: number; ref10: number };
  return { exercise: { ...r, ref5: Number(r.ref5), ref10: Number(r.ref10) } };
}
