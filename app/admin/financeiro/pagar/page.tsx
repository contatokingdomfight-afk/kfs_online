import { getSchoolScope, hasNoSchool, scopedSchoolIds } from "@/lib/school-scope";
import { redirect } from "next/navigation";
import { formatInTimeZone } from "date-fns-tz";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { currentReferenceMonthLisbon, LISBON_TZ } from "@/lib/lisbon-payment-dates";
import { getFinanceiroOverview } from "@/lib/admin-finance-overview";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";
import { getTranslations } from "@/lib/i18n";
import { monthLabelPt } from "@/lib/admin-student-ficha";
import { FinanceiroModals } from "../_components/FinanceiroModals";
import { financeiroModalLabels } from "../_lib/modal-labels";
import { QuickExpensePanel, type ExpenseTemplate } from "../_components/QuickExpensePanel";
import { getTreasuryBalances } from "@/lib/cash-balance";
import { CoachPayoutsSection, loadCoachPayouts, ym } from "../coaches/CoachPayoutsSection";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ expenseError?: string; month?: string }>;

const eur = (n: number) => `${n.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "neg" }) {
  return (
    <div className="card" style={{ padding: "14px 16px", minWidth: 0 }}>
      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: "clamp(19px, 4.6vw, 23px)", fontWeight: 700, color: tone === "neg" ? "var(--danger)" : "var(--text-primary)" }}>{value}</div>
      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>{sub}</div>
    </div>
  );
}

function prevMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 15));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Pagar: professores do mês fechado + despesas (registo rápido, repetir fixas, lista). */
export default async function AdminFinanceiroPagarPage({ searchParams }: { searchParams: SearchParams }) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");
  const params = await searchParams;
  const scope = await getSchoolScope();
  if (hasNoSchool(scope)) redirect("/admin");

  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const supabase = result.client;

  const currentMonth = currentReferenceMonthLisbon(new Date());
  const schoolIds = scopedSchoolIds(scope);
  const now = new Date();
  const lastClosed = ym(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const coachMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? "") ? params.month! : lastClosed;
  const [locale, overview, treasury] = await Promise.all([
    getLocaleFromCookies() as Promise<"pt" | "en">,
    getFinanceiroOverview(supabase, currentMonth, schoolIds),
    getTreasuryBalances(supabase, currentMonth, schoolIds),
  ]);
  const t = getTranslations(locale);
  const todayYmd = formatInTimeZone(new Date(), LISBON_TZ, "yyyy-MM-dd");
  const coaches = await loadCoachPayouts(supabase, scope, coachMonth, treasury.physicalCashOnHand, todayYmd);
  // Taxas da Revolut entram sozinhas (uma por pagamento online): ficam fora da lista para não a encher; veem-se no Extrato.
  const expenses = overview.allExpenses.filter((e) => e.category !== "FEES");
  const feesThisMonth = overview.allExpenses.filter((e) => e.category === "FEES" && e.occurredOn.startsWith(currentMonth));
  const feesTotal = feesThisMonth.reduce((a, e) => a + e.amount, 0);

  // Recentes: últimas descrições distintas (para preencher num toque).
  const sorted = [...expenses].sort((a, b) => (b.occurredOn + b.createdAt).localeCompare(a.occurredOn + a.createdAt));
  const seen = new Set<string>();
  const recent: ExpenseTemplate[] = [];
  for (const e of sorted) {
    const k = e.description.trim().toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    recent.push({ description: e.description, amount: e.amount, category: e.category, kind: e.kind, paymentMethod: e.paymentMethod ?? "TRANSFER" });
    if (recent.length >= 6) break;
  }

  // Fixas do mês passado que ainda não foram lançadas este mês.
  const lastMonth = prevMonth(currentMonth);
  const thisMonthDescs = new Set(expenses.filter((e) => e.occurredOn.startsWith(currentMonth)).map((e) => e.description.trim().toLowerCase()));
  const fixedToRepeat: ExpenseTemplate[] = expenses
    .filter((e) => e.kind === "FIXED" && e.occurredOn.startsWith(lastMonth) && !thisMonthDescs.has(e.description.trim().toLowerCase()))
    .map((e) => ({ description: e.description, amount: e.amount, category: e.category, kind: e.kind, paymentMethod: e.paymentMethod ?? "TRANSFER" }));

  const monthTotal = overview.expensesCurrentMonth;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: 10 }}>
        <Kpi
          label={`Professores por pagar · ${monthLabelPt(coachMonth)}`}
          value={eur(coaches.totals.toPay)}
          sub={coaches.totals.pendingCount === 0 ? "Tudo pago" : `${coaches.totals.pendingCount} ${coaches.totals.pendingCount === 1 ? "professor" : "professores"}`}
        />
        <Kpi label={`Saídas de ${monthLabelPt(currentMonth)}`} value={eur(monthTotal)} sub="despesas e professores lançados" tone="neg" />
        <Kpi label="Em espécie (por depositar)" value={eur(treasury.physicalCashOnHand)} sub="na secretaria" />
      </div>
      <CoachPayoutsSection data={coaches} />
      <h2 style={{ margin: "8px 0 -6px", fontSize: 14, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-secondary)" }}>
        Despesas
      </h2>
      {feesThisMonth.length > 0 && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
          Taxas da Revolut em {monthLabelPt(currentMonth)}: <strong style={{ color: "var(--text-primary)" }}>{eur(feesTotal)}</strong> ({feesThisMonth.length}{" "}
          {feesThisMonth.length === 1 ? "pagamento" : "pagamentos"} online) — lançadas sozinhas, veem-se no Extrato.
        </p>
      )}
      <QuickExpensePanel
        defaultDate={todayYmd}
        recent={recent}
        fixedToRepeat={fixedToRepeat}
        lastMonthLabel={monthLabelPt(lastMonth)}
        monthLabel={monthLabelPt(currentMonth)}
        monthTotal={monthTotal}
      />
      <FinanceiroModals
        inlineSections={["expenses"]}
        buttons={[]}
        hideAddExpense
        referenceMonth={currentMonth}
        renewalsPending={[]}
        paymentRows={[]}
        expenses={expenses}
        expensesError={overview.expensesError}
        expenseErrorFromUrl={params.expenseError ?? null}
        defaultExpenseDate={todayYmd}
        revenue={{
          error: null,
          errorHint: "",
          modalTitle: "",
          sectionHint: "",
          sectionHintAria: "",
          tableFront: "",
          tableAmount: "",
          tableActions: "",
          noRows: "",
          totalLabel: "",
          addBlockTitle: "",
          formAmount: "",
          formDescription: "",
          formDate: "",
          formPaymentMethod: "",
          formSubmit: "",
          formSuccess: "",
          rows: [],
          total: 0,
        }}
        revenueErrorFromUrl={null}
        defaultManualRevenueDate={todayYmd}
        physicalCashOnHand={0}
        treasuryError={null}
        recentCashDeposits={[]}
        depositErrorFromUrl={null}
        defaultCashDepositDate={todayYmd}
        labels={financeiroModalLabels(t, locale, null)}
        locale={locale}
      />
    </div>
  );
}
