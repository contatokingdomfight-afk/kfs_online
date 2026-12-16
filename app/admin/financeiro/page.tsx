import { getSchoolScope, scopedSchoolIds, filterSchools } from "@/lib/school-scope";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { currentReferenceMonthLisbon } from "@/lib/lisbon-payment-dates";
import { getFinanceiroOverview } from "@/lib/admin-finance-overview";
import { MonthSelector } from "./_components/MonthSelector";
import { PorReceberList } from "./_components/PorReceberList";
import { loadPorReceberItems } from "@/lib/finance/por-receber";
import { FindStudentToPay } from "./_components/FindStudentToPay";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ month?: string }>;

const eur = (n: number) => n.toLocaleString("pt-PT", { style: "currency", currency: "EUR" });


/** Receber: o que falta cobrar (mensalidades do mês, atrasos, seguros e matrículas) com registo num toque. */
export default async function AdminFinanceiroReceberPage({ searchParams }: { searchParams: SearchParams }) {
  const dbUser = await getCurrentDbUser();
  const schoolIds = scopedSchoolIds(await getSchoolScope());
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");

  const params = await searchParams;
  const currentMonth = currentReferenceMonthLisbon(new Date());
  const referenceMonth = params.month && /^\d{4}-\d{2}$/.test(params.month) ? params.month : currentMonth;

  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const supabase = result.client;

  const [overview, items, autoPay] = await Promise.all([
    getFinanceiroOverview(supabase, referenceMonth, schoolIds),
    loadPorReceberItems(supabase, referenceMonth, schoolIds, { includePreviousMonthMissing: true }),
    filterSchools(supabase.from("AutoPay").select("state, amount"), schoolIds).in("state", ["ACTIVE", "OVERDUE"]),
  ]);
  // Pagamento automático (Subscrições Revolut): ficam pagas sozinhas no dia de cobrança.
  const autoRows = autoPay.error ? [] : ((autoPay.data ?? []) as { state: string; amount: number | string }[]);
  const autoActive = autoRows.filter((r) => r.state === "ACTIVE");
  const autoOverdue = autoRows.filter((r) => r.state === "OVERDUE").length;
  const autoMonthly = autoActive.reduce((t, r) => t + Number(r.amount), 0);
  const lateTotal = items.filter((i) => i.group === "older").reduce((a, i) => a + i.amount, 0);

  const toReceive = items.reduce((a, i) => a + i.amount, 0);
  const periodRaw = new Date(referenceMonth + "-15T12:00:00Z").toLocaleDateString("pt-PT", { month: "long", year: "numeric" });
  const periodLabel = periodRaw.charAt(0).toUpperCase() + periodRaw.slice(1);

  const kpi = (label: string, value: string, color?: string) => (
    <div className="card" style={{ padding: 14, background: "var(--bg)" }}>
      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: "clamp(20px, 4vw, 24px)", fontWeight: 700, color: color ?? "var(--text-primary)" }}>{value}</div>
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 12px" }}>
        <h2 style={{ margin: 0, fontSize: "clamp(17px, 4.2vw, 19px)", fontWeight: 600 }}>{periodLabel}</h2>
        <Suspense fallback={null}>
          <MonthSelector currentMonth={referenceMonth} label="Mês" />
        </Suspense>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12 }}>
        {kpi("Por receber", eur(toReceive))}
        {kpi("Em atraso (meses anteriores)", eur(lateTotal), lateTotal > 0 ? "var(--danger)" : undefined)}
        {kpi("Recebido no mês", eur(overview.revenueCurrentMonth), "var(--success)")}
      </div>

      {autoActive.length || autoOverdue ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", alignItems: "center", padding: "10px 14px", borderRadius: 12, border: "1px solid var(--border)", background: "var(--bg-secondary)", fontSize: 13.5 }}>
          <strong>⚡ {autoActive.length} em pagamento automático</strong>
          <span style={{ color: "var(--text-secondary)" }}>{eur(autoMonthly)}/mês cobrados sozinhos — ficam pagos no dia de cobrança</span>
          {autoOverdue ? <strong style={{ color: "var(--danger)" }}>{autoOverdue} cobrança{autoOverdue === 1 ? "" : "s"} falhada{autoOverdue === 1 ? "" : "s"}</strong> : null}
        </div>
      ) : null}

      <section className="card" style={{ padding: "clamp(16px, 4vw, 22px)", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, flex: "1 1 200px" }}>
            Por receber <span style={{ color: "var(--text-secondary)", fontWeight: 500 }}>({items.length})</span>
          </h3>
          <FindStudentToPay referenceMonth={referenceMonth} />
        </div>
        <PorReceberList items={items} groupTitles={{ older: "Em atraso", month: "Mensalidades deste mês" }} />
        <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)" }}>
          «Recebido» regista o valor indicado com a forma de pagamento escolhida (nas encomendas, confirma o pagamento como em Loja → Encomendas). Para outro valor, usa «Outro valor»; para vários meses de uma vez, «Vários meses».
        </p>
      </section>
    </div>
  );
}
