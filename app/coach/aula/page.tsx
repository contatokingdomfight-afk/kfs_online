import { getSchoolScope, scopedSchoolIds, filterSchools } from "@/lib/school-scope";
import { canSeeStory } from "@/lib/fighter/arena/story-access.server";
import { loadPhysicalLogsOn, loadPhysicalStudentInfo, loadSchoolExercises } from "@/lib/physical-training/logs.server";
import type { CustomExercise } from "@/lib/physical-training/exercises";
import { loadPendingChallenges } from "@/lib/fighter/arena/story.server";
import Link from "next/link";
import { QrCode } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";
import { getTranslations } from "@/lib/i18n";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getThisWeekRange, formatLessonDate, MODALITY_LABELS } from "@/lib/lesson-utils";
import { getWeekStartMondayForDateInLisbon, getTodayWeekdayMon1Lisbon } from "@/lib/lisbon-week";
import { getWeekThemeDaysForWeek } from "@/lib/week-theme-days";
import { weekdayShortLabelForPublicSchedule } from "@/lib/weekday-labels";
import {
  expandLessonsForDateRange,
  fetchLessonCancellations,
  rowsToLessonDefinitions,
  ymdAddDays,
} from "@/lib/lesson-occurrences";
import { COACH_LATE_CHECK_IN_DAYS } from "@/lib/coach-late-check-in";
import { loadEvaluationConfigForModality } from "@/lib/load-evaluation-config";
import { getCachedLocations } from "@/lib/cached-reference-data";
import type { Locale } from "@/lib/i18n";
import { RoundTimerClient } from "@/components/coach/round-timer/RoundTimerClient";
import { AcceptTrialButton } from "@/app/admin/experimentais/AcceptTrialButton";
import { ConvertTrialButton } from "@/app/admin/experimentais/ConvertTrialButton";
import { CoachAulaRosterPanel } from "./CoachAulaRosterPanel";
import { CoachAulaCrossModalityCheckIn } from "./CoachAulaCrossModalityCheckIn";
import { getActiveSchoolAssistantForUserId } from "@/lib/school-assistant-coach";
import { loadCoachLessonRoster, loadCrossModalityCandidates } from "@/lib/coach-lesson-eligible-students";
import { loadTrainingSessions } from "@/lib/training-load.server";
import { computeTrainingLoad } from "@/lib/training-load";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";
import { getLessonFocus } from "@/lib/lesson-focus.server";
import type { LessonFocus } from "@/lib/rpe-labels";

export default async function CoachAulaPage({
  searchParams,
}: {
  searchParams: Promise<{ lesson?: string; date?: string }>;
}) {
  const supabase = await createClient();
  const dbUser = await getCurrentDbUser();
  const schoolAssistant =
    dbUser?.role === "ALUNO" ? await getActiveSchoolAssistantForUserId(supabase, dbUser.id) : null;
  const canEvaluateLesson = !schoolAssistant;
  const showTrialsAndWeekLibrary = !schoolAssistant;

  const { today, endOfWeek } = getThisWeekRange();
  const params = await searchParams;
  const selectedLessonId = params.lesson ?? null;
  const dateParam = params.date?.trim().slice(0, 10) ?? null;

  let lessonsRaw = (await filterSchools(supabase
    .from("Lesson")
    .select(
      "id, modality, date, weekday, startTime, endTime, locationId, schoolId, isOneOff, coachId, isOpenClass, athletesOnly, capacity, planningNotes"
    ), scopedSchoolIds(await getSchoolScope()))
    .order("startTime", { ascending: true })).data ?? [];

  if (schoolAssistant) {
    lessonsRaw = lessonsRaw.filter((row) => (row as { schoolId?: string }).schoolId === schoolAssistant.schoolId);
  }

  const lessonIdsAll = (lessonsRaw ?? []).map((l) => (l as { id: string }).id);
  const cancellations = await fetchLessonCancellations(supabase, lessonIdsAll);
  const lessonsAsDefs = rowsToLessonDefinitions(lessonsRaw ?? []);
  // Inclui as aulas dos últimos 2 dias para o coach poder marcar presenças esquecidas.
  const pastStart = ymdAddDays(today, -COACH_LATE_CHECK_IN_DAYS);
  const lessons = expandLessonsForDateRange(lessonsAsDefs, cancellations, pastStart, endOfWeek);
  const upcomingLessons = lessons.filter((l) => l.occurrenceDate >= today);
  const pastLessons = lessons.filter((l) => l.occurrenceDate < today).reverse();

  const locationIds = [...new Set(lessons.map((l) => l.locationId).filter(Boolean))] as string[];
  const allLocations = await getCachedLocations(supabase);
  const locations = locationIds.length > 0 ? allLocations.filter((l) => locationIds.includes(l.id)) : [];
  const locationById = new Map(locations.map((loc) => [loc.id, loc.name]));

  const resolveSelected = () => {
    if (!selectedLessonId || !lessons.some((l) => l.id === selectedLessonId)) return { lessonId: null as string | null, selectedLesson: null };
    if (dateParam) {
      const row = lessons.find((l) => l.id === selectedLessonId && l.occurrenceDate === dateParam);
      if (row) return { lessonId: selectedLessonId, selectedLesson: row };
    }
    const first = lessons.find((l) => l.id === selectedLessonId);
    return { lessonId: selectedLessonId, selectedLesson: first ?? null };
  };
  const { lessonId, selectedLesson } = resolveSelected();

  const locale = await getLocaleFromCookies();
  const t = getTranslations(locale);
  const timerLocale = (locale === "en" ? "en" : "pt") as Locale;

  let rosterStudents: Awaited<ReturnType<typeof loadCoachLessonRoster>>["students"] = [];
  let storyPending: Awaited<ReturnType<typeof loadPendingChallenges>> = [];
  let physical: { students: { studentId: string; name: string; age: number | null; sex: "M" | "F" | null }[]; existing: { studentId: string; exercise: string; value: number }[]; custom: CustomExercise[] } = { students: [], existing: [], custom: [] };
  let lessonFocus: LessonFocus[] = [];
  let crossModalityCandidates: Awaited<ReturnType<typeof loadCrossModalityCandidates>> = [];

  let evaluationConfig: Awaited<ReturnType<typeof loadEvaluationConfigForModality>> = null;
  if (selectedLesson?.modality) {
    evaluationConfig = await loadEvaluationConfigForModality(supabase, selectedLesson.modality);
  }

  const occurrenceYmd = selectedLesson?.occurrenceDate ?? "";

  let weekThemeThisLesson: { title: string; description: string | null; course_id: string | null; unit_id: string | null; video_url: string | null } | null = null;
  let weekThemeDaysThisLesson: { weekday: number; topic: string }[] = [];
  if (selectedLesson?.modality && occurrenceYmd) {
    const weekStart = getWeekStartMondayForDateInLisbon(occurrenceYmd);
    const [{ data: wt }, weekThemeDaysRows] = await Promise.all([
      supabase
        .from("WeekTheme")
        .select("title, description, course_id, unit_id, video_url")
        .eq("week_start", weekStart)
        .eq("modality", selectedLesson.modality)
        .maybeSingle(),
      getWeekThemeDaysForWeek(supabase, weekStart, selectedLesson.modality),
    ]);
    if (wt) weekThemeThisLesson = wt;
    weekThemeDaysThisLesson = weekThemeDaysRows
      .slice()
      .sort((a, b) => a.weekday - b.weekday)
      .map((d) => ({ weekday: d.weekday, topic: d.topic }));
  }
  const todayWeekdayForLesson = getTodayWeekdayMon1Lisbon();

  if (lessonId && selectedLesson && occurrenceYmd && selectedLesson.schoolId) {
    const adminSupabase = getAdminClientOrNull().client ?? supabase;
    const roster = await loadCoachLessonRoster(adminSupabase, {
      lessonId,
      occurrenceYmd,
      schoolId: selectedLesson.schoolId,
      modality: selectedLesson.modality ?? "",
      isOpenClass: Boolean(selectedLesson.isOpenClass),
      athletesOnly: Boolean(selectedLesson.athletesOnly),
    });
    rosterStudents = roster.students;
    // Carga de treino de cada aluno (mesmo cálculo da página «Carga»).
    const loadToday = calendarDateLisbon(new Date());
    const sessionsByStudent = await loadTrainingSessions(adminSupabase, rosterStudents.map((s) => s.studentId), loadToday);
    lessonFocus = await getLessonFocus(lessonId, occurrenceYmd, adminSupabase);
    rosterStudents = rosterStudents.map((s) => {
      const load = computeTrainingLoad(sessionsByStudent.get(s.studentId) ?? [], loadToday);
      return { ...s, trainingLoad: { zone: load.zone, ratio: load.ratio, trained7d: load.days.filter((d) => d.trained).length } };
    });
    // Registo físico: só os presentes, com idade e sexo para a nota.
    const present = rosterStudents.filter((s) => s.status === "CONFIRMED");
    if (present.length > 0) {
      const ids = present.map((s) => s.studentId);
      const [info, existing, custom] = await Promise.all([loadPhysicalStudentInfo(ids, adminSupabase), loadPhysicalLogsOn(ids, occurrenceYmd, adminSupabase), loadSchoolExercises(selectedLesson.schoolId, adminSupabase)]);
      storyPending = (await canSeeStory()) ? await loadPendingChallenges({ schoolIds: null, studentIds: ids }).catch(() => []) : [];
      physical = {
        students: present.map((s) => ({ studentId: s.studentId, name: s.name ?? s.email, age: info[s.studentId]?.age ?? null, sex: info[s.studentId]?.sex ?? null })),
        existing,
        custom,
      };
    }
    crossModalityCandidates = await loadCrossModalityCandidates(
      adminSupabase,
      selectedLesson.schoolId,
      rosterStudents.map((s) => s.studentId)
    );
  }

  type TrialInSession = {
    id: string;
    name: string;
    contact: string;
    modality: string;
    acceptedAt: string | null;
  };
  let trialsInSession: TrialInSession[] = [];
  if (lessonId && occurrenceYmd) {
    const { data: trialList } = await supabase
      .from("TrialClass")
      .select("id, name, contact, modality, acceptedAt")
      .eq("lessonId", lessonId)
      .eq("lessonDate", occurrenceYmd)
      .eq("convertedToStudent", false)
      .order("createdAt", { ascending: true });
    trialsInSession = (trialList ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      contact: row.contact,
      modality: String(row.modality),
      acceptedAt: (row as { acceptedAt?: string | null }).acceptedAt ?? null,
    }));
  }

  return (
    <div className="coach-aula-page">
      <header className="coach-aula-header">
        <Link href="/coach" className="coach-aula-back">
          ← Voltar
        </Link>
        <h1 className="coach-aula-title" style={{ flex: 1, minWidth: 0 }}>
          Presenças na aula
        </h1>
      </header>

      {lessons.length === 0 ? (
        <div className="coach-aula-empty-state">
          <p>Nenhuma aula esta semana.</p>
        </div>
      ) : (
        <>
          {!selectedLesson ? (
            <section className="coach-aula-lesson-select" aria-label="Escolher aula">
              <label className="coach-aula-label">Escolhe a aula</label>
              <p style={{ margin: "0 0 12px 0", fontSize: "clamp(14px, 3.5vw, 16px)", color: "var(--text-secondary)" }}>
                Clica numa aula para ver e gerir a lista de presenças.
              </p>
              {[
                { key: "upcoming", title: null as string | null, items: upcomingLessons },
                { key: "past", title: "Aulas anteriores (presenças esquecidas)", items: pastLessons },
              ]
                .filter((g) => g.items.length > 0)
                .map((g) => (
                  <div key={g.key}>
                    {g.title ? (
                      <p style={{ margin: "20px 0 8px 0", fontSize: "clamp(13px, 3.3vw, 15px)", fontWeight: 600, color: "var(--text-secondary)" }}>
                        {g.title}
                      </p>
                    ) : null}
                    <ul className="coach-aula-lesson-list" role="list">
                      {g.items.map((l) => {
                        const locName = l.locationId ? locationById.get(l.locationId) : null;
                        return (
                          <li key={l.occurrenceKey}>
                            <Link
                              href={`/coach/aula?lesson=${l.id}&date=${encodeURIComponent(l.occurrenceDate)}`}
                              className="coach-aula-lesson-link"
                            >
                              <span className="coach-aula-lesson-modality">{MODALITY_LABELS[l.modality ?? ""] ?? l.modality ?? ""}</span>
                              <span className="coach-aula-lesson-meta">
                                {locName ? `${locName} · ` : ""}{formatLessonDate(l.occurrenceDate)} · {l.startTime}–{l.endTime}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
            </section>
          ) : (
            <section className="coach-aula-presences" aria-labelledby="lista-presencas-heading">
              <div className="coach-aula-selected-bar">
                <Link href="/coach/aula" style={{ color: "var(--text-secondary)", fontSize: "clamp(14px, 3.5vw, 16px)", textDecoration: "none", marginRight: "auto" }}>
                  ← Trocar aula
                </Link>
                <div className="coach-aula-selected-info">
                  <span className="coach-aula-selected-modality">{MODALITY_LABELS[selectedLesson.modality ?? ""] ?? selectedLesson.modality ?? ""}</span>
                  {selectedLesson.athletesOnly && (
                    <span style={{ fontSize: 11, padding: "2px 6px", borderRadius: 4, backgroundColor: "#7c2d12", color: "#fff", marginLeft: 6 }}>
                      Só atletas
                    </span>
                  )}
                  <span className="coach-aula-selected-time">
                    {selectedLesson.locationId && locationById.get(selectedLesson.locationId)
                      ? `${locationById.get(selectedLesson.locationId)} · `
                      : ""}
                    {formatLessonDate(selectedLesson.occurrenceDate)} · {selectedLesson.startTime}–{selectedLesson.endTime}
                  </span>
                </div>
                <Link
                  href={`/coach/aula/qr?lesson=${selectedLesson.id}&date=${encodeURIComponent(selectedLesson.occurrenceDate)}`}
                  className="btn btn-secondary coach-aula-qr-btn"
                >
                  <QrCode size={15} aria-hidden /> QR Code
                </Link>
              </div>

              {showTrialsAndWeekLibrary && weekThemeThisLesson ? (
                <section
                  className="coach-aula-week-theme"
                  style={{
                    marginBottom: "clamp(16px, 4vw, 20px)",
                    padding: "clamp(12px, 3vw, 16px)",
                    borderRadius: "var(--radius-md)",
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                  }}
                  aria-labelledby="coach-aula-week-theme-h"
                >
                  <h2 id="coach-aula-week-theme-h" className="coach-aula-list-title" style={{ fontSize: "clamp(15px, 3.5vw, 16px)", marginTop: 0, marginBottom: 8 }}>
                    {t("coachAulaWeekThemeTitle")}
                  </h2>
                  <p style={{ margin: "0 0 10px 0", fontSize: "clamp(16px, 4vw, 18px)", fontWeight: 600, color: "var(--text-primary)" }}>{weekThemeThisLesson.title}</p>
                  {weekThemeDaysThisLesson.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, margin: "0 0 10px 0" }}>
                      <span style={{ fontSize: "clamp(12px, 3vw, 13px)", fontWeight: 600, color: "var(--text-secondary)" }}>
                        {t("weekThemeDaysSectionLabel")}
                      </span>
                      {weekThemeDaysThisLesson.map((day) => {
                        const isToday = day.weekday === todayWeekdayForLesson;
                        return (
                          <div
                            key={day.weekday}
                            style={{
                              display: "flex",
                              gap: 8,
                              alignItems: "baseline",
                              padding: isToday ? "6px 8px" : "2px 0",
                              borderRadius: isToday ? "var(--radius-sm, 6px)" : undefined,
                              background: isToday ? "var(--primary-light)" : undefined,
                            }}
                          >
                            <span style={{ fontSize: "clamp(13px, 3.2vw, 14px)", fontWeight: 600, color: isToday ? "var(--primary)" : "var(--text-primary)", minWidth: 36 }}>
                              {weekdayShortLabelForPublicSchedule(day.weekday, locale as "pt" | "en")}
                            </span>
                            <span style={{ fontSize: "clamp(13px, 3.2vw, 14px)", color: "var(--text-primary)" }}>{day.topic}</span>
                            {isToday ? (
                              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--primary)" }}>{t("weekThemeTodayBadge")}</span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : weekThemeThisLesson.description ? (
                    <p
                      style={{
                        margin: "0 0 10px 0",
                        fontSize: "clamp(14px, 3.5vw, 16px)",
                        color: "var(--text-secondary)",
                        lineHeight: 1.55,
                        whiteSpace: "pre-line",
                      }}
                    >
                      {weekThemeThisLesson.description}
                    </p>
                  ) : null}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {weekThemeThisLesson.unit_id && weekThemeThisLesson.course_id ? (
                      <Link
                        href={`/coach/biblioteca/${weekThemeThisLesson.course_id}#unit-${weekThemeThisLesson.unit_id}`}
                        className="btn btn-secondary"
                        style={{ textDecoration: "none", minHeight: 40 }}
                      >
                        {t("dashboardViewLesson")}
                      </Link>
                    ) : null}
                    {weekThemeThisLesson.course_id ? (
                      <Link href={`/coach/biblioteca/${weekThemeThisLesson.course_id}`} className="btn btn-secondary" style={{ textDecoration: "none", minHeight: 40 }}>
                        {t("dashboardViewTheory")}
                      </Link>
                    ) : null}
                    {weekThemeThisLesson.video_url ? (
                      <a
                        href={weekThemeThisLesson.video_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary"
                        style={{ textDecoration: "none", minHeight: 40, display: "inline-flex", alignItems: "center" }}
                      >
                        {t("dashboardViewVideo")}
                      </a>
                    ) : null}
                  </div>
                </section>
              ) : null}

              <section className="coach-aula-timer-section" aria-labelledby="coach-aula-timer-heading">
                <h2 id="coach-aula-timer-heading" className="coach-aula-list-title">
                  {t("navRoundTimer")}
                </h2>
                <RoundTimerClient locale={timerLocale} variant="embedded" />
              </section>

              {showTrialsAndWeekLibrary && trialsInSession.length > 0 ? (
                <section
                  className="coach-aula-trials-section"
                  aria-labelledby="coach-aula-trials-heading"
                  style={{
                    marginBottom: "clamp(16px, 4vw, 20px)",
                    padding: "clamp(12px, 3vw, 16px)",
                    borderRadius: "var(--radius-md)",
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <h2 id="coach-aula-trials-heading" className="coach-aula-list-title" style={{ marginTop: 0 }}>
                    {t("coachAulaTrialsTitle")}
                  </h2>
                  <p className="coach-aula-wellness-hint" style={{ margin: "0 0 12px 0", fontSize: "clamp(13px, 3.2vw, 15px)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
                    {t("coachAulaTrialsIntro")}
                  </p>
                  <ul className="coach-aula-attendance-list" role="list" style={{ margin: 0 }}>
                    {trialsInSession.map((tr) => (
                      <li
                        key={tr.id}
                        className="coach-aula-trial-row"
                        style={{
                          listStyle: "none",
                          padding: "clamp(12px, 3vw, 14px)",
                          borderRadius: "var(--radius-sm)",
                          background: "var(--bg)",
                          border: "1px solid var(--border)",
                          marginBottom: 8,
                        }}
                      >
                        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 8 }}>
                          <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>{tr.name}</span>
                          <span
                            style={{
                              fontSize: "clamp(11px, 2.8vw, 12px)",
                              fontWeight: 600,
                              textTransform: "uppercase",
                              letterSpacing: "0.04em",
                              color: "var(--primary)",
                              border: "1px solid var(--border)",
                              borderRadius: 999,
                              padding: "2px 8px",
                            }}
                          >
                            {t("coachTrialInSessionBadge")}
                          </span>
                          {tr.acceptedAt ? (
                            <span
                              style={{
                                fontSize: "clamp(11px, 2.8vw, 12px)",
                                fontWeight: 600,
                                textTransform: "uppercase",
                                letterSpacing: "0.04em",
                                color: "#fff",
                                backgroundColor: "var(--info, #0ea5e9)",
                                borderRadius: 999,
                                padding: "2px 8px",
                              }}
                            >
                              Aceite
                            </span>
                          ) : (
                            <span
                              style={{
                                fontSize: "clamp(11px, 2.8vw, 12px)",
                                fontWeight: 600,
                                textTransform: "uppercase",
                                letterSpacing: "0.04em",
                                color: "var(--text-primary)",
                                backgroundColor: "var(--warning)",
                                borderRadius: 999,
                                padding: "2px 8px",
                              }}
                            >
                              Pendente
                            </span>
                          )}
                        </div>
                        <p style={{ margin: "6px 0 0 0", fontSize: "clamp(14px, 3.5vw, 15px)", color: "var(--text-secondary)" }}>
                          {tr.contact}
                        </p>
                        <p style={{ margin: "4px 0 0 0", fontSize: "clamp(13px, 3.2vw, 14px)", color: "var(--text-secondary)" }}>
                          {MODALITY_LABELS[tr.modality] ?? tr.modality}
                        </p>
                        <div
                          style={{
                            marginTop: "clamp(8px, 2vw, 12px)",
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          {!tr.acceptedAt ? <AcceptTrialButton trialId={tr.id} /> : null}
                          {tr.contact.includes("@") ? <ConvertTrialButton trialId={tr.id} /> : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/coach/experimentais"
                    className="btn btn-secondary"
                    style={{ marginTop: 12, textDecoration: "none", display: "inline-block" }}
                  >
                    {t("coachManageAllTrials")} →
                  </Link>
                </section>
              ) : null}

              <h2
                id="lista-presencas-heading"
                className="coach-aula-list-title"
                style={{ display: "flex", alignItems: "center", gap: 6 }}
              >
                Lista de presenças
                <span
                  title="Alunos ativos elegíveis para esta aula (por plano/modalidade). Pesquisa por nome para marcar presença mesmo sem pré-confirmação «Vou». Pré-treino e RPE aparecem quando o aluno os regista na app."
                  aria-label="Alunos ativos elegíveis para esta aula (por plano/modalidade). Pesquisa por nome para marcar presença mesmo sem pré-confirmação «Vou». Pré-treino e RPE aparecem quando o aluno os regista na app."
                  style={{ fontSize: 15, fontWeight: 400, color: "var(--text-secondary)", cursor: "help" }}
                >
                  ⓘ
                </span>
              </h2>

              <CoachAulaCrossModalityCheckIn
                candidates={crossModalityCandidates}
                lessonId={selectedLesson.id}
                occurrenceDate={selectedLesson.occurrenceDate}
              />

              <CoachAulaRosterPanel
                students={rosterStudents}
                focus={lessonFocus}
                lessonId={selectedLesson.id}
                occurrenceDate={selectedLesson.occurrenceDate}
                modality={selectedLesson.modality ?? ""}
                evaluationConfig={evaluationConfig}
                canEvaluate={canEvaluateLesson}
                physical={physical}
                story={storyPending}
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}
