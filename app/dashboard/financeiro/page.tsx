import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";
import { getTranslations } from "@/lib/i18n";
import { StudentOnboardingFeesNotice } from "@/components/StudentOnboardingFeesNotice";
import { getStudentOnboardingFeesState } from "@/lib/student-onboarding-fees";
import { SchoolPaymentPendingModal } from "./SchoolPaymentPendingModal";
import { StudentCouponSection } from "@/components/payments/StudentCouponSection";
import { SchoolTransferPaymentCard } from "@/components/payments/SchoolTransferPaymentCard";
import { loadEnrollmentSchoolDetails } from "@/lib/school-payment-methods";
import { studentPaymentReference } from "@/lib/revolut/match";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getFamilyContext } from "@/lib/family-context";
import { resolveFamilyGroupTitularSuggestedAmount } from "@/lib/family-tuition";
import { studentHasPaymentUnlock } from "@/lib/family-payment-gate";
import { syncPendingInsuranceAmounts } from "@/lib/sync-pending-insurance-amount";
import { getPlanAccess } from "@/lib/plan-access";
import { getMonthlyCheckInLimit } from "@/lib/monthly-checkin-limit";
import { lessonModalityLabel } from "@/lib/lesson-utils";
import { currentReferenceMonthLisbon } from "@/lib/lisbon-payment-dates";
import { hasPendingFamilyGroupRequest } from "@/lib/tuition-checkout/service";
import { PlanSummaryCard, type PlanSummary } from "./PlanSummaryCard";
import { AutoPaySection } from "@/components/autopay/AutoPaySection";
import { StudentLatePaymentsSection, StudentLoyaltySection, StudentLoyaltyShortcut } from "@/components/payments/StudentLoyaltyAndLate";

export const dynamic = "force-dynamic";

function formatRefMonth(ref: string, locale: string): string {
  const [y, m] = ref.split("-");
  const month = parseInt(m, 10);
  const date = new Date(parseInt(y, 10), month - 1, 1);
  return date.toLocaleDateString(locale === "en" ? "en-GB" : "pt-PT", { month: "long", year: "numeric" });
}

export default async function DashboardFinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<{ pagamento_escola?: string; inscricao?: string; autopay?: string; pago?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();
  const studentId = await getCurrentStudentId();
  const locale = await getLocaleFromCookies();
  const t = getTranslations(locale as "pt" | "en");

  let plan: { name: string; price_monthly: number } | null = null;
  let payments: {
    id: string;
    referenceMonth: string | null;
    referenceYear: string | null;
    paymentType: string;
    amount: number;
    status: string;
    createdAt: string;
  }[] = [];
  let awaitingSchoolPayment = false;
  let pendingIndividualFees = false;
  let familyRole: "TITULAR" | "MEMBER" | null = null;
  let familyRequestPending = false;
  const autoPaidIds = new Set<string>();
  let onboardingFees = null;
  let planSummary: PlanSummary | null = null;

  if (studentId) {
    const [{ data: student }, { data: membershipAgreement }] = await Promise.all([
      supabase.from("Student").select("planId, adminGrantedFullAccess").eq("id", studentId).single(),
      supabase.from("StudentMembershipAgreement").select("agreementSignedAt").eq("studentId", studentId).maybeSingle(),
    ]);
    const adminFree = Boolean((student as { adminGrantedFullAccess?: boolean } | null)?.adminGrantedFullAccess);
    const agreementSignedAt =
      (membershipAgreement as { agreementSignedAt?: string | null } | null)?.agreementSignedAt ?? null;
    const hasPaymentUnlock = await studentHasPaymentUnlock(supabase, studentId, adminFree, agreementSignedAt);

    if (student?.planId) {
      const { data: planRow } = await supabase
        .from("Plan")
        .select("name, priceMonthly")
        .eq("id", student.planId)
        .eq("isActive", true)
        .single();
      if (planRow) {
        plan = { name: planRow.name, price_monthly: Number(planRow.priceMonthly) };
      }

      const familyCtx = await getFamilyContext(supabase, studentId);
      if (familyCtx) {
        familyRole = familyCtx.role;
        if (familyCtx.isTitular) {
          const amount = await resolveFamilyGroupTitularSuggestedAmount(supabase, familyCtx.group.id);
          plan = { name: planRow?.name ?? "Plano Família", price_monthly: amount };
        }
      }
    }

    if (!familyRole) familyRequestPending = await hasPendingFamilyGroupRequest(getAdminClientOrNull().client ?? supabase, studentId);
    onboardingFees = await getStudentOnboardingFeesState(supabase, studentId);
    await syncPendingInsuranceAmounts(supabase, { studentId });

    const { data: paymentRowsAfterSync } = await supabase
      .from("Payment")
      .select("id, amount, status, referenceMonth, referenceYear, paymentType, createdAt")
      .eq("studentId", studentId)
      .order("createdAt", { ascending: false })
      .limit(24);
    payments = (paymentRowsAfterSync ?? []).map((p) => ({
      id: p.id,
      referenceMonth: (p.referenceMonth as string | null) ?? null,
      referenceYear: ((p as { referenceYear?: string | null }).referenceYear as string | null) ?? null,
      paymentType: String((p as { paymentType?: string }).paymentType ?? "TUITION"),
      amount: Number(p.amount),
      status: p.status,
      createdAt: String(p.createdAt),
    }));
    // Mensalidades pagas pelo pagamento automático (coluna nova: ignora o erro se a migração ainda não existir).
    if (payments.length) {
      const { data: autoRows, error: autoErr } = await (getAdminClientOrNull().client ?? supabase)
        .from("Payment")
        .select("id")
        .in("id", payments.map((p) => p.id))
        .not("revolutOrderId", "is", null);
      if (!autoErr) for (const r of (autoRows ?? []) as { id: string }[]) autoPaidIds.add(r.id);
    }

    const hasPendingPayments = payments.length > 0 && !payments.some((p) => p.status === "PAID");
    pendingIndividualFees = hasPendingPayments;
    awaitingSchoolPayment = hasPendingPayments && !hasPaymentUnlock;

    if (plan) {
      const access = await getPlanAccess(supabase, studentId);
      const monthly = access.hasCheckIn
        ? await getMonthlyCheckInLimit(supabase, studentId, access.maxCheckInsPerMonth, currentReferenceMonthLisbon(new Date()))
        : { limit: null, used: 0, remaining: null };
      const tuition = payments.find((p) => p.paymentType === "TUITION");
      const pt = locale !== "en";
      planSummary = {
        name: plan.name,
        priceLabel: familyRole === "MEMBER" ? null : `€${plan.price_monthly.toFixed(0)}${t("perMonth")}`,
        note: familyRole === "MEMBER" ? t("financeFamilyMemberPlanLine") : null,
        modalities: access.allowedModalities.map((m) => lessonModalityLabel(m)),
        checkIns: {
          enabled: access.hasCheckIn,
          used: monthly.used,
          limit: monthly.limit,
          perDayLimit: access.maxCheckInsPerDay,
        },
        includes: {
          digital: access.hasDigitalAccess,
          performance: access.hasPerformanceTracking,
          benefits: access.hasExclusiveBenefits,
        },
        payment: !tuition
          ? { tone: "none", label: pt ? "Sem mensalidades" : "No payments yet" }
          : tuition.status === "PAID"
            ? { tone: "ok", label: pt ? "Mensalidade em dia" : "Up to date" }
            : { tone: "pending", label: pt ? "Mensalidade por pagar" : "Payment due" },
      };
    }
  }

  const loc = locale === "en" ? "en" : "pt";
  const modalFees = {
    tuition: plan?.price_monthly ?? 0,
    enrollment: onboardingFees?.enrollmentAmount ?? 0,
    insurance: onboardingFees?.insuranceAmount ?? 0,
    showEnrollment: onboardingFees?.showEnrollment ?? false,
    showInsurance: onboardingFees?.showInsurance ?? false,
  };

  // Referência fixa do aluno para o descritivo (confirmação automática das transferências Revolut).
  const { data: codeRow } = studentId
    ? await (getAdminClientOrNull().client ?? supabase).from("Student").select("paymentCode").eq("id", studentId).maybeSingle()
    : { data: null };
  const paymentReference = studentPaymentReference((codeRow as { paymentCode?: number | null } | null)?.paymentCode ?? null);
  const school = await loadEnrollmentSchoolDetails(studentId);
  // Títulos de sempre quando a escola tem os dois meios; senão, um título que não promete o que ela não tem.
  const transferAndCash = Boolean(school.payment.transfer && school.payment.cash);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <Suspense fallback={null}>
        <SchoolPaymentPendingModal
          showGate={awaitingSchoolPayment && sp.pago !== "1"}
          planName={plan?.name ?? "—"}
          fees={modalFees}
          locale={loc}
          title={t("schoolPaymentGateTitle")}
          body={t("schoolPaymentGateBody")}
          dismissLabel={t("schoolPaymentGateDismiss")}
          totalLabel={t("choosePlanModalTotal")}
          tuitionLabel={t("choosePlanModalTuition")}
          enrollmentLabel={t("choosePlanModalEnrollment")}
          insuranceLabel={t("choosePlanModalInsurance")}
        />
      </Suspense>
      <header>
        <h1 className="text-xl font-bold text-text-primary">{locale === "en" ? "Plan & payments" : "Plano e pagamentos"}</h1>
        <p className="text-sm text-text-secondary mt-1">
          Plano, pagamentos e comprovativos. Para alterar dados de pagamento, contacta a secretaria.
        </p>
      </header>

      {awaitingSchoolPayment && sp.pago !== "1" && (
        <div
          role="status"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-text-primary"
        >
          {t("schoolPaymentGateBanner")}
        </div>
      )}

      {familyRequestPending && (
        <div
          role="status"
          className="rounded-2xl border border-[var(--border)] bg-[var(--bg-secondary)] p-4 text-sm text-text-primary"
        >
          {locale === "en"
            ? "Your monthly fee is waiting for your family group: once the school creates it, the account holder pays it. Enrolment and insurance are still yours."
            : "A tua mensalidade está a aguardar o grupo familiar: quando a secretaria o criar, passa a ser paga pelo titular. A inscrição e o seguro continuam a ser teus."}
        </div>
      )}

      {!awaitingSchoolPayment && familyRole === "MEMBER" && pendingIndividualFees && (
        <div
          role="status"
          className="rounded-2xl border border-[var(--border)] bg-[var(--bg-secondary)] p-4 text-sm text-text-primary"
        >
          {t("schoolPaymentFamilyMemberFeesBanner")}
        </div>
      )}

      {onboardingFees && (onboardingFees.showEnrollment || onboardingFees.showInsurance) && (
        <StudentOnboardingFeesNotice
          enrollmentAmount={onboardingFees.enrollmentAmount}
          insuranceAmount={onboardingFees.insuranceAmount}
          showEnrollment={onboardingFees.showEnrollment}
          showInsurance={onboardingFees.showInsurance}
          locale={locale === "en" ? "en" : "pt"}
          isFamilyMember={familyRole === "MEMBER"}
        />
      )}

      {/* O meu plano */}
      {planSummary ? (
        <>
          <PlanSummaryCard plan={planSummary} locale={loc} />
          {studentId ? <StudentLoyaltyShortcut studentId={studentId} /> : null}
        </>
      ) : (
        <section className="rounded-2xl bg-bg-secondary border border-border p-4 sm:p-5 shadow-md">
          <h2 className="text-base font-bold text-text-primary mb-3">{t("financePlanSection")}</h2>
          <p className="text-text-secondary text-sm">{t("noPlanAssigned")}</p>
          <Link href="/escolher-plano" className="inline-block mt-3 text-sm font-medium text-primary no-underline hover:underline">
            {locale === "en" ? "Choose a plan →" : "Escolher plano →"}
          </Link>
        </section>
      )}

      {/* Pagamentos em atraso → pagar já com Revolut */}
      {studentId ? <StudentCouponSection studentId={studentId} /> : null}
      {studentId ? <StudentLatePaymentsSection studentId={studentId} justPaid={sp.pago === "1"} /> : null}
      {/* Fidelização (6 meses com desconto) */}
      {studentId ? <StudentLoyaltySection studentId={studentId} /> : null}
      {/* Pagamento automático (Subscrições Revolut) */}
      {studentId ? <AutoPaySection studentId={studentId} justReturned={sp.autopay === "1"} /> : null}
      {/* Pagamento por transferência / espécie */}
      {studentId ? (
        <section className="rounded-2xl bg-bg-secondary border border-border p-4 sm:p-5 shadow-md space-y-4">
          <h2 className="text-base font-bold text-text-primary">
            {transferAndCash
              ? locale === "en" ? "Pay by transfer or cash" : "Pagamento por transferência ou espécie"
              : locale === "en" ? "How to pay your school" : "Como pagar à tua escola"}
          </h2>
          {transferAndCash ? (
            <p className="text-sm text-text-secondary">
              {locale === "en"
                ? "Prefer to pay each month yourself? Pay at the school office or by bank transfer using the details below."
                : "Preferes pagar tu todos os meses? Paga na secretaria ou por transferência bancária com os dados abaixo."}
            </p>
          ) : null}
          <SchoolTransferPaymentCard school={school} locale={locale === "en" ? "en" : "pt"} paymentReference={paymentReference} />
        </section>
      ) : null}
      {/* Forma de pagamento e comprovante (informação) */}
      <section className="rounded-2xl bg-bg-secondary border border-border p-4 sm:p-5 shadow-md space-y-4">
        <h2 className="text-base font-bold text-text-primary">{t("paymentProofLabel")}</h2>
        <p className="text-sm text-text-secondary">{t("contactSecretaryPaymentInfo")}</p>
        <div>
          <Link
            href="/dashboard/documentos-adesao"
            className="btn btn-secondary inline-flex"
            style={{ textDecoration: "none", fontSize: 14 }}
          >
            {locale === "en" ? "Membership documents" : "Documentos de adesão"}
          </Link>
          <p className="text-xs text-text-secondary mt-2">
            {locale === "en"
              ? "View or download your enrollment form and membership contract."
              : "Consulta ou descarrega o comprovativo e o contrato de sócio."}
          </p>
        </div>
      </section>

      {/* Últimos pagamentos */}
      <section className="rounded-2xl bg-bg-secondary border border-border p-4 sm:p-5 shadow-md">
        <h2 className="text-base font-bold text-text-primary mb-4">{t("lastPaymentsLabel")}</h2>
        {payments.length === 0 ? (
          <p className="text-sm text-text-secondary">{t("noPaymentsYet")}</p>
        ) : (
          <ul className="space-y-3">
            {payments.map((p) => {
              const label =
                p.paymentType === "ENROLLMENT"
                  ? locale === "en"
                    ? "Enrollment fee"
                    : "Matrícula"
                  : p.paymentType === "LOYALTY_EXIT"
                    ? locale === "en"
                      ? "Loyalty early exit"
                      : "Saída da fidelização"
                  : p.paymentType === "INSURANCE"
                    ? `${locale === "en" ? "Insurance" : "Seguro"} ${p.referenceYear ?? ""}`
                    : p.referenceMonth
                      ? formatRefMonth(p.referenceMonth, locale)
                      : "—";
              return (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-border last:border-0"
              >
                <span className="text-text-primary font-medium">
                  <span className="capitalize">{label}</span>
                  {autoPaidIds.has(p.id) ? <span className="text-text-secondary font-normal text-xs"> · ⚡ {locale === "en" ? "charged automatically" : "cobrado automaticamente"}</span> : null}
                </span>
                <span className="text-text-primary">€{p.amount.toFixed(2)}</span>
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded ${
                    p.status === "PAID"
                      ? "bg-green-500/20 text-green-700 dark:text-green-400"
                      : "bg-amber-500/20 text-amber-700 dark:text-amber-400"
                  }`}
                >
                  {p.status === "PAID" ? t("paymentPaid") : t("paymentLate")}
                </span>
              </li>
            );
            })}
          </ul>
        )}
      </section>

      <p className="text-xs text-text-secondary">
        {!awaitingSchoolPayment && (
          <Link href="/dashboard" className="underline hover:no-underline">
            ← {locale === "en" ? "Back to home" : "Voltar ao início"}
          </Link>
        )}
      </p>
    </div>
  );
}
