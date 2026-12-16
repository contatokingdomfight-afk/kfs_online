import { getSchoolScope, hasNoSchool, scopedSchoolIds } from "@/lib/school-scope";
import { loadPlanMargins, type PlanMarginRow } from "@/lib/finance/plan-margin";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { currentReferenceMonthLisbon } from "@/lib/lisbon-payment-dates";
import { getFinancialReportForMonth, getFinancialReportHistory } from "@/lib/admin-financial-report";
import { EXPENSE_CATEGORY_LABELS_PT } from "@/lib/retail/constants";
import { ExportCsvButton } from "@/components/admin/ExportCsvButton";
import { FinancialReportCharts } from "./FinancialReportCharts";
import { MonthSelector } from "../_components/MonthSelector";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ month?: string }>;

function formatMoney(n: number) {
  return n.toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
}

function revenueCategoryLabel(category: string): string {
  switch (category) {
    case "PLAN":
      return "Plano";
    case "PLAN_NONE":
      return "Mensalidade (sem plano)";
    case "DROP_IN":
      return "Aulas avulsas";
    case "COURSE":
      return "Curso";
    case "EVENT":
      return "Evento";
    case "MANUAL":
      return "Manual";
    case "MERCHANDISE":
      return "Loja";
    default:
      return category;
  }
}

export default async function AdminFinanceiroRelatorioPage({ searchParams }: { searchParams: SearchParams }) {
  const dbUser = await getCurrentDbUser();
  const scope = await getSchoolScope();
  const schoolIds = scopedSchoolIds(scope);
  const marginSchoolIds = hasNoSchool(scope) ? [] : (schoolIds ?? scope.schools.map((s) => s.id));
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");

  const params = await searchParams;
  const defaultMonth = currentReferenceMonthLisbon(new Date());
  const referenceMonth = params.month && /^\d{4}-\d{2}$/.test(params.month) ? params.month : defaultMonth;

  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const supabase = result.client;

  const [report, history, margins] = await Promise.all([
    getFinancialReportForMonth(supabase, referenceMonth, schoolIds),
    getFinancialReportHistory(supabase, 6, referenceMonth, schoolIds),
    loadPlanMargins(supabase, referenceMonth, marginSchoolIds),
  ]);

  const periodLabel = new Date(referenceMonth + "-15T12:00:00Z").toLocaleDateString("pt-PT", {
    month: "long",
    year: "numeric",
  });

  const csvRows = [
    ...report.revenueRows.map((r) => ({
      tipo: "Receita",
      categoria: revenueCategoryLabel(r.category),
      descricao: r.label || r.category,
      valor: r.amount.toFixed(2),
      data: referenceMonth,
    })),
    ...(report.revenueOnboarding > 0
      ? [{ tipo: "Receita", categoria: "Matrícula/Seguro", descricao: "Onboarding", valor: report.revenueOnboarding.toFixed(2), data: referenceMonth }]
      : []),
    ...report.expenses.map((e) => ({
      tipo: "Despesa",
      categoria: EXPENSE_CATEGORY_LABELS_PT[e.category],
      descricao: e.description,
      valor: e.amount.toFixed(2),
      data: e.occurredOn,
    })),
    {
      tipo: "Saldo",
      categoria: "—",
      descricao: `Resultado ${referenceMonth}`,
      valor: report.balance.toFixed(2),
      data: referenceMonth,
    },
  ];

  return (
    <div style={{ maxWidth: "min(900px, 100%)" }}>
      <Link href="/admin/financeiro" style={{ color: "var(--text-secondary)", fontSize: 14, textDecoration: "none" }}>
        ← Financeiro
      </Link>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", margin: "8px 0 20px" }}>
        <h1 style={{ margin: 0, fontSize: "clamp(20px, 5vw, 24px)", fontWeight: 600, flex: 1 }}>
          Relatório — {periodLabel}
        </h1>
        <Suspense fallback={null}>
          <MonthSelector currentMonth={referenceMonth} label="Mês" />
        </Suspense>
      </div>

      {report.error && (
        <p role="alert" className="card" style={{ padding: 12, color: "var(--error)", marginBottom: 16 }}>
          {report.error}
        </p>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Receitas</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{formatMoney(report.revenueTotal)}</div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Despesas</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{formatMoney(report.expensesTotal)}</div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Saldo</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: report.balance < 0 ? "var(--error)" : undefined }}>
            {formatMoney(report.balance)}
          </div>
        </div>
      </div>

      <FinancialReportCharts history={history} />

      <PlanMarginSection rows={margins.rows} total={margins.total} />

      <div style={{ margin: "20px 0" }}>
        <ExportCsvButton rows={csvRows} filename={`relatorio-financeiro-${referenceMonth}.csv`} />
      </div>

      <section className="card" style={{ padding: 16, marginBottom: 20 }}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 600 }}>Receitas por origem</h2>
        {report.revenueRows.length === 0 && report.revenueOnboarding === 0 ? (
          <p style={{ color: "var(--text-secondary)", margin: 0 }}>Sem receitas neste mês.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <tbody>
              {report.revenueRows.map((r) => (
                <tr key={r.key} style={{ borderTop: "1px solid var(--card-border)" }}>
                  <td style={{ padding: 8 }}>{revenueCategoryLabel(r.category)}{r.label ? `: ${r.label}` : ""}</td>
                  <td style={{ padding: 8, textAlign: "right" }}>{formatMoney(r.amount)}</td>
                </tr>
              ))}
              {report.revenueOnboarding > 0 && (
                <tr style={{ borderTop: "1px solid var(--card-border)" }}>
                  <td style={{ padding: 8 }}>Matrícula / seguro</td>
                  <td style={{ padding: 8, textAlign: "right" }}>{formatMoney(report.revenueOnboarding)}</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" style={{ padding: 16 }}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 600 }}>Despesas do mês</h2>
        {report.expenses.length === 0 ? (
          <p style={{ color: "var(--text-secondary)", margin: 0 }}>Sem despesas neste mês.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid var(--card-border)" }}>
                <th style={{ padding: 8 }}>Data</th>
                <th style={{ padding: 8 }}>Descrição</th>
                <th style={{ padding: 8 }}>Categoria</th>
                <th style={{ padding: 8, textAlign: "right" }}>Valor</th>
              </tr>
            </thead>
            <tbody>
              {report.expenses.map((e) => (
                <tr key={e.id} style={{ borderTop: "1px solid var(--card-border)" }}>
                  <td style={{ padding: 8 }}>{e.occurredOn}</td>
                  <td style={{ padding: 8 }}>{e.description}</td>
                  <td style={{ padding: 8 }}>{EXPENSE_CATEGORY_LABELS_PT[e.category]}</td>
                  <td style={{ padding: 8, textAlign: "right" }}>{formatMoney(e.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

/** Cor da margem: vermelho abaixo de 25 %, amarelo abaixo de 40 %, verde a partir daí. */
function marginColor(pct: number): string {
  return pct < 0.25 ? "var(--danger)" : pct < 0.4 ? "var(--warning)" : "var(--success)";
}

const pctLabel = (p: number) => `${Math.round(p * 100)}%`;

function PlanMarginSection({ rows, total }: { rows: PlanMarginRow[]; total: Omit<PlanMarginRow, "planName" | "listPrice"> }) {
  return (
    <section className="card" style={{ padding: 16, marginTop: 20 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "4px 12px", marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>O que fica para a escola, por plano</h2>
        <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>mensalidades pagas no mês · sem IVA · depois de descontos e professores</span>
      </div>
      {rows.length === 0 ? (
        <p style={{ margin: "10px 0 0", color: "var(--text-secondary)" }}>Sem mensalidades pagas neste mês.</p>
      ) : (
        <>
          <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>
            {rows.map((r) => (
              <li key={r.planName} style={{ padding: "10px 0", borderTop: "1px solid var(--border)" }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                  <strong style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>
                    {r.planName} <span style={{ color: "var(--text-secondary)", fontWeight: 400, fontSize: 13 }}>· {formatMoney(r.listPrice)}</span>
                  </strong>
                  <strong style={{ whiteSpace: "nowrap", color: marginColor(r.schoolPct) }}>
                    {formatMoney(r.school)} · {pctLabel(r.schoolPct)}
                  </strong>
                </div>
                <div style={{ height: 6, borderRadius: 3, background: "var(--border)", overflow: "hidden", margin: "6px 0 5px" }}>
                  <div style={{ width: `${Math.max(0, Math.min(100, r.schoolPct * 100))}%`, height: "100%", borderRadius: 3, background: marginColor(r.schoolPct) }} />
                </div>
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                  {r.students} {r.students === 1 ? "aluno" : "alunos"} · recebido {formatMoney(r.received)}
                  {r.discounts > 0 ? ` (descontos ${formatMoney(r.discounts)})` : ""} · sem IVA {formatMoney(r.net)} · professores {formatMoney(r.coaches)}
                  {r.students > 0 ? ` · fica ${formatMoney(r.school / r.students)} por aluno` : ""}
                </div>
              </li>
            ))}
          </ul>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, paddingTop: 10, borderTop: "1px solid var(--border)", fontSize: 14 }}>
            <span style={{ color: "var(--text-secondary)" }}>
              Total · {total.students} alunos · sem IVA {formatMoney(total.net)} · professores {formatMoney(total.coaches)}
            </span>
            <strong style={{ color: marginColor(total.schoolPct) }}>
              {formatMoney(total.school)} · {pctLabel(total.schoolPct)}
            </strong>
          </div>
        </>
      )}
    </section>
  );
}
