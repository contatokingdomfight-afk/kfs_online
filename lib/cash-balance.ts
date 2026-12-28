import { filterSchools } from "@/lib/school-scope-rules";
import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@/lib/graduation/queries";
import { lisbonMonthBoundsIso } from "@/lib/lisbon-payment-dates";

type Paged = { data: Record<string, unknown>[] | null; error: { message: string } | null };
/** PostgREST devolve no máximo 1000 linhas: as somas da Caixa têm de ler todas as páginas. */
async function paged(
  page: (from: number, to: number) => PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>
): Promise<Paged> {
  try {
    return { data: await fetchAllPages(page), error: null };
  } catch (e) {
    return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
  }
}
import {
  FINANCE_PAYMENT_METHODS,
  type FinancePaymentMethod,
  isBankPaymentMethod,
  isCashPaymentMethod,
  treasuryPaymentMethod,
} from "@/lib/finance-payment-method";

function monthDateBounds(yyyyMm: string): { start: string; end: string; startMs: number; endMs: number } {
  const [y, m] = yyyyMm.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const start = `${yyyyMm}-01`;
  const end = `${yyyyMm}-${String(lastDay).padStart(2, "0")}`;
  const { startIso, endExclusiveIso } = lisbonMonthBoundsIso(yyyyMm);
  return { start, end, startMs: Date.parse(startIso), endMs: Date.parse(endExclusiveIso) };
}

function inMonthDate(occurredOn: string, start: string, end: string): boolean {
  const d = occurredOn.slice(0, 10);
  return d >= start && d <= end;
}

function emptyRevenueByMethod(): Record<FinancePaymentMethod, number> {
  return { CASH: 0, TRANSFER: 0, MBWAY: 0, DEPOSIT: 0 };
}

export type CashDepositRow = {
  id: string;
  amount: number;
  occurredOn: string;
  description: string | null;
  createdAt: string;
};

export type TreasuryBalanceSummary = {
  /** Saldo bancário acumulado (entradas bancárias + depósitos de espécie − despesas bancárias). */
  caixaBankTotal: number;
  /** Dinheiro físico ainda não depositado na conta. */
  physicalCashOnHand: number;
  /** Entradas do mês de referência por forma de pagamento (só receitas, não despesas). */
  revenueInMonthByMethod: Record<FinancePaymentMethod, number>;
  /** Depósitos de espécie na conta no mês de referência. */
  cashDepositsInMonth: number;
  recentCashDeposits: CashDepositRow[];
  treasuryError: string | null;
};

function addRevenueMonth(
  byMethod: Record<FinancePaymentMethod, number>,
  method: string | null | undefined,
  amount: number
) {
  const amt = Number(amount);
  if (!Number.isFinite(amt)) return;
  const resolved = treasuryPaymentMethod(method);
  if (!resolved) return;
  byMethod[resolved] += amt;
}

/**
 * Tesouraria registada na plataforma. Não substitui extrato bancário real.
 * - Caixa = conta acumulada
 * - Espécie em mão = físico − depósitos já registados
 * - Entradas do mês = receitas classificadas por forma de pagamento
 */
export async function getTreasuryBalances(
  supabase: SupabaseClient,
  referenceMonth: string,
  /** Escopo multi-escola: null/omisso = todas. */
  schoolIds?: string[] | null
): Promise<TreasuryBalanceSummary> {
  const empty: TreasuryBalanceSummary = {
    caixaBankTotal: 0,
    physicalCashOnHand: 0,
    revenueInMonthByMethod: emptyRevenueByMethod(),
    cashDepositsInMonth: 0,
    recentCashDeposits: [],
    treasuryError: null,
  };
  const { start, end, startMs, endMs } = monthDateBounds(referenceMonth);
  /** Data com hora dentro do mês, em Lisboa. */
  const paidInMonth = (at: string | null | undefined) => {
    const ms = at ? Date.parse(at) : NaN;
    return ms >= startMs && ms < endMs;
  };
  const revenueInMonthByMethod = emptyRevenueByMethod();

  let bankInTotal = 0;
  let bankOutTotal = 0;
  let cashInTotal = 0;
  let cashOutTotal = 0;
  let cashDepositsTotal = 0;
  let cashDepositsInMonth = 0;

  const [tuitionRes, onboardingRes, manualRes, retailRes, expenseRes, depositRes, depositAllRes] = await Promise.all([
    paged((f, t) =>
      filterSchools(supabase.from("Payment").select("id, amount, paymentMethod, paidAt, status, paymentType"), schoolIds)
        .eq("status", "PAID")
        .in("paymentType", ["TUITION", "EXTRA_SESSION"])
        .order("id")
        .range(f, t)
    ),
    paged((f, t) =>
      filterSchools(supabase.from("Payment").select("id, amount, paymentMethod, paidAt, status, paymentType"), schoolIds)
        .eq("status", "PAID")
        .in("paymentType", ["ENROLLMENT", "INSURANCE"])
        .order("id")
        .range(f, t)
    ),
    paged((f, t) => filterSchools(supabase.from("FinancialRevenue").select("id, amount, paymentMethod, occurredOn"), schoolIds).order("id").range(f, t)),
    paged((f, t) =>
      filterSchools(supabase.from("RetailSale").select("id, totalAmount, paymentMethod, soldAt, status"), schoolIds).eq("status", "COMPLETED").order("id").range(f, t)
    ),
    paged((f, t) => filterSchools(supabase.from("FinancialExpense").select("id, amount, paymentMethod, occurredOn"), schoolIds).order("id").range(f, t)),
    filterSchools(supabase
      .from("TreasuryMovement")
      .select("id, amount, occurredOn, description, createdAt, kind"), schoolIds)
      .eq("kind", "CASH_DEPOSIT")
      .order("occurredOn", { ascending: false })
      .order("createdAt", { ascending: false })
      .limit(20),
    // Total de TODOS os depósitos (a lista acima só mostra os 20 mais recentes).
    paged((f, t) => filterSchools(supabase.from("TreasuryMovement").select("id, amount, occurredOn"), schoolIds).eq("kind", "CASH_DEPOSIT").order("id").range(f, t)),
  ]);

  if (tuitionRes.error?.message && !/paymentMethod|column/i.test(tuitionRes.error.message)) {
    return { ...empty, treasuryError: tuitionRes.error.message };
  }

  const depositTableMissing =
    depositRes.error?.message &&
    (/TreasuryMovement|relation|does not exist|42P01/i.test(depositRes.error.message) ||
      /42703/.test(depositRes.error.message));

  type Pay = { amount: number; paymentMethod?: string | null; paidAt?: string | null };

  const addInflow = (method: string | null | undefined, amount: number, inMonth: boolean) => {
    const amt = Number(amount);
    if (!Number.isFinite(amt)) return;
    const resolved = treasuryPaymentMethod(method);
    if (!resolved) return;
    if (isCashPaymentMethod(resolved)) {
      cashInTotal += amt;
      if (inMonth) addRevenueMonth(revenueInMonthByMethod, resolved, amt);
    } else if (isBankPaymentMethod(resolved)) {
      bankInTotal += amt;
      if (inMonth) addRevenueMonth(revenueInMonthByMethod, resolved, amt);
    }
  };

  const addOutflow = (method: string | null | undefined, amount: number) => {
    const amt = Number(amount);
    if (!Number.isFinite(amt)) return;
    const resolved = treasuryPaymentMethod(method);
    if (!resolved) return;
    if (isCashPaymentMethod(resolved)) cashOutTotal += amt;
    else if (isBankPaymentMethod(resolved)) bankOutTotal += amt;
  };

  for (const p of (tuitionRes.data ?? []) as unknown as Pay[]) {
    addInflow(p.paymentMethod, p.amount, paidInMonth(p.paidAt));
  }

  for (const p of (onboardingRes.data ?? []) as unknown as Pay[]) {
    addInflow(p.paymentMethod, p.amount, paidInMonth(p.paidAt));
  }

  for (const r of manualRes.data ?? []) {
    const row = r as { amount: number; paymentMethod?: string | null; occurredOn: string };
    const d =
      typeof row.occurredOn === "string" ? row.occurredOn.slice(0, 10) : String(row.occurredOn).slice(0, 10);
    addInflow(row.paymentMethod, row.amount, inMonthDate(d, start, end));
  }

  for (const s of retailRes.data ?? []) {
    const row = s as { totalAmount: number; paymentMethod?: string | null; soldAt: string };
    addInflow(row.paymentMethod, row.totalAmount, paidInMonth(row.soldAt));
  }

  for (const e of expenseRes.data ?? []) {
    const row = e as { amount: number; paymentMethod?: string | null };
    addOutflow(row.paymentMethod, row.amount);
  }

  const recentCashDeposits: CashDepositRow[] = [];
  if (!depositRes.error && depositRes.data) {
    for (const d of depositRes.data) {
      const row = d as {
        id: string;
        amount: number;
        occurredOn: string;
        description?: string | null;
        createdAt: string;
      };
      const amt = Number(row.amount);
      const on =
        typeof row.occurredOn === "string" ? row.occurredOn.slice(0, 10) : String(row.occurredOn).slice(0, 10);
      recentCashDeposits.push({
        id: row.id,
        amount: amt,
        occurredOn: on,
        description: row.description ?? null,
        createdAt: String(row.createdAt),
      });
    }
  }

  if (!depositAllRes.error && depositAllRes.data) {
    for (const d of depositAllRes.data) {
      const row = d as { amount: number; occurredOn: string };
      const amt = Number(row.amount);
      if (!Number.isFinite(amt)) continue;
      cashDepositsTotal += amt;
      if (inMonthDate(String(row.occurredOn).slice(0, 10), start, end)) cashDepositsInMonth += amt;
    }
  }

  return {
    caixaBankTotal: bankInTotal - bankOutTotal + cashDepositsTotal,
    physicalCashOnHand: cashInTotal - cashOutTotal - cashDepositsTotal,
    revenueInMonthByMethod,
    cashDepositsInMonth,
    recentCashDeposits,
    treasuryError: depositTableMissing
      ? "Aplica a migração treasury_cash_deposit.sql para registar depósitos de espécie."
      : depositRes.error?.message ?? null,
  };
}

export { FINANCE_PAYMENT_METHODS };
