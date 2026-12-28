import { getSchoolScope, hasNoSchool, scopedSchoolIds } from "@/lib/school-scope";
import { loadPlanMargins, type PlanMarginRow } from "@/lib/finance/plan-margin";
import { formatEur, formatEurSigned } from "@/lib/finance/format";
import { monthLabelPt } from "@/lib/admin-student-ficha";
import { FinanceKpi, FinanceKpis } from "../_components/FinanceUi";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { currentReferenceMonthLisbon } from "@/lib/lisbon-payment-dates";
import { getFinancialReportForMonth, getFinancialReportHistory } from "@/lib/admin-financial-report";
import { EXPENSE_CATEGORY_LABELS_PT } from "@/lib/retail/constants";
import { ExportCsvButton } from "@/components/admin/ExportCsvButton";
import { FinancialReportCharts } from "./FinancialReportCharts";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ month?: string }>;

const formatMoney = formatEur;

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
  const referenceMonth = params.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) && params.month <= defaultMonth ? params.month : defaultMonth;

  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const supabase = result.client;

  const [report, history, margins] = await Promise.all([
    getFinancialReportForMonth(supabase, referenceMonth, schoolIds),
    getFinancialReportHistory(supabase, 6, referenceMonth, schoolIds),
    loadPlanMargins(supabase, referenceMonth, marginSchoolIds),
  ]);


  const csvRows = [
    ...report.revenueRows.map((r) => ({
      tipo: "Receita",
      categoria: revenueCategoryLabel(r.category),
      descricao: r.label || r.category,
      valor: r.amount.toFixed(2),
      data: referenceMonth,
    })),
    ...(report.revenueOnboarding > 0
      ? [{ tipo: "Receita", categoria: "Matrícula/Seguro", descricao: "Seguros e matrículas", valor: report.revenueOnboarding.toFixed(2), data: referenceMonth }]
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

      {report.error && (
        <p role="alert" className="card" style={{ padding: 12, color: "var(--error)", marginBottom: 16 }}>
          {report.error}
        </p>
      )}

      <div style={{ marginBottom: 20 }}>
        <FinanceKpis>
          <FinanceKpi label={`Entrou em ${monthLabelPt(referenceMonth)}`} value={formatEur(report.revenueTotal)} sub="mensalidades, seguros, matrículas e loja" dot="pos" valueTone="pos" />
          <FinanceKpi label={`Saiu em ${monthLabelPt(referenceMonth)}`} value={formatEur(report.expensesTotal)} sub="despesas, professores e taxas" dot="neg" valueTone="neg" />
          <FinanceKpi
            label="Resultado do mês"
            value={formatEurSigned(report.balance)}
            sub={margins.coachCostsMissing ? "sem o custo dos professores" : margins.total.net > 0 ? `nas mensalidades fica ${pctLabel(margins.total.schoolPct)} para a escola` : undefined}
            dot={report.balance >= 0 ? "pos" : "neg"}
            valueTone={report.balance >= 0 ? "pos" : "neg"}
          />
        </FinanceKpis>
      </div>

      <FinancialReportCharts history={history} />

      <PlanMarginSection rows={margins.rows} total={margins.total} coachCostsMissing={margins.coachCostsMissing} />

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
                  <td style={{ padding: 8 }}>{e.occurredOn.split("-").reverse().join("/")}</td>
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

/** Cor da margem: vermelho abaixo de 25 %, amarelo abaixo de 40 %, verde a partir daí (sempre com palavra, não só cor). */
function marginColor(pct: number): string {
  return pct < 0.25 ? "var(--danger)" : pct < 0.4 ? "var(--warning)" : "var(--success)";
}

function MarginLevel({ pct }: { pct: number }) {
  const text = pct < 0.25 ? "baixa" : pct < 0.4 ? "ok" : "boa";
  const color = marginColor(pct);
  return (
    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 6, marginLeft: 6, color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}>
      {text}
    </span>
  );
}

const pctLabel = (p: number) => `${Math.round(p * 100)}%`;

function PlanMarginSection({ rows, total, coachCostsMissing }: { rows: PlanMarginRow[]; total: Omit<PlanMarginRow, "planName" | "listPrice">; coachCostsMissing: boolean }) {
  return (
    <section className="card" style={{ padding: 16, marginTop: 20 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "4px 12px", marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>O que fica para a escola, por plano</h2>
        <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>mensalidades pagas no mês · sem IVA · depois de descontos e professores</span>
      </div>
      {coachCostsMissing && (
        <p style={{ margin: "10px 0 4px", padding: "10px 12px", borderRadius: 10, fontSize: 13.5, lineHeight: 1.5, background: "color-mix(in srgb, var(--warning) 12%, transparent)", borderLeft: "3px solid var(--warning)" }}>
          <strong>Falta o custo dos professores.</strong> Nenhum professor ativo tem modalidades definidas, por isso estes valores ainda não descontam a parte deles.{" "}
          <Link href="/admin/coaches" style={{ color: "inherit" }}>
            Ver professores
          </Link>
        </p>
      )}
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
                  <strong style={{ whiteSpace: "nowrap", color: coachCostsMissing ? undefined : marginColor(r.schoolPct), fontVariantNumeric: "tabular-nums" }}>
                    {formatMoney(r.school)}
                    {!coachCostsMissing && (
                      <>
                        {" "}· {pctLabel(r.schoolPct)}
                        <MarginLevel pct={r.schoolPct} />
                      </>
                    )}
                  </strong>
                </div>
                {!coachCostsMissing && (
                  <div style={{ height: 6, borderRadius: 3, background: "var(--border)", overflow: "hidden", margin: "6px 0 5px" }}>
                    <div style={{ width: `${Math.max(0, Math.min(100, r.schoolPct * 100))}%`, height: "100%", borderRadius: 3, background: marginColor(r.schoolPct) }} />
                  </div>
                )}
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                  {r.students} {r.students === 1 ? "aluno" : "alunos"} · recebido {formatMoney(r.received)}
                  {r.discounts > 0 ? ` (descontos ${formatMoney(r.discounts)})` : ""} · sem IVA {formatMoney(r.net)} · professores {coachCostsMissing ? "por definir" : formatMoney(r.coaches)}
                  {r.students > 0 ? ` · fica ${formatMoney(r.school / r.students)} por aluno` : ""}
                </div>
              </li>
            ))}
          </ul>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, paddingTop: 10, borderTop: "1px solid var(--border)", fontSize: 14 }}>
            <span style={{ color: "var(--text-secondary)" }}>
              Total · {total.students} alunos · sem IVA {formatMoney(total.net)} · professores {coachCostsMissing ? "por definir" : formatMoney(total.coaches)}
            </span>
            <strong style={{ color: coachCostsMissing ? undefined : marginColor(total.schoolPct) }}>
              {formatMoney(total.school)}
              {!coachCostsMissing && (
                <>
                  {" "}· {pctLabel(total.schoolPct)}
                  <MarginLevel pct={total.schoolPct} />
                </>
              )}
            </strong>
          </div>
        </>
      )}
    </section>
  );
}
