import { filterSchools } from "@/lib/school-scope-rules";
import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { currentReferenceMonthLisbon } from "@/lib/lisbon-payment-dates";
import { getRevenueBreakdown, sumPaidInMonth } from "@/lib/admin-revenue-breakdown";
import type { ExpenseCategory } from "@/lib/retail/constants";
import type { FinancePaymentMethod } from "@/lib/finance-payment-method";
import type { CashDepositRow } from "@/lib/cash-balance";
import { getTreasuryBalances } from "@/lib/cash-balance";

export type FinancialExpenseKind = "FIXED" | "VARIABLE";

export type FinancialExpenseRow = {
  id: string;
  amount: number;
  description: string;
  occurredOn: string;
  createdAt: string;
  kind: FinancialExpenseKind;
  category: ExpenseCategory;
  paymentMethod: FinancePaymentMethod | null;
};

function monthDateBounds(yyyyMm: string): { start: string; end: string } {
  const [y, m] = yyyyMm.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const start = `${yyyyMm}-01`;
  const end = `${yyyyMm}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

/**
 * Alunos com plano e status ATIVO (mesma lógica que o dashboard).
 */
function countActiveStudents(
  students: { planId?: string | null; status?: string }[] | null
): number {
  let n = 0;
  for (const s of students ?? []) {
    // Inadimplentes (mensalidade em atraso) continuam a ser alunos ativos.
    if (s.planId && (s.status === "ATIVO" || s.status === "INADIMPLENTE")) n++;
  }
  return n;
}

export type FinanceiroOverview = {
  referenceMonth: string;
  activeStudents: number;
  /** Mensalidades recebidas no mês (paidAt), sejam ou não desse mês. */
  revenueTuitionMonth: number;
  /** Matrícula + seguro recebidos no mês (paidAt). */
  revenueOnboardingMonth: number;
  /** Tudo o que entrou no mês: as duas + aulas avulsas, cursos, eventos, loja e receitas manuais. */
  revenueCurrentMonth: number;
  expensesCurrentMonth: number;
  /** Soma das despesas com data no mês e kind FIXED. */
  expensesFixedMonth: number;
  /** Soma das despesas com data no mês e kind VARIABLE. */
  expensesVariableMonth: number;
  balanceCurrentMonth: number;
  caixaBankTotal: number;
  physicalCashOnHand: number;
  revenueInMonthByMethod: Record<FinancePaymentMethod, number>;
  cashDepositsInMonth: number;
  recentCashDeposits: CashDepositRow[];
  treasuryError: string | null;
  allExpenses: FinancialExpenseRow[];
  expensesError: string | null;
  overviewError: string | null;
};

export async function getFinanceiroOverview(
  supabase: SupabaseClient,
  referenceMonthOverride?: string,
  /** Escopo multi-escola: null/omisso = todas. */
  schoolIds?: string[] | null
): Promise<FinanceiroOverview> {
  const referenceMonth =
    referenceMonthOverride && /^\d{4}-\d{2}$/.test(referenceMonthOverride)
      ? referenceMonthOverride
      : currentReferenceMonthLisbon(new Date());
  const { start, end } = monthDateBounds(referenceMonth);
  const base: FinanceiroOverview = {
    referenceMonth,
    activeStudents: 0,
    revenueTuitionMonth: 0,
    revenueOnboardingMonth: 0,
    revenueCurrentMonth: 0,
    expensesCurrentMonth: 0,
    expensesFixedMonth: 0,
    expensesVariableMonth: 0,
    balanceCurrentMonth: 0,
    caixaBankTotal: 0,
    physicalCashOnHand: 0,
    revenueInMonthByMethod: { CASH: 0, TRANSFER: 0, MBWAY: 0, DEPOSIT: 0 },
    cashDepositsInMonth: 0,
    recentCashDeposits: [],
    treasuryError: null,
    allExpenses: [],
    expensesError: null,
    overviewError: null,
  };

  let expenseRows: unknown[] | null = null;
  let expensesError: string | null = null;

  const withKind = await filterSchools(supabase
    .from("FinancialExpense")
    .select("id, amount, description, occurredOn, createdAt, kind, category, paymentMethod"), schoolIds)
    .order("occurredOn", { ascending: false })
    .order("createdAt", { ascending: false });

  if (withKind.error) {
    const msg = withKind.error.message ?? "";
    const colMissing =
      (/kind|category|paymentMethod/i.test(msg) && (/does not exist|column/i.test(msg) || /42703/.test(msg)));
    if (colMissing) {
      const fallback = await filterSchools(supabase
        .from("FinancialExpense")
        .select("id, amount, description, occurredOn, createdAt"), schoolIds)
        .order("occurredOn", { ascending: false })
        .order("createdAt", { ascending: false });
      if (fallback.error) {
        expensesError = fallback.error.message;
        expenseRows = [];
      } else {
        expenseRows = fallback.data as unknown[];
        expensesError = null;
      }
    } else {
      expensesError = withKind.error.message;
      expenseRows = [];
    }
  } else {
    expenseRows = withKind.data as unknown[];
  }

  const all: FinancialExpenseRow[] = (expenseRows ?? []).map((r) => {
    const x = r as {
      id: string;
      amount: string | number;
      description: string;
      occurredOn: string;
      createdAt: string;
      kind?: string;
      category?: string;
      paymentMethod?: string;
    };
    const kind: FinancialExpenseKind = x.kind === "FIXED" ? "FIXED" : "VARIABLE";
    const category = (x.category ?? "OTHER") as ExpenseCategory;
    const paymentMethod =
      x.paymentMethod && ["CASH", "TRANSFER", "MBWAY", "DEPOSIT"].includes(x.paymentMethod)
        ? (x.paymentMethod as FinancePaymentMethod)
        : null;
    return {
      id: x.id,
      amount: Number(x.amount),
      description: x.description,
      occurredOn: typeof x.occurredOn === "string" ? x.occurredOn.slice(0, 10) : String(x.occurredOn).slice(0, 10),
      createdAt: x.createdAt,
      kind,
      category,
      paymentMethod,
    };
  });

  let expensesCurrentMonth = 0;
  let expensesFixedMonth = 0;
  let expensesVariableMonth = 0;
  for (const e of all) {
    if (e.occurredOn >= start && e.occurredOn <= end) {
      expensesCurrentMonth += e.amount;
      if (e.kind === "FIXED") expensesFixedMonth += e.amount;
      else expensesVariableMonth += e.amount;
    }
  }

  const { data: students, error: stErr } = await filterSchools(supabase.from("Student").select("id, planId, status"), schoolIds);
  if (stErr) {
    return {
      ...base,
      allExpenses: all,
      expensesCurrentMonth,
      expensesFixedMonth,
      expensesVariableMonth,
      balanceCurrentMonth: 0 - expensesCurrentMonth,
      expensesError,
      overviewError: stErr.message,
    };
  }
  const activeStudents = countActiveStudents(students ?? []);
  const [tuitionPaid, onboardingPaid] = await Promise.all([
    sumPaidInMonth(supabase, referenceMonth, ["TUITION"], schoolIds),
    sumPaidInMonth(supabase, referenceMonth, ["ENROLLMENT", "INSURANCE"], schoolIds),
  ]);
  const payErr = tuitionPaid.error ?? onboardingPaid.error;
  if (payErr) {
    return {
      ...base,
      activeStudents,
      allExpenses: all,
      expensesCurrentMonth,
      expensesFixedMonth,
      expensesVariableMonth,
      balanceCurrentMonth: 0 - expensesCurrentMonth,
      expensesError,
      overviewError: payErr,
    };
  }
  const revenueTuitionMonth = tuitionPaid.total;
  const revenueOnboardingMonth = onboardingPaid.total;

  const revenueBreakdown = await getRevenueBreakdown(supabase, referenceMonth, schoolIds);
  const revenueFromSources = revenueBreakdown.error ? 0 : revenueBreakdown.total;
  const revenueCurrentMonth = revenueFromSources + revenueOnboardingMonth;
  const overviewError = revenueBreakdown.error ?? null;
  const treasury = await getTreasuryBalances(supabase, referenceMonth, schoolIds);

  return {
    referenceMonth,
    activeStudents,
    revenueTuitionMonth,
    revenueOnboardingMonth,
    revenueCurrentMonth,
    expensesCurrentMonth,
    expensesFixedMonth,
    expensesVariableMonth,
    balanceCurrentMonth: revenueCurrentMonth - expensesCurrentMonth,
    caixaBankTotal: treasury.caixaBankTotal,
    physicalCashOnHand: treasury.physicalCashOnHand,
    revenueInMonthByMethod: treasury.revenueInMonthByMethod,
    cashDepositsInMonth: treasury.cashDepositsInMonth,
    recentCashDeposits: treasury.recentCashDeposits,
    treasuryError: treasury.treasuryError,
    allExpenses: all,
    expensesError: expensesError,
    overviewError,
  };
}
