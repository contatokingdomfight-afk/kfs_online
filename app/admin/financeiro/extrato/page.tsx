import { redirect } from "next/navigation";
import { IntentLink as Link } from "@/components/IntentLink";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getSchoolScope, scopedSchoolIds } from "@/lib/school-scope";
import { currentReferenceMonthLisbon } from "@/lib/lisbon-payment-dates";
import { getTreasuryBalances } from "@/lib/cash-balance";
import { loadExtrato, type ExtratoEntry } from "@/lib/finance/extrato";
import { monthLabelPt } from "@/lib/admin-student-ficha";
import { MonthSelector } from "../_components/MonthSelector";
import { AcertarBanco } from "./AcertarBanco";
import { SyncFeesButton } from "./SyncFeesButton";

export const dynamic = "force-dynamic";

type Filter = "tudo" | "entradas" | "saidas" | "conta" | "especie";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "tudo", label: "Tudo" },
  { id: "entradas", label: "Entradas" },
  { id: "saidas", label: "Saídas" },
  { id: "conta", label: "Conta" },
  { id: "especie", label: "Espécie" },
];

const eur = (n: number) => `${n.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

function keep(e: ExtratoEntry, f: Filter): boolean {
  if (f === "entradas") return e.kind === "in";
  if (f === "saidas") return e.kind === "out";
  if (f === "conta") return e.where === "BANK" || e.where === "MOVE";
  if (f === "especie") return e.where === "CASH" || e.where === "MOVE";
  return true;
}

function dayLabel(date: string, today: string): string {
  const d = new Date(`${date}T12:00:00`);
  const s = d.toLocaleDateString("pt-PT", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
  return date === today ? `Hoje · ${s}` : s.charAt(0).toUpperCase() + s.slice(1);
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "pos" | "neg" }) {
  return (
    <div className="card" style={{ padding: "14px 16px", minWidth: 0 }}>
      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 }}>{label}</div>
      <div
        style={{
          fontSize: "clamp(19px, 4.6vw, 23px)",
          fontWeight: 700,
          color: tone === "pos" ? "var(--success)" : tone === "neg" ? "var(--danger)" : "var(--text-primary)",
        }}
      >
        {value}
      </div>
      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>{sub}</div>
    </div>
  );
}

const ICON: Record<ExtratoEntry["kind"], { sym: string; color: string; bg: string }> = {
  in: { sym: "↓", color: "var(--success)", bg: "color-mix(in srgb, var(--success) 14%, transparent)" },
  out: { sym: "↑", color: "var(--danger)", bg: "color-mix(in srgb, var(--danger) 13%, transparent)" },
  move: { sym: "⇄", color: "var(--warning)", bg: "color-mix(in srgb, var(--warning) 13%, transparent)" },
};

/** Extrato: entradas e saídas pela data em que aconteceram, com o saldo de cada dia (como no banco). */
export default async function AdminFinanceiroExtratoPage({ searchParams }: { searchParams: Promise<{ month?: string; f?: string }> }) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");
  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const supabase = result.client;

  const params = await searchParams;
  const currentMonth = currentReferenceMonthLisbon(new Date());
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? "") && params.month! <= currentMonth ? params.month! : currentMonth;
  const filter: Filter = FILTERS.some((f) => f.id === params.f) ? (params.f as Filter) : "tudo";
  const schoolIds = scopedSchoolIds(await getSchoolScope());

  const treasury = await getTreasuryBalances(supabase, month, schoolIds);
  const extrato = await loadExtrato(supabase, month, treasury.caixaBankTotal + treasury.physicalCashOnHand, schoolIds);
  const result_ = extrato.inTotal - extrato.outTotal;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
  const days = extrato.days.map((d) => ({ ...d, entries: d.entries.filter((e) => keep(e, filter)) })).filter((d) => d.entries.length > 0);
  const qs = (f: Filter) => `/admin/financeiro/extrato?${new URLSearchParams({ ...(month !== currentMonth ? { month } : {}), ...(f !== "tudo" ? { f } : {}) })}`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, justifyContent: "space-between" }}>
        <h2 style={{ margin: 0, fontSize: "clamp(17px, 4.2vw, 19px)", fontWeight: 600 }}>{monthLabelPt(month)}</h2>
        <MonthSelector currentMonth={month} label="Mês" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: 10 }}>
        <Kpi label="Na conta" value={eur(treasury.caixaBankTotal)} sub="transferências, MBWay e depósitos" />
        <Kpi label="Em espécie (por depositar)" value={eur(treasury.physicalCashOnHand)} sub="na secretaria" />
        <Kpi
          label={`Resultado de ${monthLabelPt(month)}`}
          value={`${result_ >= 0 ? "+" : "−"}${eur(Math.abs(result_))}`}
          sub={`entrou ${eur(extrato.inTotal)} · saiu ${eur(extrato.outTotal)}`}
          tone={result_ >= 0 ? "pos" : "neg"}
        />
      </div>

      {treasury.treasuryError && <p style={{ margin: 0, color: "var(--warning)", fontSize: 13 }}>{treasury.treasuryError}</p>}

      <AcertarBanco bankTotal={treasury.caixaBankTotal} />

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        {FILTERS.map((f) => (
          <Link
            key={f.id}
            href={qs(f.id)}
            className="btn"
            style={{
              textDecoration: "none",
              fontSize: 13,
              padding: "5px 12px",
              borderRadius: 999,
              backgroundColor: f.id === filter ? "var(--text-primary)" : "var(--bg-secondary)",
              color: f.id === filter ? "var(--bg)" : "var(--text-secondary)",
            }}
          >
            {f.label}
          </Link>
        ))}
        <span style={{ flex: 1 }} />
        <Link href="/admin/financeiro/movimentos" style={{ fontSize: 13, color: "var(--text-secondary)" }}>
          + Receita manual ou depósito de espécie
        </Link>
      </div>

      {extrato.error ? (
        <p style={{ color: "var(--danger)" }}>{extrato.error}</p>
      ) : days.length === 0 ? (
        <p className="card" style={{ padding: 16, margin: 0, color: "var(--text-secondary)" }}>
          Sem movimentos em {monthLabelPt(month)}.
        </p>
      ) : (
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          {days.map((d, di) => (
            <div key={d.date}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "8px 14px",
                  background: "var(--bg-secondary)",
                  borderTop: di === 0 ? 0 : "1px solid var(--border)",
                  fontSize: 12,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                }}
              >
                <span>{dayLabel(d.date, today)}</span>
                <span style={{ fontWeight: 400 }}>saldo {eur(d.balanceEnd)}</span>
              </div>
              {d.entries.map((e) => {
                const ic = ICON[e.kind];
                const body = (
                  <>
                    <span
                      aria-hidden
                      style={{ width: 34, height: 34, borderRadius: "50%", display: "grid", placeItems: "center", flex: "none", background: ic.bg, color: ic.color, fontWeight: 700 }}
                    >
                      {ic.sym}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ display: "block", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.title}</strong>
                      <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {e.detail}
                        {e.where === "CASH" ? " · espécie" : ""}
                      </span>
                    </span>
                    <strong style={{ whiteSpace: "nowrap", color: e.kind === "in" ? "var(--success)" : e.kind === "out" ? "var(--danger)" : "var(--text-primary)" }}>
                      {e.kind === "in" ? "+" : e.kind === "out" ? "−" : ""}
                      {eur(e.amount)}
                    </strong>
                  </>
                );
                const rowStyle = { display: "flex", alignItems: "center", gap: 12, padding: "11px 14px", borderTop: "1px solid var(--border)", color: "var(--text-primary)", textDecoration: "none" } as const;
                return e.href ? (
                  <Link key={e.id} href={e.href} style={rowStyle}>
                    {body}
                  </Link>
                ) : (
                  <div key={e.id} style={rowStyle}>
                    {body}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
      <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)" }}>
        O saldo é conta + espécie no fim do dia. As taxas da Revolut entram sozinhas todos os dias às 7h, quando a Revolut liquida cada pagamento online
        (normalmente uns dias depois do pagamento).
      </p>
      <SyncFeesButton />
    </div>
  );
}
