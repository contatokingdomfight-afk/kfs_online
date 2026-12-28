import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { formatInTimeZone } from "date-fns-tz";
import { filterSchools } from "@/lib/school-scope-rules";
import { fetchAllPages, inChunks } from "@/lib/graduation/queries";
import { LISBON_TZ, lisbonMonthBoundsIso } from "@/lib/lisbon-payment-dates";
import { isCashPaymentMethod, paymentMethodLabelPt, treasuryPaymentMethod } from "@/lib/finance-payment-method";
import { EXPENSE_CATEGORY_LABELS_PT, type ExpenseCategory } from "@/lib/retail/constants";

/** Uma linha do Extrato: entrada, saída ou passagem de espécie para a conta. */
export type ExtratoEntry = {
  id: string;
  /** AAAA-MM-DD (Lisboa). */
  date: string;
  /** Para ordenar dentro do dia. */
  sortKey: string;
  kind: "in" | "out" | "move";
  title: string;
  detail: string;
  /** Onde mexe: conta, espécie ou espécie→conta. */
  where: "BANK" | "CASH" | "MOVE";
  amount: number;
  href?: string;
};

export type ExtratoDay = { date: string; entries: ExtratoEntry[]; balanceEnd: number };

export type ExtratoResult = {
  days: ExtratoDay[];
  inTotal: number;
  outTotal: number;
  error: string | null;
};

const TYPE_LABEL: Record<string, string> = { TUITION: "Mensalidade", INSURANCE: "Seguro", ENROLLMENT: "Matrícula", EXTRA_SESSION: "Aulas avulsas/personal" };

function lisbonDay(iso: string): string {
  return formatInTimeZone(new Date(iso), LISBON_TZ, "yyyy-MM-dd");
}

function monthOfRef(ref: string | null | undefined): string {
  if (!ref || !/^\d{4}-\d{2}$/.test(ref)) return "";
  const [y, m] = ref.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("pt-PT", { month: "short" }).replace(".", "") + (y !== new Date().getFullYear() ? ` ${y}` : "");
}

/**
 * Extrato do mês: tudo o que entrou e saiu pela data em que aconteceu, com o saldo (conta + espécie) no fim de cada dia.
 * Segue as mesmas regras da Caixa (`getTreasuryBalances`): o saldo final de hoje é o mesmo número.
 * `totalNow` = Caixa + espécie em mão, hoje; o saldo de cada dia calcula-se para trás a partir daí.
 */
export async function loadExtrato(
  supabase: SupabaseClient,
  month: string,
  totalNow: number,
  schoolIds?: string[] | null
): Promise<ExtratoResult> {
  const start = `${month}-01`;
  // Desde o início do mês até hoje (o que veio depois do mês serve para o saldo de fim de mês).
  const { startIso } = lisbonMonthBoundsIso(month);
  try {
    const [payments, revenue, retail, expenses, deposits] = await Promise.all([
      fetchAllPages<Record<string, unknown>>((f, t) =>
        filterSchools(supabase.from("Payment").select("id, studentId, amount, paymentMethod, paymentType, referenceMonth, referenceYear, paidAt, createdAt"), schoolIds)
          .eq("status", "PAID")
          .in("paymentType", ["TUITION", "ENROLLMENT", "INSURANCE", "EXTRA_SESSION"])
          .gte("paidAt", startIso)
          .order("paidAt", { ascending: true })
          .range(f, t)
      ),
      fetchAllPages<Record<string, unknown>>((f, t) =>
        filterSchools(supabase.from("FinancialRevenue").select("id, amount, description, paymentMethod, occurredOn, createdAt"), schoolIds).gte("occurredOn", start).range(f, t)
      ),
      fetchAllPages<Record<string, unknown>>((f, t) =>
        filterSchools(supabase.from("RetailSale").select("id, totalAmount, paymentMethod, soldAt, status"), schoolIds).eq("status", "COMPLETED").gte("soldAt", startIso).range(f, t)
      ),
      fetchAllPages<Record<string, unknown>>((f, t) =>
        filterSchools(supabase.from("FinancialExpense").select("id, amount, description, category, paymentMethod, occurredOn, createdAt, coachPayoutId"), schoolIds)
          .gte("occurredOn", start)
          .range(f, t)
      ),
      fetchAllPages<Record<string, unknown>>((f, t) =>
        filterSchools(supabase.from("TreasuryMovement").select("id, amount, description, occurredOn, createdAt, kind"), schoolIds).eq("kind", "CASH_DEPOSIT").gte("occurredOn", start).range(f, t)
      ),
    ]);

    const studentIds = [...new Set(payments.map((p) => p.studentId as string))];
    const students = await inChunks(studentIds, async (ids) => (await supabase.from("Student").select("id, userId").in("id", ids)).data ?? []);
    const userIds = [...new Set(students.map((s) => s.userId as string))];
    const users = await inChunks(userIds, async (ids) => (await supabase.from("User").select("id, name, email").in("id", ids)).data ?? []);
    const userById = new Map(users.map((u) => [u.id as string, ((u.name as string | null)?.trim() || (u.email as string)) ?? "Aluno"]));
    const nameOfStudent = new Map(students.map((s) => [s.id as string, userById.get(s.userId as string) ?? "Aluno"]));

    const all: ExtratoEntry[] = [];
    const where = (method: unknown): "BANK" | "CASH" | null => {
      const m = treasuryPaymentMethod(method as string | null);
      if (!m) return null;
      return isCashPaymentMethod(m) ? "CASH" : "BANK";
    };

    for (const p of payments) {
      const w = where(p.paymentMethod);
      if (!w) continue;
      const at = String(p.paidAt ?? p.createdAt);
      const type = String(p.paymentType);
      const ref = type === "TUITION" ? monthOfRef(p.referenceMonth as string) : type === "INSURANCE" ? String(p.referenceYear ?? "") : "";
      all.push({
        id: `p:${p.id}`,
        date: lisbonDay(at),
        sortKey: at,
        kind: "in",
        title: nameOfStudent.get(p.studentId as string) ?? "Aluno",
        detail: [`${TYPE_LABEL[type] ?? "Pagamento"}${ref ? ` ${ref}` : ""}`, paymentMethodLabelPt((p.paymentMethod as string) ?? "TRANSFER")].join(" · "),
        where: w,
        amount: Number(p.amount),
        href: `/admin/alunos/${p.studentId}`,
      });
    }
    for (const r of revenue) {
      const w = where(r.paymentMethod);
      if (!w) continue;
      all.push({
        id: `r:${r.id}`,
        date: String(r.occurredOn).slice(0, 10),
        sortKey: String(r.createdAt),
        kind: "in",
        title: String(r.description || "Receita"),
        detail: `Receita manual · ${paymentMethodLabelPt((r.paymentMethod as string) ?? "TRANSFER")}`,
        where: w,
        amount: Number(r.amount),
      });
    }
    for (const s of retail) {
      const w = where(s.paymentMethod);
      if (!w) continue;
      all.push({
        id: `s:${s.id}`,
        date: lisbonDay(String(s.soldAt)),
        sortKey: String(s.soldAt),
        kind: "in",
        title: "Venda na loja",
        detail: paymentMethodLabelPt((s.paymentMethod as string) ?? "TRANSFER"),
        where: w,
        amount: Number(s.totalAmount),
      });
    }
    for (const e of expenses) {
      const w = where(e.paymentMethod);
      if (!w) continue;
      const cat = EXPENSE_CATEGORY_LABELS_PT[e.category as ExpenseCategory] ?? "Despesa";
      const isFee = e.category === "FEES" && String(e.description ?? "").startsWith("Taxa Revolut");
      all.push({
        id: `e:${e.id}`,
        date: String(e.occurredOn).slice(0, 10),
        sortKey: String(e.createdAt),
        kind: "out",
        title: isFee ? "Taxa Revolut" : String(e.description || cat),
        detail: isFee ? String(e.description).replace(/^Taxa Revolut · /, "pagamento de ") : `${cat} · ${paymentMethodLabelPt((e.paymentMethod as string) ?? "TRANSFER")}`,
        where: w,
        amount: Number(e.amount),
        href: e.coachPayoutId ? "/admin/financeiro/pagar" : undefined,
      });
    }
    for (const d of deposits) {
      all.push({
        id: `d:${d.id}`,
        date: String(d.occurredOn).slice(0, 10),
        sortKey: String(d.createdAt),
        kind: "move",
        title: "Depósito de espécie",
        detail: String(d.description || "Da secretaria para a conta"),
        where: "MOVE",
        amount: Number(d.amount),
      });
    }

    // Pagamentos a 0 € (bolsa ou cupão de 100%) não mexem no dinheiro: ficam fora do Extrato.
    for (let i = all.length - 1; i >= 0; i--) if (!all[i].amount) all.splice(i, 1);

    // Saldo (conta + espécie): o depósito não muda o total, só o sítio.
    const net = (e: ExtratoEntry) => (e.kind === "in" ? e.amount : e.kind === "out" ? -e.amount : 0);
    all.sort((a, b) => (b.date + b.sortKey).localeCompare(a.date + a.sortKey));
    const byDay = new Map<string, ExtratoEntry[]>();
    for (const e of all) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);

    const monthEnd = `${month}-31`;
    let balance = totalNow;
    const days: ExtratoDay[] = [];
    let inTotal = 0;
    let outTotal = 0;
    for (const [date, entries] of byDay) {
      const dayNet = entries.reduce((a, e) => a + net(e), 0);
      if (date >= start && date <= monthEnd) {
        days.push({ date, entries, balanceEnd: balance });
        for (const e of entries) {
          if (e.kind === "in") inTotal += e.amount;
          else if (e.kind === "out") outTotal += e.amount;
        }
      }
      balance -= dayNet;
    }
    return { days, inTotal, outTotal, error: null };
  } catch (e) {
    return { days: [], inTotal: 0, outTotal: 0, error: e instanceof Error ? e.message : "Erro ao ler o extrato." };
  }
}
