"use server";

import { revalidatePath } from "next/cache";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { adminPermissionError } from "@/lib/permissions/assert";
import { createAdminClient } from "@/lib/supabase/admin";
import { schoolIdForNewRecord } from "@/lib/school-scope";
import { fetchAllPages } from "@/lib/graduation/queries";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/lib/retail/constants";
import { matchOutflows, type ExistingExpense, type OutflowMatch, type StatementOutflow } from "@/lib/finance/statement-import";

const MAX_ROWS = 1000;
const isYmd = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

async function authorize(): Promise<{ error: string } | { schoolId: string }> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };
  const school = await schoolIdForNewRecord();
  if (school.error || !school.schoolId) return { error: school.error ?? "Escolhe a escola no seletor do topo antes de registar." };
  return { schoolId: school.schoolId };
}

/** Compara as saídas do extrato com as despesas da escola. Só lê, não grava nada. */
export async function matchStatementOutflows(rows: StatementOutflow[]): Promise<{ error: string } | { missing: OutflowMatch[]; alreadyCount: number }> {
  const auth = await authorize();
  if ("error" in auth) return auth;
  if (!Array.isArray(rows) || rows.length === 0) return { error: "O extrato não tem saídas." };
  if (rows.length > MAX_ROWS) return { error: `O extrato tem mais de ${MAX_ROWS} saídas. Exporta um período mais curto.` };
  const clean: StatementOutflow[] = [];
  for (const r of rows) {
    const amount = Number(r?.amount);
    if (!isYmd(r?.date) || !Number.isFinite(amount) || amount <= 0) return { error: "O extrato tem linhas inválidas." };
    clean.push({ date: r.date, amount, description: String(r.description ?? "").slice(0, 200), type: String(r.type ?? "").slice(0, 40) });
  }

  const supabase = createAdminClient();
  try {
    // Todas as despesas da escola: as antigas servem para sugerir a categoria.
    const data = await fetchAllPages<Record<string, unknown>>((f, t) =>
      supabase
        .from("FinancialExpense")
        .select("id, amount, description, occurredOn, category, kind, paymentMethod")
        .eq("schoolId", auth.schoolId)
        .order("id")
        .range(f, t)
    );
    const expenses: ExistingExpense[] = data.map((e) => ({
      id: String(e.id),
      date: String(e.occurredOn).slice(0, 10),
      amount: Number(e.amount),
      description: String(e.description ?? ""),
      category: String(e.category ?? "OTHER"),
      kind: String(e.kind ?? "VARIABLE"),
      paymentMethod: (e.paymentMethod as string | null) ?? null,
    }));
    return matchOutflows(clean, expenses);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não foi possível ler as despesas." };
  }
}

export type StatementExpenseInput = { date: string; amount: number; description: string; category: string; fixed: boolean };

/** Lança as despesas que o admin confirmou no ecrã. */
export async function importStatementExpenses(items: StatementExpenseInput[]): Promise<{ error: string } | { count: number }> {
  const auth = await authorize();
  if ("error" in auth) return auth;
  if (!Array.isArray(items) || items.length === 0) return { error: "Escolhe pelo menos uma despesa." };
  if (items.length > MAX_ROWS) return { error: "Demasiadas despesas de uma vez." };
  const rows = [];
  for (const it of items) {
    const description = String(it?.description ?? "").trim().slice(0, 200);
    const amount = Number(it?.amount);
    if (!description) return { error: "Há uma despesa sem descrição." };
    if (!Number.isFinite(amount) || amount <= 0) return { error: `Valor inválido em «${description}».` };
    if (!isYmd(it.date)) return { error: `Data inválida em «${description}».` };
    rows.push({
      id: crypto.randomUUID(),
      schoolId: auth.schoolId,
      amount: amount.toFixed(2),
      description,
      occurredOn: it.date,
      kind: it.fixed ? "FIXED" : "VARIABLE",
      category: EXPENSE_CATEGORIES.includes(it.category as ExpenseCategory) ? it.category : "OTHER",
      paymentMethod: "TRANSFER",
    });
  }
  const { error } = await createAdminClient().from("FinancialExpense").insert(rows);
  if (error) return { error: error.message };
  revalidatePath("/admin/financeiro", "layout");
  return { count: rows.length };
}
