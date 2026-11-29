import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";
import { getTranslations } from "@/lib/i18n";
import { getThisWeekRangeLisbon, getDashboardLessonWeekRangeLisbon } from "@/lib/lesson-utils";
import {
  calendarDateLisbon,
  getLessonCheckInUiState,
  isLessonEligibleForNextCard,
} from "@/lib/lesson-check-in-window";
import { getCachedPlanAccess, getCachedLocations } from "@/lib/plan-access";
import { ChoosePlanCTA } from "@/components/ChoosePlanCTA";
import { DashboardUpcomingEventsStrip } from "./DashboardUpcomingEventsStrip";
import { LessonPromoBlock } from "./LessonPromoBlock";
import { NextLessonCard } from "./NextLessonCard";
import { OPEN_CLASS_CARD_WIDTH } from "./open-classes-carousel-constants";
import { OpenClassesCarouselShell } from "./OpenClassesCarouselShell";
import { DashboardBelowFold } from "./DashboardBelowFold";
import { ExploreSection } from "./ExploreSection";
import {
  filterDashboardLessonsByPlanModality,
  isLessonParticipationAllowedByPlan,
} from "@/lib/dashboard-lesson-filter";
import {
  expandLessonsForDateRange,
  fetchLessonCancellations,
  ymdAddDays,
  type LessonDefinitionRow,
} from "@/lib/lesson-occurrences";

import { normalizeModalityCode } from "@/lib/modality-normalize";
import { resolveDashboardParticipationAccess } from "@/lib/drop-in-check-in-access";
import { currentReferenceMonthLisbon } from "@/lib/lisbon-payment-dates";
import { loadPublicTribePhotos } from "@/lib/public-tribe-photos";
import { assignWeeklyTribePhotos } from "@/lib/tribe-lesson-photos";
import { getMembershipDocumentsStatus } from "@/lib/membership-documents-status";
import { PendingAdesaoCard } from "./PendingAdesaoCard";
import { TrainingLoadAlert } from "./TrainingLoadAlert";
import { HomeRpePrompt } from "./HomeRpePrompt";
import { HomeOrderStatus } from "./HomeOrderStatus";
import { HomeExamStatus } from "./HomeExamStatus";
import { HomeArenaCard } from "./HomeArenaCard";
import { HomeWellnessPrompt } from "./HomeWellnessPrompt";
import { PendingAdesaoClickGuard } from "./PendingAdesaoClickGuard";

const MODALITIES_LIST = ["MUAY_THAI", "BOXING", "KICKBOXING", "MMA"] as const;

function BelowFoldSkeleton() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "clamp(20px, 5vw, 24px)" }}>
      <div className="card animate-pulse" style={{ height: 160, padding: "clamp(20px, 5vw, 28px)" }} />
      <div className="card animate-pulse" style={{ height: 120, padding: 0 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "clamp(12px, 3vw, 16px)" }}>
        <div className="card animate-pulse" style={{ height: 100 }} />
        <div className="card animate-pulse" style={{ height: 100 }} />
      </div>
    </div>
  );
}

type PageProps = { searchParams: Promise<{ stripe?: string }> };

export default async function DashboardPage({ searchParams }: PageProps) {
  const { stripe: stripeQuery } = await searchParams;
  const [locale, dbUser, supabase] = await Promise.all([
    getLocaleFromCookies(),
    getCurrentDbUser(),
    createClient(),
  ]);
  const t = getTranslations(locale as "pt" | "en");
  const STATUS_LABEL: Record<string, string> = {
    PENDING: t("statusPending"),
    CONFIRMED: t("statusConfirmed"),
    ABSENT: t("statusAbsent"),
  };

  if (!dbUser) return null;

  const studentId = await getCurrentStudentId();
  /** Dados do próprio aluno (plano, documentos) lidos pelo servidor por studentId — não dependem da sessão/RLS. */
  const studentReader = getAdminClientOrNull().client ?? supabase;
  const planAccess = await getCachedPlanAccess(studentId);
  const { hasCheckIn, allowedModalities } = planAccess;

  const { today } = getThisWeekRangeLisbon();
  const { start: weekStart, end: weekEnd, usingNextWeek } = getDashboardLessonWeekRangeLisbon();
  const todayStr = calendarDateLisbon(new Date());
  const referenceMonth = currentReferenceMonthLisbon(new Date());

  let studentSchoolId: string | null = null;
  let studentPrimaryModality: string | null = null;
  let hasPlan = false;
  if (studentId) {
    const { data: student } = await studentReader.from("Student").select("schoolId, primaryModality, planId").eq("id", studentId).single();
    studentSchoolId = student?.schoolId ?? null;
    studentPrimaryModality = normalizeModalityCode((student as { primaryModality?: string } | null)?.primaryModality ?? null);
    hasPlan = !!student?.planId;
  }

  const participation = await resolveDashboardParticipationAccess(
    supabase,
    studentId,
    referenceMonth,
    planAccess,
    studentPrimaryModality,
    hasPlan
  );
  const {
    effectiveHasCheckIn,
    effectiveHasPlan,
    hasDropInCredits,
    effectiveAllowedModalities,
    planFilterInput,
  } = participation;
  const showSubscribeCta = !hasPlan && !hasDropInCredits;
  const isFreeTierForLessonCards = !effectiveHasCheckIn;

  let lessonsQuery = supabase
    .from("Lesson")
    .select("id, modality, date, weekday, startTime, endTime, locationId, isOpenClass, athletesOnly, schoolId, isOneOff, coachId")
    .order("startTime", { ascending: true });
  if (studentSchoolId) {
    lessonsQuery = lessonsQuery.or(`schoolId.eq.${studentSchoolId},isOpenClass.eq.true`);
  } else {
    lessonsQuery = lessonsQuery.eq("isOpenClass", true);
  }

  const [lessonsRes, locationsList, schoolsList] = await Promise.all([
    lessonsQuery,
    getCachedLocations(supabase),
    supabase.from("School").select("id, name"),
  ]);

  const lessonsRaw = lessonsRes.data ?? [];
  const schoolNameById = new Map((schoolsList.data ?? []).map((s) => [s.id, s.name]));
  const lessonIds = lessonsRaw.map((l) => (l as { id: string }).id);
  const cancellations = await fetchLessonCancellations(supabase, lessonIds);

  const lessonsAsDefs: LessonDefinitionRow[] = (lessonsRaw ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const id = String(r.id);
    return {
      id,
      modality: (r.modality as string | null) ?? null,
      date: typeof r.date === "string" ? r.date.slice(0, 10) : (r.date as string | null),
      weekday:
        typeof r.weekday === "number" ? r.weekday : r.weekday != null ? Number(r.weekday) : null,
      startTime: String(r.startTime ?? ""),
      endTime: String(r.endTime ?? ""),
      coachId: String(r.coachId ?? ""),
      schoolId: String(r.schoolId ?? ""),
      locationId: (r.locationId as string | null) ?? null,
      capacity: (r.capacity as number | null) ?? null,
      planningNotes: (r.planningNotes as string | null) ?? null,
      isOneOff: Boolean(r.isOneOff),
      isOpenClass: Boolean(r.isOpenClass),
      athletesOnly: Boolean(r.athletesOnly),
    };
  });

  /**
   * Expande até 14 dias à frente (não só até domingo desta semana): se não sobrar nenhuma
   * aula elegível nesta semana, o cartão "Próxima aula" procura mais à frente em vez de
   * ficar vazio — ver uso de `extendedLessons`/fallback mais abaixo.
   */
  const extendedEnd = ymdAddDays(today, 14);
  const expanded = expandLessonsForDateRange(lessonsAsDefs, cancellations, today, extendedEnd);
  const lessonsRawExpandedAll = expanded.map((L) => ({
    ...L,
    date: L.occurrenceDate,
    modality: L.modality ?? "",
    schoolName: L.schoolId ? schoolNameById.get(L.schoolId) ?? null : null,
  }));
  const lessonsRawExpanded = lessonsRawExpandedAll.filter((l) => l.date >= weekStart && l.date <= weekEnd);
  const lessons = filterDashboardLessonsByPlanModality(lessonsRawExpanded, {
    hasPlan: effectiveHasPlan,
    allowedModalities: effectiveAllowedModalities,
    studentPrimaryModality,
    extraModalities: planFilterInput.extraModalities,
  });
  const extendedLessons = filterDashboardLessonsByPlanModality(lessonsRawExpandedAll, {
    hasPlan: effectiveHasPlan,
    allowedModalities: effectiveAllowedModalities,
    studentPrimaryModality,
    extraModalities: planFilterInput.extraModalities,
  });
  /**
   * Foto da Tribo de fundo em cada aula: baralhadas por semana e distribuídas aula a aula.
   * Conta desde segunda-feira desta semana (incluindo aulas já passadas) para a posição de cada
   * aula na semana — e portanto a foto — não mudar ao longo dos dias.
   */
  const todayDow = new Date(`${today}T00:00:00Z`).getUTCDay();
  const weekMonday = ymdAddDays(today, -((todayDow + 6) % 7));
  const tribePhotos = await loadPublicTribePhotos().catch((err) => {
    console.error("loadPublicTribePhotos (dashboard):", err);
    return [];
  });
  const photoWeekLessons = filterDashboardLessonsByPlanModality(
    expandLessonsForDateRange(lessonsAsDefs, cancellations, weekMonday, extendedEnd).map((L) => ({
      ...L,
      date: L.occurrenceDate,
      modality: L.modality ?? "",
      schoolName: L.schoolId ? schoolNameById.get(L.schoolId) ?? null : null,
    })),
    { hasPlan: effectiveHasPlan, allowedModalities: effectiveAllowedModalities, studentPrimaryModality, extraModalities: planFilterInput.extraModalities }
  );
  const lessonPhotoByKey = assignWeeklyTribePhotos(
    photoWeekLessons.map((l) => ({ key: `${l.id}_${l.date}`, date: l.date, startTime: l.startTime })),
    tribePhotos.map((p) => p.url)
  );

  const locationById = Object.fromEntries(locationsList.map((loc) => [loc.id, loc.name])) as Record<string, string>;
  const nowForCard = new Date();
  const eligibleLessons = lessons.filter((l) => isLessonEligibleForNextCard(l, nowForCard));
  const nonOpenUpcoming = eligibleLessons.filter((l) => !Boolean((l as { isOpenClass?: boolean }).isOpenClass));
  const openUpcoming = eligibleLessons.filter((l) => Boolean((l as { isOpenClass?: boolean }).isOpenClass));

  /**
   * Sem nenhuma aula elegível nesta semana (ex.: a última já passou), procura mais à frente
   * (até 14 dias) para o cartão "Próxima aula" nunca ficar vazio — só o dia mais próximo
   * encontrado, com todas as aulas desse dia (mesmo padrão do resto da semana).
   */
  let fallbackNextLessons: typeof nonOpenUpcoming = [];
  if (nonOpenUpcoming.length === 0 && openUpcoming.length === 0) {
    const beyondThisWeek = extendedLessons
      .filter((l) => l.date > weekEnd)
      .filter((l) => isLessonEligibleForNextCard(l, nowForCard))
      .sort((a, b) => (a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)));
    const nextDate = beyondThisWeek[0]?.date;
    if (nextDate) {
      fallbackNextLessons = beyondThisWeek.filter((l) => l.date === nextDate);
    }
  }

  /** Com plano: aulas normais (não «livres»). Sem plano: todas as aulas livres elegíveis ficam aqui (evita duplicar a secção de baixo). */
  const primaryNextRows =
    nonOpenUpcoming.length > 0
      ? nonOpenUpcoming.map((lesson) => ({ lesson, ...getLessonCheckInUiState(lesson, nowForCard) }))
      : openUpcoming.length > 0
        ? openUpcoming.map((lesson) => ({ lesson, ...getLessonCheckInUiState(lesson, nowForCard) }))
        : fallbackNextLessons.map((lesson) => ({ lesson, ...getLessonCheckInUiState(lesson, nowForCard) }));

  const additionalOpenLessons =
    nonOpenUpcoming.length > 0
      ? openUpcoming.map((lesson) => ({ lesson, ...getLessonCheckInUiState(lesson, nowForCard) }))
      : [];

  const hasOpenClassesCarousel = additionalOpenLessons.length > 0;
  const hasPrimaryNextCarousel = primaryNextRows.length > 0;
  const showNextLessonSection = hasPrimaryNextCarousel || hasOpenClassesCarousel || lessons.length > 0;

  const uniqueLessonIdsForAttendance = [
    ...new Set([...lessons.map((l) => l.id), ...fallbackNextLessons.map((l) => l.id)]),
  ];
  const attendanceByLesson: Record<string, { status: string; checkedInAt: string | null }> = {};
  if (studentId && uniqueLessonIdsForAttendance.length > 0) {
    const { data: attendances } = await supabase
      .from("Attendance")
      .select("lessonId, status, checkedInAt, occurrenceDate")
      .eq("studentId", studentId)
      .in("lessonId", uniqueLessonIdsForAttendance);
    (attendances ?? []).forEach((a) => {
      const occ = (a as { occurrenceDate?: string | null }).occurrenceDate?.slice(0, 10) ?? "";
      const key = occ ? `${a.lessonId}_${occ}` : a.lessonId;
      attendanceByLesson[key] = {
        status: a.status,
        checkedInAt: (a as { checkedInAt?: string | null }).checkedInAt ?? null,
      };
    });
  }

  const stripeBanner =
    showSubscribeCta && stripeQuery === "success"
      ? t("dashboardStripeSuccess")
      : showSubscribeCta && stripeQuery === "cancel"
        ? t("dashboardStripeCancel")
        : null;

  const openClassesSectionTitle = t(
    usingNextWeek ? "dashboardOpenClassesNextWeekTitle" : "dashboardOpenClassesThisWeekTitle"
  );

  const openClassesSlotForPlan =
    hasPlan && hasOpenClassesCarousel ? (
      <OpenClassesCarouselShell
        itemCount={additionalOpenLessons.length}
        sectionTitle={openClassesSectionTitle}
        swipeHint={t("dashboardOpenClassesCarouselHint")}
        ariaLabelPrev={t("dashboardCarouselPrev")}
        ariaLabelNext={t("dashboardCarouselNext")}
      >
        {additionalOpenLessons.map((row) => (
          <div
            key={(row.lesson as { occurrenceKey?: string }).occurrenceKey ?? `${row.lesson.id}-${row.lesson.date}`}
            style={{
              flex: `0 0 ${OPEN_CLASS_CARD_WIDTH}`,
              maxWidth: OPEN_CLASS_CARD_WIDTH,
              scrollSnapAlign: "start",
              display: "flex",
              alignSelf: "stretch",
            }}
          >
            <LessonPromoBlock
              lesson={row.lesson}
              studentSchoolId={studentSchoolId}
              checkInWindowOpen={row.checkInWindowOpen}
              checkInStartTimeLabel={row.checkInStartTimeLabel}
              locationById={locationById}
              attendanceByLesson={attendanceByLesson}
              attendanceLookupKey={`${row.lesson.id}_${row.lesson.date}`}
              backgroundPhotoUrl={lessonPhotoByKey[`${row.lesson.id}_${row.lesson.date}`] ?? null}
              participationAllowedByPlan={isLessonParticipationAllowedByPlan(row.lesson, planFilterInput)}
              hasPlan={effectiveHasPlan}
              hasCheckIn={effectiveHasCheckIn}
              locale={locale as "pt" | "en"}
              todayStr={todayStr}
              isFreeTier={isFreeTierForLessonCards}
              t={t as (key: string) => string}
              statusLabels={STATUS_LABEL}
            />
          </div>
        ))}
      </OpenClassesCarouselShell>
    ) : null;

  /**
   * Adesão por concluir: o middleware deixa ver a página inicial (só leitura) e manda tudo o resto
   * para /adesao. Aqui mostra-se o cartão com o que falta e os cliques do conteúdo vão para lá.
   */
  const adesaoStatus =
    dbUser.role === "ALUNO" && studentId ? await getMembershipDocumentsStatus(studentReader, studentId) : null;
  const pendingAdesao = adesaoStatus != null && !adesaoStatus.allDone;

  const firstName = (dbUser.name ?? "").trim().split(/\s+/)[0] ?? "";
  const todayLabel = new Date(`${todayStr}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : "pt-PT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  const pageContent = (
    <div style={{ display: "flex", flexDirection: "column", gap: "clamp(20px, 5vw, 24px)" }}>
      <header>
        <h1 style={{ margin: 0, fontSize: "clamp(22px, 5.5vw, 28px)", fontWeight: 800, color: "var(--text-primary)" }}>
          {locale === "en" ? "Hi" : "Olá"}
          {firstName ? `, ${firstName}` : ""}
        </h1>
        <p style={{ margin: "2px 0 0", fontSize: 14, color: "var(--text-secondary)", textTransform: "capitalize" }}>{todayLabel}</p>
      </header>
      {studentId && (
        <Suspense fallback={null}>
          <HomeOrderStatus studentId={studentId} />
        </Suspense>
      )}
      {studentId && hasPlan && (
        <Suspense fallback={null}>
          <HomeExamStatus studentId={studentId} />
        </Suspense>
      )}
      {studentId && hasPlan && (
        <Suspense fallback={null}>
          <HomeArenaCard studentId={studentId} />
        </Suspense>
      )}
      {studentId && hasPlan && effectiveHasCheckIn && (
        <Suspense fallback={null}>
          <HomeRpePrompt studentId={studentId} locale={locale as "pt" | "en"} />
          <HomeWellnessPrompt studentId={studentId} locale={locale as "pt" | "en"} />
          <TrainingLoadAlert studentId={studentId} locale={locale as "pt" | "en"} />
        </Suspense>
      )}
      {!showSubscribeCta && stripeBanner && (
        <div
          role="status"
          className="card"
          style={{
            padding: "clamp(14px, 3.5vw, 18px)",
            borderLeft: "4px solid var(--primary)",
            fontSize: "clamp(14px, 3.5vw, 16px)",
            color: "var(--text-primary)",
          }}
        >
          {stripeBanner}
        </div>
      )}
      {showSubscribeCta && (
        <ChoosePlanCTA message={t("freeTierCtaMessage")} ctaLabel={t("freeTierCtaButton")} />
      )}
      {showNextLessonSection && hasPrimaryNextCarousel && (
        <OpenClassesCarouselShell
          itemCount={primaryNextRows.length}
          sectionTitle={t("dashboardNextLessonTitle")}
          swipeHint=""
          ariaLabelPrev={t("dashboardCarouselPrev")}
          ariaLabelNext={t("dashboardCarouselNext")}
        >
          {primaryNextRows.map((row) => (
            <div
              key={(row.lesson as { occurrenceKey?: string }).occurrenceKey ?? `${row.lesson.id}-${row.lesson.date}`}
              style={{
                flex: `0 0 ${OPEN_CLASS_CARD_WIDTH}`,
                maxWidth: OPEN_CLASS_CARD_WIDTH,
                scrollSnapAlign: "start",
                display: "flex",
                alignSelf: "stretch",
              }}
            >
              <LessonPromoBlock
                lesson={row.lesson}
                studentSchoolId={studentSchoolId}
                checkInWindowOpen={row.checkInWindowOpen}
                checkInStartTimeLabel={row.checkInStartTimeLabel}
                locationById={locationById}
                attendanceByLesson={attendanceByLesson}
                attendanceLookupKey={`${row.lesson.id}_${row.lesson.date}`}
              backgroundPhotoUrl={lessonPhotoByKey[`${row.lesson.id}_${row.lesson.date}`] ?? null}
                participationAllowedByPlan={isLessonParticipationAllowedByPlan(row.lesson, planFilterInput)}
                hasPlan={effectiveHasPlan}
                hasCheckIn={effectiveHasCheckIn}
                locale={locale as "pt" | "en"}
                todayStr={todayStr}
                isFreeTier={isFreeTierForLessonCards}
                t={t as (key: string) => string}
                statusLabels={STATUS_LABEL}
              />
            </div>
          ))}
        </OpenClassesCarouselShell>
      )}
      {showSubscribeCta && !hasPrimaryNextCarousel && !hasOpenClassesCarousel && (
        <NextLessonCard isFreeTier={isFreeTierForLessonCards} t={t as (key: string) => string} />
      )}

      {showSubscribeCta && hasOpenClassesCarousel && (
        <OpenClassesCarouselShell
          itemCount={additionalOpenLessons.length}
          sectionTitle={openClassesSectionTitle}
          swipeHint={t("dashboardOpenClassesCarouselHint")}
          ariaLabelPrev={t("dashboardCarouselPrev")}
          ariaLabelNext={t("dashboardCarouselNext")}
        >
          {additionalOpenLessons.map((row) => (
            <div
              key={(row.lesson as { occurrenceKey?: string }).occurrenceKey ?? `${row.lesson.id}-${row.lesson.date}`}
              style={{
                flex: `0 0 ${OPEN_CLASS_CARD_WIDTH}`,
                maxWidth: OPEN_CLASS_CARD_WIDTH,
                scrollSnapAlign: "start",
                display: "flex",
                alignSelf: "stretch",
              }}
            >
              <LessonPromoBlock
                lesson={row.lesson}
                studentSchoolId={studentSchoolId}
                checkInWindowOpen={row.checkInWindowOpen}
                checkInStartTimeLabel={row.checkInStartTimeLabel}
                locationById={locationById}
                attendanceByLesson={attendanceByLesson}
                attendanceLookupKey={`${row.lesson.id}_${row.lesson.date}`}
              backgroundPhotoUrl={lessonPhotoByKey[`${row.lesson.id}_${row.lesson.date}`] ?? null}
                participationAllowedByPlan={isLessonParticipationAllowedByPlan(row.lesson, planFilterInput)}
                hasPlan={effectiveHasPlan}
                hasCheckIn={effectiveHasCheckIn}
                locale={locale as "pt" | "en"}
                todayStr={todayStr}
                isFreeTier={isFreeTierForLessonCards}
                t={t as (key: string) => string}
                statusLabels={STATUS_LABEL}
              />
            </div>
          ))}
        </OpenClassesCarouselShell>
      )}

      {showSubscribeCta && (
        <DashboardUpcomingEventsStrip studentId={studentId} locale={locale as "pt" | "en"} />
      )}

      {showSubscribeCta && <ExploreSection hasPerformanceTracking={false} t={t as (key: string) => string} />}

      <Suspense fallback={<BelowFoldSkeleton />}>
        <DashboardBelowFold
          studentId={studentId}
          studentPrimaryModality={studentPrimaryModality}
          allowedModalities={planAccess.allowedModalities}
          hasPlan={hasPlan || hasDropInCredits}
          hasCheckIn={effectiveHasCheckIn}
          hasPerformanceTracking={planAccess.hasPerformanceTracking}
          openClassesSlot={openClassesSlotForPlan}
          upcomingEventsSlot={
            hasPlan ? (
              <DashboardUpcomingEventsStrip studentId={studentId} locale={locale as "pt" | "en"} />
            ) : null
          }
        />
      </Suspense>
    </div>
  );

  if (pendingAdesao && adesaoStatus) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "clamp(20px, 5vw, 24px)" }}>
        <PendingAdesaoCard status={adesaoStatus} locale={locale as "pt" | "en"} />
        <PendingAdesaoClickGuard href={adesaoStatus.enrollmentFormDone ? "/adesao?passo=2" : "/adesao"}>
          {pageContent}
        </PendingAdesaoClickGuard>
      </div>
    );
  }
  return pageContent;
}
