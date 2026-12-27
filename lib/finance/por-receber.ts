import { filterSchools } from "@/lib/school-scope-rules";
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getRenewalsPending } from "@/lib/renewals";
import { fetchAllPages, inChunks } from "@/lib/graduation/queries";
import { monthLabelPt } from "@/lib/admin-student-ficha";
import { loadOrders, orderReference } from "@/lib/retail/orders";
import { studentPaymentReference } from "@/lib/revolut/match";
import { orderPaymentSchoolId } from "@/lib/school-payment-rules";
import { isPastDueDay, normalizeDueDay } from "@/lib/lisbon-payment-dates";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";
import { isPauseActiveOn, loadPausesByStudent } from "@/lib/tuition-pause";

export type PorReceberItem = {
  key: string;
  group: "month" | "older" | "fees" | "orders";
  kind: "TUITION" | "INSURANCE" | "ENROLLMENT" | "ORDER";
  /** Encomenda da loja por pagar. */
  orderId: string | null;
  /** Vazio em encomendas de quem não tem conta. */
  studentId: string;
  name: string;
  phone: string | null;
  what: string;
  detail: string | null;
  amount: number;
  /** Registo em atraso existente (marca como pago); null = mensalidade do mês ainda sem registo. */
  paymentId: string | null;
  referenceMonth: string | null;
  /** Referência de pagamento do aluno (KFS-0143) para cruzar com o descritivo da transferência. */
  paymentRef?: string | null;
  /** Link de WhatsApp com lembrete de pagamento (opcional). */
  reminderUrl?: string | null;
  /** Mensalidades: data limite (YYYY-MM-DD) pelo dia de pagamento do aluno. */
  dueDate?: string | null;
  /** Mensalidades: já passou a data limite. */
  overdue?: boolean;
  /** Mensalidades que não contam como atraso (a mesma regra de «Hoje»): aluno inativo ou em pausa médica. */
  exempt?: "inativo" | "em pausa" | null;
};

type LateRow = {
  id: string;
  studentId: string;
  amount: number | string;
  paymentType: string;
  referenceMonth: string | null;
  referenceYear: string | number | null;
  familyGroupId: string | null;
};

/** O que falta cobrar: mensalidades do mês, atrasos, seguros, matrículas e encomendas da loja por pagar. */
/** `schoolIds`: escopo multi-escola (null/omisso = todas). */
export async function loadPorReceberItems(
  supabase: SupabaseClient,
  referenceMonth: string,
  schoolIds?: string[] | null,
  /** Também quem ficou sem pagar o mês anterior e nem tem a mensalidade gerada (antigo separador «Mensalidades»). */
  opts: { includePreviousMonthMissing?: boolean } = {}
): Promise<PorReceberItem[]> {
  const [py, pm] = referenceMonth.split("-").map(Number);
  const prevDate = new Date(Date.UTC(py, pm - 2, 15));
  const previousMonth = `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, "0")}`;
  const [renewals, lateRows, pendingOrders, renewalsPrev] = await Promise.all([
    getRenewalsPending(supabase, referenceMonth, { schoolIds }),
    fetchAllPages<LateRow>((from, to) =>
      filterSchools(supabase
        .from("Payment")
        .select("id, studentId, amount, paymentType, referenceMonth, referenceYear, familyGroupId"), schoolIds)
        .eq("status", "LATE")
        .is("stripeInvoiceId", null)
        .in("paymentType", ["TUITION", "INSURANCE", "ENROLLMENT", "LOYALTY_EXIT"])
        .order("id")
        .range(from, to)
    ),
    loadOrders(supabase, { statuses: ["PENDING_PAYMENT"] }),
    opts.includePreviousMonthMissing ? getRenewalsPending(supabase, previousMonth, { schoolIds }) : Promise.resolve([]),
  ]);

  const items: PorReceberItem[] = [];
  const usedLate = new Set<string>();
  const monthKey = (studentId: string, ref: string | null) => `${studentId}|${String(ref ?? "").slice(0, 7)}`;
  const lateTuitionByKey = new Map(
    lateRows.filter((r) => r.paymentType === "TUITION").map((r) => [monthKey(r.studentId, r.referenceMonth), r])
  );

  // 1) Mensalidades do mês (quem ainda não pagou), com o valor do registo em atraso se já existir.
  for (const r of renewals) {
    const late = lateTuitionByKey.get(monthKey(r.studentId, referenceMonth));
    if (late) usedLate.add(late.id);
    items.push({
      key: late ? late.id : `new-${r.studentId}`,
      group: "month",
      kind: "TUITION",
      orderId: null,
      studentId: r.studentId,
      name: r.studentName,
      phone: null,
      what: r.familyGroupId ? `Mensalidade família · ${monthLabelPt(referenceMonth)}` : `Mensalidade · ${monthLabelPt(referenceMonth)}`,
      detail: r.planName,
      amount: late ? Number(late.amount) || 0 : r.priceMonthly,
      paymentId: late?.id ?? null,
      referenceMonth,
    });
  }

  // 1b) Mês anterior por pagar sem registo gerado (com registo, entra no passo 2 como atraso).
  for (const r of renewalsPrev) {
    if (lateTuitionByKey.has(monthKey(r.studentId, previousMonth))) continue;
    items.push({
      key: `new-${r.studentId}-${previousMonth}`,
      group: "older",
      kind: "TUITION",
      orderId: null,
      studentId: r.studentId,
      name: r.studentName,
      phone: null,
      what: r.familyGroupId ? `Mensalidade família · ${monthLabelPt(previousMonth)}` : `Mensalidade · ${monthLabelPt(previousMonth)}`,
      detail: r.planName,
      amount: r.priceMonthly,
      paymentId: null,
      referenceMonth: previousMonth,
    });
  }

  // 2) Restantes registos em atraso: mensalidades de outros meses, seguros e matrículas.
  for (const r of lateRows) {
    if (usedLate.has(r.id)) continue;
    const ref = r.referenceMonth ? String(r.referenceMonth).slice(0, 7) : null;
    const isTuition = r.paymentType === "TUITION";
    items.push({
      key: r.id,
      group: !isTuition ? "fees" : ref === referenceMonth ? "month" : "older",
      // Saída da fidelização entra como «taxa» (como a matrícula): pagamento único, sem meses.
      kind: r.paymentType === "INSURANCE" ? "INSURANCE" : r.paymentType === "ENROLLMENT" || r.paymentType === "LOYALTY_EXIT" ? "ENROLLMENT" : "TUITION",
      orderId: null,
      studentId: r.studentId,
      name: "",
      phone: null,
      what: isTuition
        ? `${r.familyGroupId ? "Mensalidade família" : "Mensalidade"} · ${ref ? monthLabelPt(ref) : "sem mês"}`
        : r.paymentType === "INSURANCE"
          ? `Seguro${r.referenceYear != null ? ` ${r.referenceYear}` : ""}`
          : r.paymentType === "LOYALTY_EXIT"
            ? "Saída da fidelização"
            : "Matrícula",
      detail: null,
      amount: Number(r.amount) || 0,
      paymentId: r.id,
      referenceMonth: ref,
    });
  }

  // 3) Encomendas da loja por pagar (pré-encomendas).
  for (const o of pendingOrders) {
    if (schoolIds && !schoolIds.includes(orderPaymentSchoolId(o.schoolId))) continue;
    const pieces = o.lines.reduce((a, l) => a + l.quantity, 0);
    const products = [...new Set(o.lines.map((l) => l.productName))].join(", ");
    items.push({
      key: `order-${o.id}`,
      group: "orders",
      kind: "ORDER",
      studentId: o.studentId ?? "",
      name: o.customerName ?? "",
      phone: o.customerPhone ?? null,
      what: `Encomenda ${orderReference(o.number)}`,
      detail: `${pieces} ${pieces === 1 ? "peça" : "peças"} · ${products}`,
      amount: Number(o.totalAmount) || 0,
      paymentId: null,
      referenceMonth: null,
      orderId: o.id,
    });
  }

  // Nomes e telefones
  const studentIds = [...new Set(items.map((i) => i.studentId).filter(Boolean))];
  const [students, profiles, pauses] = await Promise.all([
    inChunks(studentIds, async (ids) => (await supabase.from("Student").select("id, userId, status, paymentCode, paymentDueDay").in("id", ids)).data ?? []),
    inChunks(studentIds, async (ids) => (await supabase.from("StudentProfile").select("studentId, phone").in("studentId", ids)).data ?? []),
    loadPausesByStudent(supabase, studentIds),
  ]);
  const userIds = [...new Set(students.map((s) => s.userId))];
  const users = await inChunks(userIds, async (ids) => (await supabase.from("User").select("id, name, email").in("id", ids)).data ?? []);
  const userById = new Map(users.map((u) => [u.id, u]));
  const userOfStudent = new Map(students.map((s) => [s.id, userById.get(s.userId)]));
  const phoneOf = new Map(profiles.map((p) => [p.studentId, (p as { phone?: string | null }).phone ?? null]));
  // Atrasos antigos, seguros e matrículas: só alunos ativos/inadimplentes (como no «A tratar hoje»).
  const codeOf = new Map(students.map((s) => [s.id, (s as { paymentCode?: number | null }).paymentCode ?? null]));
  const statusOf = new Map(students.map((s) => [s.id, (s as { status?: string }).status ?? ""]));
  const dueDayOf = new Map(students.map((s) => [s.id, normalizeDueDay((s as { paymentDueDay?: number | null }).paymentDueDay)]));
  const now = new Date();
  const today = calendarDateLisbon(now);
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.kind !== "ORDER" && it.paymentId && !(it.group === "month" && it.referenceMonth === referenceMonth) && !["ATIVO", "INADIMPLENTE"].includes(statusOf.get(it.studentId) ?? "")) {
      items.splice(i, 1);
    }
  }
  for (const it of items) {
    const u = userOfStudent.get(it.studentId);
    if (!it.name) it.name = u?.name || u?.email || "—";
    it.phone = phoneOf.get(it.studentId) ?? it.phone ?? null;
    it.paymentRef = studentPaymentReference(codeOf.get(it.studentId) ?? null);
    if (it.kind === "TUITION" && it.referenceMonth && /^\d{4}-\d{2}$/.test(it.referenceMonth)) {
      const day = dueDayOf.get(it.studentId) ?? normalizeDueDay(null);
      it.dueDate = `${it.referenceMonth}-${String(day).padStart(2, "0")}`;
      it.exempt = statusOf.get(it.studentId) === "INATIVO" ? "inativo" : (pauses.get(it.studentId) ?? []).some((x) => isPauseActiveOn(x, today)) ? "em pausa" : null;
      it.overdue = !it.exempt && isPastDueDay(now, it.referenceMonth, day);
    }
  }
  const order = { older: 0, month: 1, fees: 2, orders: 3 } as const;
  items.sort((a, b) => order[a.group] - order[b.group] || a.name.localeCompare(b.name, "pt", { sensitivity: "base" }));

  return items;
}
