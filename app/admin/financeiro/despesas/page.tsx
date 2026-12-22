import { redirect } from "next/navigation";

/** As despesas passaram para o separador «Pagar». */
export default async function AdminFinanceiroDespesasPage({ searchParams }: { searchParams: Promise<{ expenseError?: string }> }) {
  const { expenseError } = await searchParams;
  redirect(expenseError ? `/admin/financeiro/pagar?expenseError=${encodeURIComponent(expenseError)}` : "/admin/financeiro/pagar");
}
