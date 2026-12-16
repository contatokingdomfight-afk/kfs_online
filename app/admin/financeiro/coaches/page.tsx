import { redirect } from "next/navigation";

/** Os pagamentos aos professores passaram para o separador «Pagar». */
export default async function AdminCoachPayoutsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month } = await searchParams;
  redirect(month ? `/admin/financeiro/pagar?month=${encodeURIComponent(month)}` : "/admin/financeiro/pagar");
}
