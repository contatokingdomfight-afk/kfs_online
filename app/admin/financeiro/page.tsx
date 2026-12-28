import { getSchoolScope, scopedSchoolIds, filterSchools, hasNoSchool } from "@/lib/school-scope";
import { formatEur } from "@/lib/finance/format";
import { monthLabelPt } from "@/lib/admin-student-ficha";
import { countPendingRevolutFees } from "@/lib/revolut/fees";
import { getTreasuryBalances } from "@/lib/cash-balance";
import { loadCoachPayouts } from "./coaches/CoachPayoutsSection";
import { FinanceKpi, FinanceKpis } from "./_components/FinanceUi";
import { FinanceAlerts, type FinanceAlert } from "./_components/FinanceAlerts";
import { redirect } from "next/navigation";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { currentReferenceMonthLisbon } from "@/lib/lisbon-payment-dates";
import { getFinanceiroOverview } from "@/lib/admin-finance-overview";
import { PorReceberList } from "./_components/PorReceberList";
import { loadPorReceberItems } from "@/lib/finance/por-receber";
import { FindStudentToPay } from "./_components/FindStudentToPay";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ month?: string }>;

const eur = formatEur;


/** Receber: o que falta cobrar (mensalidades do mês, atrasos, seguros e matrículas) com registo num toque. */
export default async function AdminFinanceiroReceberPage({ searchParams }: { searchParams: SearchParams }) {
  const dbUser = await getCurrentDbUser();
  const scope = await getSchoolScope();
  const schoolIds = scopedSchoolIds(scope);
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");

  const params = await searchParams;
  const currentMonth = currentReferenceMonthLisbon(new Date());
  const referenceMonth = params.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) && params.month <= currentMonth ? params.month : currentMonth;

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
  // Em atraso = já passou o dia de pagamento do aluno (deste mês ou de meses anteriores), a mesma regra de «Hoje»: sem inativos nem pausas.
  for (const i of items) if (i.kind === "TUITION" && i.dueDate) i.group = i.overdue ? "older" : "month";
  items.sort((a, b) => Number(b.group === "older") - Number(a.group === "older"));
  const lateItems = items.filter((i) => i.group === "older");
  const lateTotal = lateItems.reduce((a, i) => a + i.amount, 0);
  const lateStudents = new Set(lateItems.map((i) => i.studentId)).size;
  const notGenerated = lateItems.filter((i) => !i.paymentId).reduce((a, i) => a + i.amount, 0);

  const toReceive = items.reduce((a, i) => a + i.amount, 0);
  const alerts = await loadAlerts(supabase, scope, schoolIds, currentMonth);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

      <FinanceAlerts alerts={alerts} />
      <FinanceKpis>
        <FinanceKpi label="Por receber" value={eur(toReceive)} sub={`${items.length} ${items.length === 1 ? "pagamento" : "pagamentos"}`} />
        <FinanceKpi label="Em atraso" value={eur(lateTotal)} sub={`${lateStudents} ${lateStudents === 1 ? "aluno" : "alunos"}${notGenerated > 0 ? ` · ${eur(notGenerated)} ainda sem cobrança criada` : " · já passou o dia de pagamento"}`} dot="neg" valueTone={lateTotal > 0 ? "neg" : undefined} />
        <FinanceKpi label={`Recebido em ${monthLabelPt(referenceMonth)}`} value={eur(overview.revenueCurrentMonth)} sub="mensalidades, seguros, matrículas e loja" dot="pos" valueTone="pos" />
      </FinanceKpis>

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
        <PorReceberList items={items} groupTitles={{ older: "Em atraso", month: "Outras mensalidades (no prazo, em pausa ou de inativos)" }} emptyText="🥋 Tudo em dia ✓ — ninguém deve nada. Bom treino!" />
        <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)" }}>
          «Recebido» regista o valor indicado com a forma de pagamento escolhida (nas encomendas, confirma o pagamento como em Loja → Encomendas). Para outro valor, usa «Outro valor»; para vários meses de uma vez, «Vários meses».
        </p>
      </section>
    </div>
  );
}

/** Avisos do topo: só aparecem quando há algo a tratar; cada um leva ao sítio certo. */
async function loadAlerts(
  supabase: Parameters<typeof getFinanceiroOverview>[0],
  scope: Awaited<ReturnType<typeof getSchoolScope>>,
  schoolIds: string[] | null,
  currentMonth: string
): Promise<FinanceAlert[]> {
  if (hasNoSchool(scope)) return [];
  const [y, m] = currentMonth.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 15));
  const lastClosed = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}`;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
  const day = Number(today.slice(8, 10));

  const [coaches, pendingFees, lastRec, treasury] = await Promise.all([
    loadCoachPayouts(supabase, scope, lastClosed, 0, today).catch(() => null),
    countPendingRevolutFees(supabase, schoolIds).catch(() => 0),
    filterSchools(supabase.from("BankReconciliation").select("createdAt"), schoolIds).order("createdAt", { ascending: false }).limit(1).maybeSingle(),
    getTreasuryBalances(supabase, currentMonth, schoolIds),
  ]);

  const out: FinanceAlert[] = [];
  if (coaches && coaches.totals.pendingCount > 0) {
    const n = coaches.totals.pendingCount;
    out.push({
      tone: day > 10 ? "red" : "warn",
      icon: "👥",
      title: `${n} ${n === 1 ? "professor" : "professores"} por pagar`,
      detail: `${monthLabelPt(lastClosed)} · ${day > 10 ? "o prazo (dia 10) já passou" : "prazo dia 10"} · ${formatEur(coaches.totals.toPay)}`,
      href: "/admin/financeiro/pagar",
      cta: "Pagar",
    });
  }
  // Sem tabela (migração por aplicar) não há aviso.
  if (!lastRec.error) {
    const at = (lastRec.data?.createdAt as string | undefined) ?? null;
    const days = at ? Math.floor((Date.now() - Date.parse(at)) / 86_400_000) : null;
    if (days === null || days >= 14) {
      out.push({
        tone: "warn",
        icon: "🏦",
        title: days === null ? "Banco ainda não acertado na plataforma" : `Banco não acertado há ${days} dias`,
        detail: `a plataforma diz ${formatEur(treasury.caixaBankTotal)} na conta · confirma com a Revolut`,
        href: "/admin/financeiro/extrato",
        cta: "Acertar",
      });
    }
  }
  if (pendingFees > 0) {
    out.push({
      tone: "info",
      icon: "⏳",
      title: `${pendingFees} ${pendingFees === 1 ? "taxa" : "taxas"} da Revolut à espera`,
      detail: "a Revolut ainda não liquidou esses pagamentos online",
      href: "/admin/financeiro/extrato",
      cta: "Ver",
    });
  }
  if (treasury.physicalCashOnHand >= 300) {
    out.push({
      tone: "info",
      icon: "💶",
      title: `${formatEur(treasury.physicalCashOnHand)} em espécie na secretaria`,
      detail: "vale a pena depositar na conta",
      href: "/admin/financeiro/movimentos",
      cta: "Depositar",
    });
  }
  return out;
}
