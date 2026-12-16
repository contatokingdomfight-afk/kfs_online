import { redirect } from "next/navigation";

/** Os pagamentos aos professores passaram para o separador «Pagar». */
export default async function AdminCoachPayoutsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month } = await searchParams;
  // Em «Pagar», o mês do cabeçalho mostra os professores do mês anterior.
  if (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(Date.UTC(y, m, 15));
    redirect(`/admin/financeiro/pagar?month=${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  redirect("/admin/financeiro/pagar");
}
