import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { formatInTimeZone } from "date-fns-tz";
import { LISBON_TZ } from "@/lib/lisbon-payment-dates";
import { getMerchantOrder, revolutMerchantEnv, type MerchantAccount } from "@/lib/revolut/merchant";
import { resolveMerchantAccount } from "@/lib/revolut/merchant-accounts";
import { filterSchools } from "@/lib/school-scope-rules";

/**
 * Antes disto a Caixa foi acertada à mão com o extrato (30/10/2026): só se registam taxas de pagamentos posteriores,
 * para não contar duas vezes o que já estava no acerto.
 */
const FEES_SINCE = "2026-10-31T00:00:00Z";
/** A Revolut só mostra a taxa quando liquida o pagamento (uns dias depois): tenta durante 45 dias. */
const RETRY_DAYS = 45;
/** Pedidos à Revolut por corrida (o resto fica para a seguinte). */
const MAX_ORDERS = 60;

type Candidate = { orderId: string; schoolId: string; studentId: string | null; paidAt: string; amount: number };

export type RevolutFeeSyncResult = { checked: number; recorded: number; pending: number; errors: number; total: number };

/** Taxa (em €) de uma ordem concluída, ou null se a Revolut ainda não a mostra. */
function orderFee(order: Awaited<ReturnType<typeof getMerchantOrder>>): number | null {
  const payments = (order.payments ?? []) as { state: string; fees?: { amount: number; currency: string }[] }[];
  const done = payments.filter((p) => p.state === "completed" || p.state === "captured");
  if (done.length === 0) return null;
  if (done.some((p) => !Array.isArray(p.fees))) return null;
  const cents = done.flatMap((p) => p.fees ?? []).filter((f) => f.currency === "EUR").reduce((a, f) => a + Number(f.amount || 0), 0);
  return cents / 100;
}

/**
 * Lê na Revolut a taxa de cada pagamento online já pago (links de pagamento e pagamento automático) e regista-a
 * como despesa «Taxa Revolut» (categoria FEES, ligada à ordem). Corre no cron diário e pelo botão do Extrato.
 */
export async function syncRevolutFees(admin: SupabaseClient): Promise<RevolutFeeSyncResult> {
  const since = new Date(Math.max(Date.parse(FEES_SINCE), Date.now() - RETRY_DAYS * 86_400_000)).toISOString();
  const [{ data: checkouts }, { data: autoPays }] = await Promise.all([
    admin
      .from("PaymentCheckout")
      .select("revolutOrderId, schoolId, studentId, paidAt, amount")
      .eq("state", "PAID")
      .eq("environment", revolutMerchantEnv)
      .not("revolutOrderId", "is", null)
      .gte("paidAt", since),
    admin.from("Payment").select("revolutOrderId, schoolId, studentId, paidAt, amount").eq("status", "PAID").not("revolutOrderId", "is", null).gte("paidAt", since),
  ]);

  const byOrder = new Map<string, Candidate>();
  for (const r of [...(checkouts ?? []), ...(autoPays ?? [])] as Record<string, unknown>[]) {
    const orderId = String(r.revolutOrderId ?? "");
    if (!orderId || !r.schoolId || !r.paidAt || byOrder.has(orderId)) continue;
    byOrder.set(orderId, { orderId, schoolId: String(r.schoolId), studentId: (r.studentId as string | null) ?? null, paidAt: String(r.paidAt), amount: Number(r.amount) });
  }
  const orderIds = [...byOrder.keys()];
  if (orderIds.length === 0) return { checked: 0, recorded: 0, pending: 0, errors: 0, total: 0 };

  const { data: existing } = await admin.from("FinancialExpense").select("revolutOrderId").in("revolutOrderId", orderIds);
  const done = new Set((existing ?? []).map((e) => e.revolutOrderId as string));
  const todo = orderIds.filter((id) => !done.has(id)).slice(0, MAX_ORDERS);

  // Nome do aluno para a descrição.
  const studentIds = [...new Set(todo.map((id) => byOrder.get(id)!.studentId).filter(Boolean))] as string[];
  const { data: students } = studentIds.length ? await admin.from("Student").select("id, userId").in("id", studentIds) : { data: [] };
  const userIds = [...new Set((students ?? []).map((s) => s.userId as string))];
  const { data: users } = userIds.length ? await admin.from("User").select("id, name").in("id", userIds) : { data: [] };
  const nameByUser = new Map((users ?? []).map((u) => [u.id as string, ((u.name as string | null) ?? "").trim()]));
  const nameOf = new Map((students ?? []).map((s) => [s.id as string, nameByUser.get(s.userId as string) ?? ""]));

  const accounts = new Map<string, MerchantAccount | null>();
  const result: RevolutFeeSyncResult = { checked: 0, recorded: 0, pending: 0, errors: 0, total: 0 };
  for (const id of todo) {
    const c = byOrder.get(id)!;
    try {
      if (!accounts.has(c.schoolId)) accounts.set(c.schoolId, await resolveMerchantAccount(admin, c.schoolId));
      const account = accounts.get(c.schoolId);
      if (!account) continue;
      result.checked++;
      const fee = orderFee(await getMerchantOrder(account, id));
      if (fee === null) {
        result.pending++;
        continue;
      }
      if (fee <= 0) continue;
      const who = c.studentId ? nameOf.get(c.studentId) : "";
      const amountTxt = c.amount.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const { error } = await admin.from("FinancialExpense").insert({
        id: crypto.randomUUID(),
        schoolId: c.schoolId,
        amount: fee.toFixed(2),
        description: `Taxa Revolut · ${who || "pagamento online"} (${amountTxt} €)`,
        occurredOn: formatInTimeZone(new Date(c.paidAt), LISBON_TZ, "yyyy-MM-dd"),
        kind: "VARIABLE",
        category: "FEES",
        paymentMethod: "TRANSFER",
        revolutOrderId: id,
      });
      if (error) {
        // Outra corrida pode ter registado a mesma ordem ao mesmo tempo (UNIQUE): não é erro.
        if (!/duplicate|unique/i.test(error.message)) result.errors++;
        continue;
      }
      result.recorded++;
      result.total += fee;
    } catch (e) {
      console.error("revolut fee sync:", id, e instanceof Error ? e.message : e);
      result.errors++;
    }
  }
  result.total = Math.round(result.total * 100) / 100;
  return result;
}

/** Quantos pagamentos online ainda não têm a taxa registada (sem perguntar à Revolut): para o aviso do Receber. */
export async function countPendingRevolutFees(admin: SupabaseClient, schoolIds?: string[] | null): Promise<number> {
  const since = new Date(Math.max(Date.parse(FEES_SINCE), Date.now() - RETRY_DAYS * 86_400_000)).toISOString();
  const [{ data: a }, { data: b }] = await Promise.all([
    filterSchools(admin.from("PaymentCheckout").select("revolutOrderId"), schoolIds)
      .eq("state", "PAID")
      .eq("environment", revolutMerchantEnv)
      .not("revolutOrderId", "is", null)
      .gte("paidAt", since),
    filterSchools(admin.from("Payment").select("revolutOrderId"), schoolIds).eq("status", "PAID").not("revolutOrderId", "is", null).gte("paidAt", since),
  ]);
  const ids = [...new Set([...(a ?? []), ...(b ?? [])].map((r) => r.revolutOrderId as string))];
  if (ids.length === 0) return 0;
  const { data: done } = await admin.from("FinancialExpense").select("revolutOrderId").in("revolutOrderId", ids);
  return ids.length - (done ?? []).length;
}
