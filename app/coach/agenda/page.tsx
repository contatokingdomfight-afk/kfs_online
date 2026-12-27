import { getSchoolScope, scopedSchoolIds, filterSchools } from "@/lib/school-scope";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { getCurrentCoachId } from "@/lib/auth/get-current-coach";
import { getCurrentSchoolId } from "@/lib/auth/get-current-school";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";
import { getTranslations } from "@/lib/i18n";
import { lessonModalityLabel } from "@/lib/lesson-utils";
import {
  expandLessonsForDateRange,
  fetchLessonCancellations,
  rowsToLessonDefinitions,
} from "@/lib/lesson-occurrences";
import { getActiveSchoolAssistantForUserId } from "@/lib/school-assistant-coach";

type SearchParams = Promise<{ coach?: string }>;

export default async function CoachAgendaPage({ searchParams }: { searchParams: SearchParams }) {
  const dbUser = await getCurrentDbUser();
  const supabase = await createClient();
  const schoolAssistant =
    dbUser?.role === "ALUNO" ? await getActiveSchoolAssistantForUserId(supabase, dbUser.id) : null;

  if (!dbUser || (dbUser.role !== "ADMIN" && dbUser.role !== "COACH" && !schoolAssistant)) redirect("/coach");

  const [coachId, schoolId, locale, params] = await Promise.all([
    getCurrentCoachId(),
    getCurrentSchoolId(),
    getLocaleFromCookies(),
    searchParams,
  ]);
  const t = getTranslations(locale as "pt" | "en");

  const filterCoachId = params.coach ?? null;
  const today = new Date().toISOString().slice(0, 10);
  const inFourWeeks = new Date(Date.now() + 28 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  // Escolas do coach (N:N) ou escola única do contexto (aluno / admin com escola)
  let coachSchoolIds: string[] = [];
  if (coachId) {
    const { data: links } = await supabase.from("CoachSchool").select("schoolId").eq("coachId", coachId);
    coachSchoolIds = (links ?? []).map((l) => l.schoolId);
  }

  let effectiveSchoolId = schoolId;
  if (!effectiveSchoolId && coachSchoolIds.length === 1) {
    effectiveSchoolId = coachSchoolIds[0]!;
  }

  // 1. Definições de aula (sem filtrar por `date` no SQL — recorrentes têm `date` null)
  let allLessonsQuery = filterSchools(supabase
    .from("Lesson")
    .select(
      "id, modality, date, weekday, startTime, endTime, coachId, schoolId, isOneOff, isOpenClass, athletesOnly, locationId, capacity, planningNotes"
    ), scopedSchoolIds(await getSchoolScope()))
    .order("startTime", { ascending: true });

  if (coachId && coachSchoolIds.length === 0) {
    allLessonsQuery = allLessonsQuery.eq("id", "00000000-0000-0000-0000-000000000000");
  } else if (coachSchoolIds.length > 1) {
    allLessonsQuery = allLessonsQuery.in("schoolId", coachSchoolIds);
  } else if (coachSchoolIds.length === 1) {
    allLessonsQuery = allLessonsQuery.eq("schoolId", coachSchoolIds[0]!);
  } else if (effectiveSchoolId) {
    allLessonsQuery = allLessonsQuery.eq("schoolId", effectiveSchoolId);
  }

  const { data: allLessonsRaw } = await allLessonsQuery;
  const defs = rowsToLessonDefinitions(allLessonsRaw ?? []);
  const lessonIds = defs.map((d) => d.id);
  const cancellations = await fetchLessonCancellations(supabase, lessonIds);
  const fullList = expandLessonsForDateRange(defs, cancellations, today, inFourWeeks);

  // 2. Aplicar filtro: coach em vista ou filtro por professor
  let list = fullList;
  let showAllSchoolHint = false;

  if (filterCoachId) {
    list = fullList.filter((l) => (l as { coachId?: string }).coachId === filterCoachId);
  } else if (coachId) {
    const myLessons = fullList.filter((l) => (l as { coachId?: string }).coachId === coachId);
    if (myLessons.length > 0) {
      list = myLessons;
    } else {
      list = fullList;
      showAllSchoolHint = fullList.length > 0;
    }
  }

  // 3. Lista de coaches para o filtro (professores com aulas no período)
  const coachIds = [...new Set(fullList.map((l) => (l as { coachId?: string }).coachId).filter(Boolean))] as string[];
  let coachesForFilter: { id: string; name: string }[] = [];
  if (coachIds.length > 0) {
    const { data: coaches } = await supabase.from("Coach").select("id, userId").in("id", coachIds);
    const userIds = [...new Set((coaches ?? []).map((c) => c.userId))];
    const { data: users } = await supabase.from("User").select("id, name").in("id", userIds);
    const nameById = new Map((users ?? []).map((u) => [u.id, u.name]));
    coachesForFilter = (coaches ?? []).map((c) => ({
      id: c.id,
      name: nameById.get(c.userId) ?? "Professor",
    })).sort((a, b) => a.name.localeCompare(b.name, "pt"));
  }

  // Agrupa por dia; só os primeiros 7 dias ficam abertos (o resto num «mostrar mais»).
  const inOneWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const days = new Map<string, typeof list>();
  for (const l of list) days.set(l.occurrenceDate, [...(days.get(l.occurrenceDate) ?? []), l]);
  const dayEntries = [...days.entries()].sort(([a], [b]) => a.localeCompare(b));
  const thisWeek = dayEntries.filter(([d]) => d < inOneWeek);
  const later = dayEntries.filter(([d]) => d >= inOneWeek);
  const dayTitle = (ymd: string) =>
    new Date(`${ymd}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : "pt-PT", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });

  const renderDay = ([ymd, lessons]: [string, typeof list]) => (
    <section key={ymd}>
      <h2 className="cap-first" style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 700, color: "var(--text-secondary)" }}>
        {ymd === today ? `${locale === "en" ? "Today" : "Hoje"} · ${dayTitle(ymd)}` : dayTitle(ymd)}
      </h2>
      <ul className="card" style={{ listStyle: "none", padding: 0, margin: 0, overflow: "hidden" }}>
        {lessons.map((lesson, i) => (
          <li key={lesson.occurrenceKey} style={{ borderTop: i > 0 ? "1px solid var(--border)" : "none" }}>
            <Link
              href={`/coach/aula?lesson=${lesson.id}&date=${encodeURIComponent(lesson.occurrenceDate)}`}
              style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 48, padding: "8px 14px", textDecoration: "none", color: "inherit" }}
            >
              <span style={{ width: 92, flexShrink: 0, fontSize: 14, fontVariantNumeric: "tabular-nums", color: "var(--text-secondary)" }}>
                {lesson.startTime}–{lesson.endTime}
              </span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: "var(--text-primary)" }}>
                {lessonModalityLabel(lesson.modality)}
                {(lesson as { athletesOnly?: boolean }).athletesOnly && (
                  <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 500, padding: "2px 6px", borderRadius: 4, backgroundColor: "#7c2d12", color: "#fff" }}>
                    Só atletas
                  </span>
                )}
              </span>
              <span style={{ flexShrink: 0, fontSize: 13, color: "var(--primary-text)" }}>{t("presencesLink")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div style={{ maxWidth: "min(600px, 100%)" }}>
      <div style={{ marginBottom: "clamp(20px, 5vw, 24px)" }}>
        <Link
          href="/coach"
          style={{
            color: "var(--text-secondary)",
            fontSize: "clamp(15px, 3.8vw, 17px)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          ← {t("back")}
        </Link>
      </div>
      <h1 style={{ margin: "0 0 clamp(16px, 4vw, 20px) 0", fontSize: "clamp(20px, 5vw, 24px)", fontWeight: 600, color: "var(--text-primary)" }}>
        {t("navAgenda")}
      </h1>
      {!coachId && (
        <p style={{ margin: "0 0 clamp(16px, 4vw, 20px) 0", fontSize: "clamp(14px, 3.5vw, 16px)", color: "var(--text-secondary)" }}>
          {t("agendaAdminHint")}
        </p>
      )}
      {showAllSchoolHint && (
        <p style={{ margin: "0 0 clamp(12px, 3vw, 16px) 0", fontSize: "clamp(13px, 3.2vw, 15px)", color: "var(--text-secondary)" }}>
          {t("agendaNoAssignedHint")}
        </p>
      )}
      {coachesForFilter.length > 1 && (
        <div style={{ marginBottom: "clamp(16px, 4vw, 20px)", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: "clamp(13px, 3.2vw, 15px)", color: "var(--text-secondary)" }}>
            {t("agendaFilterByCoach")}:
          </span>
          <Link
            href="/coach/agenda"
            className="btn"
            style={{
              textDecoration: "none",
              backgroundColor: !filterCoachId ? "var(--primary)" : "var(--bg-secondary)",
              color: !filterCoachId ? "#fff" : "var(--text-primary)",
              fontSize: "clamp(13px, 3.2vw, 15px)",
              padding: "6px 12px",
            }}
          >
            {t("agendaFilterAll")}
          </Link>
          {coachesForFilter.map((c) => (
            <Link
              key={c.id}
              href={`/coach/agenda?coach=${c.id}`}
              className="btn"
              style={{
                textDecoration: "none",
                backgroundColor: filterCoachId === c.id ? "var(--primary)" : "var(--bg-secondary)",
                color: filterCoachId === c.id ? "#fff" : "var(--text-primary)",
                fontSize: "clamp(13px, 3.2vw, 15px)",
                padding: "6px 12px",
              }}
            >
              {c.name}
            </Link>
          ))}
        </div>
      )}
      {list.length === 0 ? (
        <p style={{ color: "var(--text-secondary)", fontSize: "clamp(15px, 3.8vw, 17px)" }}>
          {t("noLessons28Days")}
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {(thisWeek.length > 0 ? thisWeek : later).map(renderDay)}
          {thisWeek.length > 0 && later.length > 0 && (
            <details>
              <summary style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center", fontSize: 14, fontWeight: 700, color: "var(--primary-text)" }}>
                {locale === "en" ? "Show the next 3 weeks" : "Mostrar as 3 semanas seguintes"}
              </summary>
              <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 8 }}>{later.map(renderDay)}</div>
            </details>
          )}
        </div>
      )}
      {!schoolAssistant && (
        <p style={{ margin: "clamp(16px, 4vw, 20px) 0 0", fontSize: "clamp(14px, 3.5vw, 16px)" }}>
          <Link href="/coach/presenca" style={{ color: "var(--primary-text)", textDecoration: "none" }}>
            {locale === "en" ? "Attendance history →" : "Histórico de presenças →"}
          </Link>
        </p>
      )}
      {list.length > 0 && (
        <p style={{ marginTop: "clamp(16px, 4vw, 20px)", fontSize: "clamp(14px, 3.5vw, 16px)", color: "var(--text-secondary)" }}>
          <Link href="/coach/aula/qr" style={{ color: "var(--primary-text)", textDecoration: "none" }}>
            {t("viewQrForCheckIn")}
          </Link>
        </p>
      )}
    </div>
  );
}
