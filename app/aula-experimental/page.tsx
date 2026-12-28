import type { Metadata } from "next";
import Link from "next/link";
import { publicPageMetadata } from "@/lib/seo/public-metadata";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";
import { formatLessonDate } from "@/lib/lesson-utils";
import { getCachedModalityRefs } from "@/lib/cached-reference-data";
import {
  expandLessonsForDateRange,
  fetchLessonCancellations,
  rowsToLessonDefinitions,
} from "@/lib/lesson-occurrences";
import { FormularioExperimental } from "./FormularioExperimental";
import { isTrialBookingBlockedDate } from "@/lib/trial-booking-rules";
import { getDefaultOnboardingSchoolId, sortSchoolsForOnboarding } from "@/lib/onboarding-default-school";
import { SCHOOL_PUBLIC_CONTACT } from "@/lib/school-contact";
import { SEDE_SCHOOL_ID } from "@/lib/school-payment-rules";
import { loadPublicPlans } from "@/lib/public-plans";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";
import { getTranslations } from "@/lib/i18n";
import { MetaPixelTrackEvent } from "@/components/MetaPixelTrackEvent";

export const metadata: Metadata = publicPageMetadata({
  title: "Aula experimental | Kingdom Fight School",
  description:
    "Marca a tua aula experimental de Muay Thai, Jiu-Jitsu ou Kids na Kingdom Fight School, em Algueirão-Mem Martins, Sintra. Escolhe o dia e a hora online.",
  path: "/aula-experimental",
});

type SearchParams = Promise<{ sucesso?: string; data?: string; hora?: string; ref?: string; plano?: string; planoNome?: string; escola?: string; modalidade?: string }>;

/** «Jiu-Jitsu», «jiu_jitsu», «BJJ» → «jiujitsu» / «bjj»: compara códigos e nomes sem acentos nem separadores. */
function normalizeModalityKey(v: string): string {
  return v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function ymdToPtDate(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  if (!y || !m || !d) return ymd;
  return `${d}/${m}/${y}`;
}

function buildTrialWhatsAppUrl(phone: string, data?: string, hora?: string, plano?: string): string {
  const digits = phone.replace(/\D/g, "");
  const quando = data && hora ? `no dia ${ymdToPtDate(data)} às ${hora} horas` : "";
  const planoTxt = plano ? ` (interesse no plano ${plano})` : "";
  const message = `Olá! Gostaria de confirmar a minha aula experimental${quando ? " " + quando : ""}!${planoTxt}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

/** Slot com ocorrência concreta (recorrentes incluídos). */
export type LessonSlot = { id: string; occurrenceDate: string; label: string; startTime: string; endTime: string };

export default async function AulaExperimentalPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const locale = (await getLocaleFromCookies()) as "pt" | "en";
  const t = getTranslations(locale);
  const sucesso = params.sucesso === "1";

  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} backHref="/" backLabel="← Voltar à página inicial" />;
  const supabase = result.client;

  /** Link de indicação de amigos (`?ref=<studentId>`) — só aceite se corresponder a um aluno real. */
  const refCandidate = params.ref?.trim() || null;
  let referrerStudentId: string | null = null;
  if (refCandidate) {
    const { data: referrer } = await supabase.from("Student").select("id").eq("id", refCandidate).maybeSingle();
    referrerStudentId = referrer?.id ?? null;
  }
  const today = calendarDateLisbon(new Date());
  /** Hora actual em Lisboa (HH:MM) — esconde as aulas de hoje que já começaram. */
  const nowHm = new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit", hour12: false });
  const rangeEnd = addDaysYmd(today, 56);

  const [modalities, schoolsRes, lessonsRes, publicPlans] = await Promise.all([
    getCachedModalityRefs(supabase),
    supabase.from("School").select("id, name, slug, phone").eq("isActive", true).neq("id", "demo-school").order("name", { ascending: true }),
    supabase
      .from("Lesson")
      .select(
        "id, modality, date, weekday, startTime, endTime, schoolId, isOneOff, isOpenClass, offerTrialBooking, locationId, coachId, capacity, planningNotes"
      )
      .order("startTime", { ascending: true }),
    loadPublicPlans(),
  ]);

  const interestedPlanName = params.plano
    ? (publicPlans.find((p) => p.id === params.plano)?.name ?? null)
    : null;

  type PublicSchool = { id: string; name: string | null; slug: string | null; phone: string | null };
  const allSchools = sortSchoolsForOnboarding((schoolsRes.data ?? []) as PublicSchool[]);
  // Link do site de cada escola: /aula-experimental?escola=<nome curto ou id> → só essa escola, já escolhida.
  const wanted = params.escola?.trim().toLowerCase() || null;
  const linkedSchool = wanted ? allSchools.find((s) => s.slug === wanted || s.id === params.escola?.trim()) ?? null : null;
  const schools = linkedSchool ? [linkedSchool] : allSchools;
  const defaultSchoolId = linkedSchool?.id ?? getDefaultOnboardingSchoolId(schools);
  /**
   * WhatsApp de confirmação: o telefone da escola onde marcou. A Sede (e escolas sem telefone) usa o
   * contacto público de sempre — o School.phone da Sede não é o número do WhatsApp.
   */
  const phoneOf = (s: PublicSchool | null | undefined) =>
    s && s.id !== SEDE_SCHOOL_ID && (s.phone?.replace(/\D/g, "").length ?? 0) >= 9 ? (s.phone as string) : SCHOOL_PUBLIC_CONTACT.phone;
  const schoolPhones = Object.fromEntries(schools.map((s) => [s.id, phoneOf(s)]));
  const whatsappUrl = buildTrialWhatsAppUrl(phoneOf(linkedSchool), params.data, params.hora, params.planoNome);
  const lessonsRaw = lessonsRes.data ?? [];
  const schoolIds = new Set(schools.map((s) => s.id));
  const lessonsForActiveSchools = lessonsRaw.filter((row) => {
    const r = row as { schoolId?: string; offerTrialBooking?: boolean };
    const sid = r.schoolId;
    if (!sid || !schoolIds.has(sid)) return false;
    if (r.offerTrialBooking === false) return false;
    return true;
  });

  const lessonIds = lessonsForActiveSchools.map((l) => (l as { id: string }).id);
  const cancellations = await fetchLessonCancellations(supabase, lessonIds);

  const modalityOptions = (modalities ?? []).map((m) => ({ value: m.code, label: m.name }));
  // Link de anúncio: /aula-experimental?modalidade=jiu-jitsu (código ou nome) → abre já nessa modalidade.
  const wantedModality = params.modalidade?.trim() ? normalizeModalityKey(params.modalidade) : null;
  const initialModality = wantedModality
    ? (modalityOptions.find((m) => normalizeModalityKey(m.value) === wantedModality || normalizeModalityKey(m.label ?? "") === wantedModality)
        ?.value ?? null)
    : null;

  /** schoolId -> modality code -> slots */
  const lessonsBySchoolId: Record<string, Record<string, LessonSlot[]>> = {};
  for (const s of schools) {
    lessonsBySchoolId[s.id] = {};
    for (const m of modalityOptions) {
      lessonsBySchoolId[s.id][m.value] = [];
    }
  }

  for (const school of schools) {
    const defs = rowsToLessonDefinitions(
      lessonsForActiveSchools.filter((row) => (row as { schoolId?: string }).schoolId === school.id)
    );
    const expanded = expandLessonsForDateRange(defs, cancellations, today, rangeEnd);
    for (const occ of expanded) {
      if (occ.occurrenceDate === today && occ.startTime <= nowHm) continue;
      if (isTrialBookingBlockedDate(occ.occurrenceDate)) continue;
      const mod = occ.modality ?? "OTHER";
      if (!lessonsBySchoolId[school.id][mod]) lessonsBySchoolId[school.id][mod] = [];
      lessonsBySchoolId[school.id][mod].push({
        id: occ.id,
        occurrenceDate: occ.occurrenceDate,
        label: `${formatLessonDate(occ.occurrenceDate)} · ${occ.startTime}–${occ.endTime}`,
        startTime: occ.startTime,
        endTime: occ.endTime,
      });
    }
  }

  if (sucesso) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center p-6" style={{ backgroundColor: "var(--bg)" }}>
        <MetaPixelTrackEvent event="Lead" />
        <div className="container-mobile">
          <h1 className="text-mobile-lg font-semibold text-center mb-3" style={{ color: "var(--text-primary)" }}>
            {t("trialSuccessTitle")}
          </h1>
          <p className="text-mobile-base text-center mb-6" style={{ color: "var(--text-secondary)", lineHeight: 1.5 }}>
            {t("trialSuccessMessage")}
          </p>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary w-full"
            style={{ textAlign: "center", textDecoration: "none", display: "block", marginBottom: "12px" }}
          >
            {t("trialSuccessWhatsApp")}
          </a>
          <Link href="/" className="btn btn-secondary w-full" style={{ textAlign: "center", textDecoration: "none" }}>
            {t("trialSuccessBackHome")}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex flex-col items-center p-6" style={{ backgroundColor: "var(--bg)", paddingTop: "clamp(24px, 6vw, 48px)" }}>
      <div className="container-mobile">
        <Link
          href="/"
          style={{
            display: "inline-block",
            marginBottom: "clamp(16px, 4vw, 24px)",
            fontSize: "clamp(14px, 3.5vw, 16px)",
            color: "var(--text-secondary)",
            textDecoration: "none",
          }}
        >
          {t("trialPageBack")}
        </Link>
        <h1 className="text-mobile-lg font-semibold mb-2" style={{ color: "var(--text-primary)" }}>
          {t("trialPageTitle")}
        </h1>
        <p className="text-mobile-base mb-6" style={{ color: "var(--text-secondary)", lineHeight: 1.5 }}>
          {t("trialPageIntro")}
        </p>
        <FormularioExperimental
          locale={locale}
          schools={schools.map((s) => ({ id: s.id, name: s.name ?? "" }))}
          defaultSchoolId={defaultSchoolId}
          modalityOptions={modalityOptions}
          initialModality={initialModality}
          lessonsBySchoolId={lessonsBySchoolId}
          referrerStudentId={referrerStudentId}
          interestedPlanName={interestedPlanName}
          schoolPhone={SCHOOL_PUBLIC_CONTACT.phone}
          schoolPhones={schoolPhones}
        />
      </div>
    </main>
  );
}
