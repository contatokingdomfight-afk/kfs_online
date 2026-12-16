"use server";

import { getSchoolScope, scopedSchoolIds, isNetworkScope, schoolAccessErrorForStudent, schoolAccessErrorForRows, schoolIdForNewRecord } from "@/lib/school-scope";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { adminPermissionError } from "@/lib/permissions/assert";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadStudentPaymentRows, type StudentPaymentRow } from "@/lib/admin-student-payment-context";
import { searchStudentIdsByQuery } from "@/lib/admin-search-students";
import { getRenewalsPending, generateMonthlyPayments, type GenerateMonthlyPaymentsResult } from "@/lib/renewals";
import { clearGraceOnPaidPayment, startGracePeriodOnLatePayment } from "@/lib/payment-grace";
import { syncStudentPaymentStatus } from "@/lib/student-payment-status";
import { upsertTuitionPayment } from "@/lib/payment-tuition-upsert";
import { registerTuitionPaymentCore } from "@/lib/finance/register-tuition-core";
import { listConsecutiveReferenceMonths } from "@/lib/reference-month";
import { createFirstPaymentBundle } from "@/lib/first-payment-bundle";
import { renewStudentInsuranceCoverage } from "@/lib/renew-student-insurance-coverage";
import { getFamilyContext } from "@/lib/family-group";
import { familyGroupIdForTuition } from "@/lib/family-tuition";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/lib/retail/constants";
import { parseFinancePaymentMethodRequired } from "@/lib/finance-payment-method";
import { parseDecimalAmount } from "@/lib/parse-decimal-amount";
import { grantReferralRewardIfEligible } from "@/lib/referral-rewards";
import { confirmOrderPayment } from "@/app/admin/loja/encomendas/actions";
import {
  tuitionStartMonthFromCreatedAt,
  isTuitionMonthBeforeEnrollment,
} from "@/lib/student-tuition-start";

export type { StudentPaymentRow };

export type SearchStudentsForPaymentResult = { error: string } | { results: StudentPaymentRow[] };

/** Pesquisa alunos por nome, email ou telefone (perfil) para registar pagamento. */
export async function searchStudentsForPayment(
  query: string,
  referenceMonth: string
): Promise<SearchStudentsForPaymentResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:read");
  if (permErr) return { error: permErr };

  const q = query.trim();
  if (q.length < 2) {
    return { error: "Indica pelo menos 2 caracteres (nome, email ou telefone)." };
  }
  if (!/^\d{4}-\d{2}$/.test(referenceMonth)) {
    return { error: "Mês de referência inválido (use AAAA-MM)." };
  }

  const supabase = createAdminClient();

  const schoolIds = scopedSchoolIds(await getSchoolScope());
  let ids = await searchStudentIdsByQuery(supabase, q);
  if (schoolIds && ids.length > 0) {
    const { data: inScope } = await supabase.from("Student").select("id").in("id", ids).in("schoolId", schoolIds);
    ids = (inScope ?? []).map((s) => s.id as string);
  }
  const results = await loadStudentPaymentRows(supabase, ids, referenceMonth);
  results.sort((a, b) => (a.name || a.email || "").localeCompare(b.name || b.email || "", "pt"));

  return { results };
}

export type { GenerateMonthlyPaymentsResult };
export type CreatePaymentResult = { error?: string; voided?: boolean };

export async function createPayment(
  _prev: CreatePaymentResult | null,
  formData: FormData
): Promise<CreatePaymentResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const studentId = (formData.get("studentId") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForStudent(studentId); if (schoolErr) return { error: schoolErr }; }
  const amountStr = (formData.get("amount") as string)?.trim();
  const referenceMonth = (formData.get("referenceMonth") as string)?.trim();
  const status = formData.get("status") as string;
  const tuitionMonthsStr = (formData.get("tuitionMonths") as string)?.trim() || "1";

  if (!studentId) return { error: "Aluno é obrigatório." };
  const amount = parseDecimalAmount(amountStr);
  if (amount === null || amount < 0) return { error: "Valor inválido." };
  if (!referenceMonth || !/^\d{4}-\d{2}$/.test(referenceMonth)) return { error: "Mês de referência deve ser AAAA-MM." };
  if (status !== "PAID" && status !== "LATE") return { error: "Status inválido." };
  const tuitionMonths = parseInt(tuitionMonthsStr, 10);
  if (Number.isNaN(tuitionMonths) || tuitionMonths < 1 || tuitionMonths > 12) {
    return { error: "Número de meses deve ser entre 1 e 12." };
  }

  let paymentMethod: import("@/lib/finance-payment-method").FinancePaymentMethod | null = null;
  if (status === "PAID") {
    const parsed = parseFinancePaymentMethodRequired((formData.get("paymentMethod") as string) ?? "");
    if ("error" in parsed) return { error: parsed.error };
    paymentMethod = parsed.method;
  }

  const supabase = createAdminClient();
  const core = await registerTuitionPaymentCore(supabase, {
    studentId,
    amount,
    referenceMonth,
    status: status as "PAID" | "LATE",
    tuitionMonths,
    paymentMethod,
  });
  if (core.error) return { error: core.error };

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/admin/financeiro/novo");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/financeiro");
  redirect("/admin/financeiro");
}

export type QuickReceiveResult = { error?: string; success?: boolean };

/**
 * «Recebido» da lista «Por receber»: marca como pago um registo em atraso (`paymentId`)
 * ou regista a mensalidade do mês de quem ainda não tem registo (`studentId` + mês).
 */
export async function quickReceivePayment(input: {
  orderId?: string | null;
  paymentId?: string | null;
  studentId?: string | null;
  referenceMonth?: string | null;
  amount: number;
  paymentMethod: string;
}): Promise<QuickReceiveResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount < 0) return { error: "Valor inválido." };
  const parsedMethod = parseFinancePaymentMethodRequired(input.paymentMethod);
  if ("error" in parsedMethod) return { error: parsedMethod.error };

  if (input.orderId) {
    // Encomenda da loja: mesmo fluxo de Loja → Encomendas (cria a venda e marca como paga).
    const fd = new FormData();
    fd.set("orderId", input.orderId);
    fd.set("paymentMethod", parsedMethod.method);
    await confirmOrderPayment(fd);
    const supabase = createAdminClient();
    const { data: order } = await supabase.from("RetailOrder").select("status").eq("id", input.orderId).maybeSingle();
    if ((order as { status?: string } | null)?.status !== "PAID") return { error: "Não foi possível confirmar o pagamento desta encomenda." };
    revalidatePath("/admin/financeiro", "layout");
    return { success: true };
  }

  if (input.paymentId) {
    const fd = new FormData();
    fd.set("paymentId", input.paymentId);
    fd.set("amount", amount.toFixed(2));
    fd.set("paymentMethod", parsedMethod.method);
    return markPendingPaymentPaid(null, fd);
  }

  const studentId = input.studentId?.trim();
  const referenceMonth = input.referenceMonth?.trim() ?? "";
  if (!studentId) return { error: "Aluno é obrigatório." };
  { const schoolErr = await schoolAccessErrorForStudent(studentId); if (schoolErr) return { error: schoolErr }; }
  if (!/^\d{4}-\d{2}$/.test(referenceMonth)) return { error: "Mês de referência inválido." };

  const supabase = createAdminClient();
  const core = await registerTuitionPaymentCore(supabase, {
    studentId,
    amount,
    referenceMonth,
    status: "PAID",
    tuitionMonths: 1,
    paymentMethod: parsedMethod.method,
  });
  if (core.error) return { error: core.error };
  await grantReferralRewardIfEligible(supabase, studentId);

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/admin");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/financeiro");
  revalidatePath(`/admin/alunos/${studentId}`);
  return { success: true };
}

/** Remove mensalidade TUITION em atraso (ex.: bolsista, cobrança indevida). */
export async function voidLateTuition(
  _prev: CreatePaymentResult | null,
  formData: FormData
): Promise<CreatePaymentResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const studentId = (formData.get("studentId") as string)?.trim();
  const referenceMonth = (formData.get("referenceMonth") as string)?.trim();
  if (!studentId) return { error: "Aluno é obrigatório." };
  { const schoolErr = await schoolAccessErrorForStudent(studentId); if (schoolErr) return { error: schoolErr }; }
  if (!referenceMonth || !/^\d{4}-\d{2}$/.test(referenceMonth)) {
    return { error: "Mês de referência inválido." };
  }

  const supabase = createAdminClient();
  const { data: studentRow } = await supabase
    .from("Student")
    .select("id")
    .eq("id", studentId)
    .maybeSingle();
  if (!studentRow) return { error: "Aluno não encontrado." };

  const { data: lateRows, error: fetchErr } = await supabase
    .from("Payment")
    .select("id, status")
    .eq("studentId", studentId)
    .eq("referenceMonth", referenceMonth)
    .eq("paymentType", "TUITION")
    .eq("status", "LATE");
  if (fetchErr) return { error: fetchErr.message };
  if (!lateRows?.length) return { error: "Não há mensalidade em atraso para anular neste mês." };

  const ids = lateRows.map((r) => (r as { id: string }).id);
  const { error: delErr } = await supabase.from("Payment").delete().in("id", ids);
  if (delErr) return { error: delErr.message };

  // Perdoar a mensalidade equivale a "pagar": limpa carência/suspensão e, se for
  // titular de família, restaura os membros em cascata (mesmo caminho do pagamento real).
  await clearGraceOnPaidPayment(supabase, studentId);

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/admin/financeiro/novo");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/financeiro");
  redirect("/admin/financeiro");
}

/** @deprecated Use voidLateTuition */
export const voidErroneousLateTuition = voidLateTuition;

/** Lista de renovações pendentes (alunos com plano sem pagamento no mês). */
export async function getRenewalsPendingAction(referenceMonth: string) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return [];
  if (await adminPermissionError("admin:financeiro:read")) return [];
  const supabase = createAdminClient();
  return getRenewalsPending(supabase, referenceMonth, { schoolIds: scopedSchoolIds(await getSchoolScope()) });
}

/** Gera mensalidades do mês (Payment LATE) para todos os alunos com plano que ainda não têm pagamento. */
export async function generateMonthlyPaymentsAction(
  referenceMonth: string
): Promise<GenerateMonthlyPaymentsResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { created: 0, skipped: 0, error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { created: 0, skipped: 0, error: permErr };
  // Gera para todos os alunos da rede: só o Admin Geral.
  if (!isNetworkScope(await getSchoolScope())) return { created: 0, skipped: 0, error: "Só o Admin Geral pode gerar as mensalidades da rede." };
  const supabase = createAdminClient();
  const result = await generateMonthlyPayments(supabase, referenceMonth, { force: true });
  revalidatePath("/admin/financeiro", "layout");
  return result;
}

/** Wrapper para formulário: lê referenceMonth do formData. */
export async function generateMonthlyPaymentsFormAction(
  _prev: GenerateMonthlyPaymentsResult | null,
  formData: FormData
): Promise<GenerateMonthlyPaymentsResult> {
  const referenceMonth = (formData.get("referenceMonth") as string)?.trim() ?? "";
  return generateMonthlyPaymentsAction(referenceMonth);
}

/**
 * Remove duplicados históricos: LATE quando já existe PAID no mesmo mês; vários PAID ou vários LATE
 * para o mesmo par aluno+mês (mantém o registo mais antigo por createdAt).
 */
export async function dedupeDuplicatePaymentsAction(): Promise<void> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) redirect("/dashboard");
  if (!isNetworkScope(await getSchoolScope())) redirect("/admin/financeiro");

  const supabase = createAdminClient();
  const { data: rows, error } = await supabase
    .from("Payment")
    .select("id, studentId, status, referenceMonth, createdAt")
    .eq("paymentType", "TUITION");

  if (error) redirect(`/admin/financeiro?dedupedError=${encodeURIComponent(error.message)}`);

  type Row = { id: string; studentId: string; status: string; referenceMonth: string; createdAt: string | null };
  const list = (rows ?? []) as Row[];
  const groupKey = (sid: string, rm: string) => `${sid}\t${rm}`;
  const groups = new Map<string, Row[]>();
  for (const r of list) {
    const k = groupKey(r.studentId, r.referenceMonth);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }

  let removed = 0;
  for (const [, g] of groups) {
    const paids = g.filter((r) => r.status === "PAID");
    const lates = g.filter((r) => r.status === "LATE");

    if (paids.length > 0 && lates.length > 0) {
      const ids = lates.map((r) => r.id);
      const { error: delErr } = await supabase.from("Payment").delete().in("id", ids);
      if (delErr) redirect(`/admin/financeiro?dedupedError=${encodeURIComponent(delErr.message)}`);
      removed += ids.length;
    }

    const paids2 = g.filter((r) => r.status === "PAID");
    if (paids2.length > 1) {
      const sorted = [...paids2].sort(
        (a, b) =>
          new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime() || a.id.localeCompare(b.id)
      );
      const toDel = sorted.slice(1).map((r) => r.id);
      const { error: delErr } = await supabase.from("Payment").delete().in("id", toDel);
      if (delErr) redirect(`/admin/financeiro?dedupedError=${encodeURIComponent(delErr.message)}`);
      removed += toDel.length;
    }

    const lates2 = g.filter((r) => r.status === "LATE");
    if (paids.length === 0 && lates2.length > 1) {
      const sorted = [...lates2].sort(
        (a, b) =>
          new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime() || a.id.localeCompare(b.id)
      );
      const toDel = sorted.slice(1).map((r) => r.id);
      const { error: delErr } = await supabase.from("Payment").delete().in("id", toDel);
      if (delErr) redirect(`/admin/financeiro?dedupedError=${encodeURIComponent(delErr.message)}`);
      removed += toDel.length;
    }
  }

  revalidatePath("/admin/financeiro", "layout");
  redirect(`/admin/financeiro?deduped=${removed}`);
}

export type ExpenseActionResult = { error?: string; success?: boolean };

export type PaymentActionResult = { error?: string; success?: boolean };

function parsePaymentIds(formData: FormData): string[] {
  const raw =
    (formData.get("paymentIds") as string)?.trim() || (formData.get("id") as string)?.trim() || "";
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Remove um ou vários registos de pagamento (admin). */
export async function deleteAdminPayment(formData: FormData) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) redirect("/dashboard");

  const ids = parsePaymentIds(formData);
  if (ids.length === 0) return;
  if (await schoolAccessErrorForRows("Payment", ids)) redirect("/dashboard");

  const supabase = createAdminClient();
  const { data: rows, error: fetchErr } = await supabase
    .from("Payment")
    .select("id, studentId, stripeInvoiceId, paymentType, referenceMonth")
    .in("id", ids);
  if (fetchErr) {
    redirect(`/admin/financeiro?paymentError=${encodeURIComponent(fetchErr.message)}`);
  }
  if (!rows?.length) return;

  if (rows.some((r) => (r as { stripeInvoiceId?: string | null }).stripeInvoiceId)) {
    redirect(
      `/admin/financeiro?paymentError=${encodeURIComponent(
        "Não é possível apagar pagamentos ligados ao Stripe."
      )}`
    );
  }

  const studentIds = [...new Set(rows.map((r) => (r as { studentId: string }).studentId))];
  // Meses de mensalidade afetados: recriamos logo a seguir (LATE) para o aluno não "sumir"
  // da lista de pendentes até ao próximo cron.
  const tuitionMonths = [
    ...new Set(
      rows
        .filter((r) => (r as { paymentType: string }).paymentType === "TUITION")
        .map((r) => (r as { referenceMonth: string | null }).referenceMonth)
        .filter((m): m is string => Boolean(m))
    ),
  ];

  const { error: delErr } = await supabase.from("Payment").delete().in("id", ids);
  if (delErr) {
    redirect(`/admin/financeiro?paymentError=${encodeURIComponent(delErr.message)}`);
  }

  for (const referenceMonth of tuitionMonths) {
    await generateMonthlyPayments(supabase, referenceMonth, { force: true });
  }

  for (const studentId of studentIds) {
    await syncStudentPaymentStatus(supabase, studentId);
  }

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/financeiro");
}

export type MarkPendingPaymentPaidResult = { error?: string; success?: boolean };

/**
 * Regista o pagamento de UM registo «Em atraso» já existente (mensalidade, matrícula
 * ou seguro) — usado no modal rápido de «Registar pagamento» da lista de pendentes.
 * Aplica o efeito correto por tipo: mensalidade repõe carência/estado; matrícula
 * limpa a isenção; seguro renova a cobertura.
 */
export async function markPendingPaymentPaid(
  _prev: MarkPendingPaymentPaidResult | null,
  formData: FormData
): Promise<MarkPendingPaymentPaidResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const paymentId = (formData.get("paymentId") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForRows("Payment", paymentId ? [paymentId] : []); if (schoolErr) return { error: schoolErr }; }
  const amountStr = (formData.get("amount") as string)?.trim();
  if (!paymentId) return { error: "Pagamento inválido." };
  const amount = parseDecimalAmount(amountStr);
  if (amount === null || amount < 0) return { error: "Indica o valor pago (pode ser 0 em promoções/isenções)." };
  const parsedMethod = parseFinancePaymentMethodRequired((formData.get("paymentMethod") as string) ?? "");
  if ("error" in parsedMethod) return { error: parsedMethod.error };

  const supabase = createAdminClient();
  const { data: row, error: fetchErr } = await supabase
    .from("Payment")
    .select("id, studentId, paymentType, status, stripeInvoiceId")
    .eq("id", paymentId)
    .maybeSingle();
  if (fetchErr) return { error: fetchErr.message };
  if (!row) return { error: "Pagamento não encontrado." };
  if ((row as { stripeInvoiceId?: string | null }).stripeInvoiceId) {
    return { error: "Não é possível editar pagamentos ligados ao Stripe." };
  }
  if ((row as { status: string }).status !== "LATE") {
    return { error: "Este pagamento já não está em atraso." };
  }

  const studentId = (row as { studentId: string }).studentId;
  const paymentType = (row as { paymentType: string }).paymentType;

  const { error: updErr } = await supabase
    .from("Payment")
    .update({ amount: amount.toFixed(2), status: "PAID", paymentMethod: parsedMethod.method })
    .eq("id", paymentId);
  if (updErr) return { error: updErr.message };

  if (paymentType === "TUITION") {
    await clearGraceOnPaidPayment(supabase, studentId);
    await syncStudentPaymentStatus(supabase, studentId);
    await grantReferralRewardIfEligible(supabase, studentId);
  } else if (paymentType === "ENROLLMENT") {
    await supabase.from("Student").update({ enrollmentFeeWaived: false }).eq("id", studentId);
  } else if (paymentType === "INSURANCE") {
    const renew = await renewStudentInsuranceCoverage(supabase, studentId, dbUser.id);
    if (renew.error) return { error: renew.error };
  }

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/admin");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/financeiro");
  revalidatePath(`/admin/alunos/${studentId}`);
  revalidatePath(`/coach/alunos/${studentId}`);
  return { success: true };
}

export type RegisterFamilyMemberTuitionResult = { error?: string; success?: boolean };

/**
 * Regista a mensalidade individual de UM MEMBRO (não-titular) de um plano família
 * para um mês. Cria/actualiza o Payment PAID do membro com o valor indicado e, quando
 * esse valor > 0, reduz a mensalidade combinada LATE do titular pelo mesmo valor —
 * o total da família mantém-se (ex.: 99€ do titular → regista 49,50€ na filha →
 * titular passa a 49,50€). Usado quando o titular escolhe pagar só a parte de um membro.
 */
export async function registerFamilyMemberTuition(
  _prev: RegisterFamilyMemberTuitionResult | null,
  formData: FormData
): Promise<RegisterFamilyMemberTuitionResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const memberStudentId = (formData.get("memberStudentId") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForStudent(memberStudentId); if (schoolErr) return { error: schoolErr }; }
  const referenceMonth = (formData.get("referenceMonth") as string)?.trim();
  const amountStr = (formData.get("amount") as string)?.trim();
  if (!memberStudentId) return { error: "Aluno inválido." };
  if (!referenceMonth || !/^\d{4}-\d{2}$/.test(referenceMonth)) return { error: "Mês inválido." };
  const amount = parseDecimalAmount(amountStr);
  if (amount === null || amount < 0) return { error: "Indica o valor (pode ser 0 se coberto pelo titular)." };
  const parsedMethod = parseFinancePaymentMethodRequired((formData.get("paymentMethod") as string) ?? "");
  if ("error" in parsedMethod) return { error: parsedMethod.error };

  const supabase = createAdminClient();
  const ctx = await getFamilyContext(supabase, memberStudentId);
  if (!ctx) return { error: "Este aluno não pertence a um plano família." };
  if (ctx.isTitular) {
    return { error: "Este aluno é o titular — regista a mensalidade na linha combinada dele." };
  }

  // 1) Regista a mensalidade do membro como PAID (associada ao grupo).
  const paid = await upsertTuitionPayment(supabase, {
    studentId: memberStudentId,
    referenceMonth,
    amount,
    status: "PAID",
    familyGroupId: ctx.group.id,
    paymentMethod: parsedMethod.method,
  });
  if (paid.error) return { error: paid.error };
  await clearGraceOnPaidPayment(supabase, memberStudentId);
  await syncStudentPaymentStatus(supabase, memberStudentId);

  // 2) Reduz a mensalidade combinada LATE do titular pelo valor cobrado ao membro.
  if (amount > 0) {
    const { data: titularRows } = await supabase
      .from("Payment")
      .select("id, amount")
      .eq("studentId", ctx.billingStudentId)
      .eq("referenceMonth", referenceMonth)
      .eq("paymentType", "TUITION")
      .eq("status", "LATE")
      .limit(1);
    const titularRow = (titularRows ?? [])[0] as { id: string; amount: number } | undefined;
    if (titularRow) {
      const reduced = Math.max(0, Math.round((Number(titularRow.amount) - amount) * 100) / 100);
      await supabase.from("Payment").update({ amount: reduced.toFixed(2) }).eq("id", titularRow.id);
    }
  }

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/admin");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/financeiro");
  revalidatePath(`/admin/alunos/${memberStudentId}`);
  revalidatePath(`/coach/alunos/${memberStudentId}`);
  revalidatePath(`/admin/alunos/${ctx.billingStudentId}`);
  return { success: true };
}

/** Atualiza valor, estado e forma de pagamento de um registo existente. */
export async function updateAdminPayment(
  _prev: PaymentActionResult | null,
  formData: FormData
): Promise<PaymentActionResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const id = (formData.get("id") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForRows("Payment", id ? [id] : []); if (schoolErr) return { error: schoolErr }; }
  const amountStr = (formData.get("amount") as string)?.trim();
  const status = (formData.get("status") as string)?.trim();
  if (!id) return { error: "ID em falta." };

  const amount = parseDecimalAmount(amountStr);
  if (amount === null || amount < 0) return { error: "Valor inválido." };
  if (status !== "PAID" && status !== "LATE") return { error: "Estado inválido." };

  let paymentMethod: import("@/lib/finance-payment-method").FinancePaymentMethod | null = null;
  if (status === "PAID") {
    const parsed = parseFinancePaymentMethodRequired((formData.get("paymentMethod") as string) ?? "");
    if ("error" in parsed) return { error: parsed.error };
    paymentMethod = parsed.method;
  }

  const supabase = createAdminClient();
  const { data: existing, error: fetchErr } = await supabase
    .from("Payment")
    .select("id, studentId, paymentType, referenceMonth, stripeInvoiceId, status")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return { error: fetchErr.message };
  if (!existing) return { error: "Pagamento não encontrado." };
  if ((existing as { stripeInvoiceId?: string | null }).stripeInvoiceId) {
    return { error: "Não é possível editar pagamentos ligados ao Stripe." };
  }

  const studentId = (existing as { studentId: string }).studentId;
  const referenceMonth = (existing as { referenceMonth?: string | null }).referenceMonth ?? null;

  const { error: upErr } = await supabase
    .from("Payment")
    .update({
      amount: amount.toFixed(2),
      status,
      paymentMethod: status === "PAID" ? paymentMethod : null,
    })
    .eq("id", id);
  if (upErr) return { error: upErr.message };

  const wasAlreadyPaid = (existing as { status: string }).status === "PAID";
  const paymentType = (existing as { paymentType: string }).paymentType;

  if (status === "LATE" && referenceMonth) {
    await startGracePeriodOnLatePayment(supabase, studentId, referenceMonth);
  } else if (status === "PAID") {
    await clearGraceOnPaidPayment(supabase, studentId);
    if (!wasAlreadyPaid && paymentType === "TUITION") {
      await grantReferralRewardIfEligible(supabase, studentId);
    }
  }

  await syncStudentPaymentStatus(supabase, studentId);

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/financeiro");
  return { success: true };
}

function parseDateOnly(s: string): string | null {
  const t = s.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  return t;
}

export async function createFinancialExpense(
  _prev: ExpenseActionResult | null,
  formData: FormData
): Promise<ExpenseActionResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const amountStr = (formData.get("amount") as string)?.trim();
  const description = (formData.get("description") as string)?.trim() ?? "";
  const occurredOn = parseDateOnly((formData.get("occurredOn") as string) ?? "");
  if (!description) return { error: "Descrição é obrigatória." };
  const amount = parseFloat(amountStr ?? "");
  if (Number.isNaN(amount) || amount <= 0) return { error: "Indica um valor positivo." };
  if (!occurredOn) return { error: "Data inválida (AAAA-MM-DD)." };
  const kindRaw = (formData.get("kind") as string)?.trim();
  const kind = kindRaw === "FIXED" || kindRaw === "VARIABLE" ? kindRaw : "VARIABLE";
  const categoryRaw = (formData.get("category") as string)?.trim();
  const category: ExpenseCategory = EXPENSE_CATEGORIES.includes(categoryRaw as ExpenseCategory)
    ? (categoryRaw as ExpenseCategory)
    : "OTHER";
  const parsedMethod = parseFinancePaymentMethodRequired((formData.get("paymentMethod") as string) ?? "");
  if ("error" in parsedMethod) return { error: parsedMethod.error };

  const newSchool = await schoolIdForNewRecord();
  if (newSchool.error) return { error: newSchool.error };
  const supabase = createAdminClient();
  const id = crypto.randomUUID();
  const { error } = await supabase.from("FinancialExpense").insert({
    id,
    schoolId: newSchool.schoolId,
    amount: amount.toFixed(2),
    description,
    occurredOn,
    kind,
    category,
    paymentMethod: parsedMethod.method,
  });
  if (error) return { error: error.message };
  revalidatePath("/admin/financeiro", "layout");
  return { success: true };
}

export type ExpenseBatchItem = {
  description: string;
  amount: number;
  category: string;
  kind: string;
  paymentMethod: string;
};

/** Lança várias despesas de uma vez (ex.: «Repetir despesas fixas do mês passado»). */
export async function createFinancialExpensesBatch(
  items: ExpenseBatchItem[],
  occurredOnRaw: string
): Promise<ExpenseActionResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const occurredOn = parseDateOnly(occurredOnRaw ?? "");
  if (!occurredOn) return { error: "Data inválida (AAAA-MM-DD)." };
  if (!Array.isArray(items) || items.length === 0) return { error: "Escolhe pelo menos uma despesa." };
  if (items.length > 50) return { error: "Demasiadas despesas de uma vez." };

  const rows = [];
  for (const it of items) {
    const description = String(it.description ?? "").trim();
    const amount = Number(it.amount);
    if (!description) return { error: "Há uma despesa sem descrição." };
    if (!Number.isFinite(amount) || amount <= 0) return { error: `Valor inválido em «${description}».` };
    const parsedMethod = parseFinancePaymentMethodRequired(it.paymentMethod);
    if ("error" in parsedMethod) return { error: `${parsedMethod.error} («${description}»)` };
    rows.push({
      id: crypto.randomUUID(),
      amount: amount.toFixed(2),
      description,
      occurredOn,
      kind: it.kind === "FIXED" ? "FIXED" : "VARIABLE",
      category: EXPENSE_CATEGORIES.includes(it.category as ExpenseCategory) ? it.category : "OTHER",
      paymentMethod: parsedMethod.method,
    });
  }

  const newSchool = await schoolIdForNewRecord();
  if (newSchool.error) return { error: newSchool.error };
  for (const r of rows) (r as { schoolId?: string | null }).schoolId = newSchool.schoolId;
  const supabase = createAdminClient();
  const { error } = await supabase.from("FinancialExpense").insert(rows);
  if (error) return { error: error.message };
  revalidatePath("/admin/financeiro", "layout");
  return { success: true };
}

export async function updateFinancialExpense(
  _prev: ExpenseActionResult | null,
  formData: FormData
): Promise<ExpenseActionResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const id = (formData.get("id") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForRows("FinancialExpense", id ? [id] : []); if (schoolErr) return { error: schoolErr }; }
  const amountStr = (formData.get("amount") as string)?.trim();
  const description = (formData.get("description") as string)?.trim() ?? "";
  const occurredOn = parseDateOnly((formData.get("occurredOn") as string) ?? "");
  if (!id) return { error: "ID em falta." };
  if (!description) return { error: "Descrição é obrigatória." };
  const amount = parseFloat(amountStr ?? "");
  if (Number.isNaN(amount) || amount <= 0) return { error: "Indica um valor positivo." };
  if (!occurredOn) return { error: "Data inválida (AAAA-MM-DD)." };
  const kindRaw = (formData.get("kind") as string)?.trim();
  const kind = kindRaw === "FIXED" || kindRaw === "VARIABLE" ? kindRaw : "VARIABLE";
  const categoryRaw = (formData.get("category") as string)?.trim();
  const category: ExpenseCategory = EXPENSE_CATEGORIES.includes(categoryRaw as ExpenseCategory)
    ? (categoryRaw as ExpenseCategory)
    : "OTHER";
  const parsedMethod = parseFinancePaymentMethodRequired((formData.get("paymentMethod") as string) ?? "");
  if ("error" in parsedMethod) return { error: parsedMethod.error };

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("FinancialExpense")
    .update({
      amount: amount.toFixed(2),
      description,
      occurredOn,
      kind,
      category,
      paymentMethod: parsedMethod.method,
    })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/admin/financeiro/relatorio");
  return { success: true };
}

export async function deleteFinancialExpense(formData: FormData) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) redirect("/dashboard");
  const id = (formData.get("id") as string)?.trim();
  if (!id) return;
  if (await schoolAccessErrorForRows("FinancialExpense", [id])) redirect("/dashboard");
  const supabase = createAdminClient();
  const { error } = await supabase.from("FinancialExpense").delete().eq("id", id);
  if (error) {
    redirect(`/admin/financeiro?expenseError=${encodeURIComponent(error.message)}`);
  }
  revalidatePath("/admin/financeiro", "layout");
}

export type ManualRevenueActionResult = { error?: string; success?: boolean };

export async function createManualRevenue(
  _prev: ManualRevenueActionResult | null,
  formData: FormData
): Promise<ManualRevenueActionResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const amountStr = (formData.get("amount") as string)?.trim();
  const description = (formData.get("description") as string)?.trim() ?? "";
  const occurredOn = parseDateOnly((formData.get("occurredOn") as string) ?? "");
  if (!description) return { error: "Descrição é obrigatória." };
  const amount = parseFloat(amountStr ?? "");
  if (Number.isNaN(amount) || amount <= 0) return { error: "Indica um valor positivo." };
  if (!occurredOn) return { error: "Data inválida (AAAA-MM-DD)." };
  const parsedMethod = parseFinancePaymentMethodRequired((formData.get("paymentMethod") as string) ?? "");
  if ("error" in parsedMethod) return { error: parsedMethod.error };

  const newSchool = await schoolIdForNewRecord();
  if (newSchool.error) return { error: newSchool.error };
  const supabase = createAdminClient();
  const id = crypto.randomUUID();
  const { error } = await supabase.from("FinancialRevenue").insert({
    id,
    schoolId: newSchool.schoolId,
    amount: amount.toFixed(2),
    description,
    occurredOn,
    paymentMethod: parsedMethod.method,
  });
  if (error) return { error: error.message };
  revalidatePath("/admin/financeiro", "layout");
  return { success: true };
}

export async function deleteManualRevenue(formData: FormData) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) redirect("/dashboard");
  const id = (formData.get("id") as string)?.trim();
  if (!id) return;
  if (await schoolAccessErrorForRows("FinancialRevenue", [id])) redirect("/dashboard");
  const supabase = createAdminClient();
  const { error } = await supabase.from("FinancialRevenue").delete().eq("id", id);
  if (error) {
    redirect(`/admin/financeiro?revenueError=${encodeURIComponent(error.message)}`);
  }
  revalidatePath("/admin/financeiro", "layout");
}

export type AdvanceTuitionPaymentsResult = { error?: string; success?: boolean; monthsPaid?: number };

/** Regista N meses consecutivos de mensalidade como PAID (pagamento antecipado). */
export async function createAdvanceTuitionPayments(
  _prev: AdvanceTuitionPaymentsResult | null,
  formData: FormData
): Promise<AdvanceTuitionPaymentsResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const studentId = (formData.get("studentId") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForStudent(studentId); if (schoolErr) return { error: schoolErr }; }
  const startMonth = (formData.get("startMonth") as string)?.trim();
  const monthsStr = (formData.get("months") as string)?.trim();
  const amountStr = (formData.get("amountPerMonth") as string)?.trim();

  if (!studentId) return { error: "Aluno é obrigatório." };
  if (!startMonth || !/^\d{4}-\d{2}$/.test(startMonth)) return { error: "Mês inicial inválido (AAAA-MM)." };
  const months = parseInt(monthsStr ?? "", 10);
  if (Number.isNaN(months) || months < 1 || months > 12) return { error: "Número de meses deve ser entre 1 e 12." };
  const amountPerMonth = parseFloat(amountStr ?? "");
  if (Number.isNaN(amountPerMonth) || amountPerMonth < 0) return { error: "Valor por mês inválido." };
  const parsedMethod = parseFinancePaymentMethodRequired((formData.get("paymentMethod") as string) ?? "");
  if ("error" in parsedMethod) return { error: parsedMethod.error };

  const supabase = createAdminClient();
  const monthList = listConsecutiveReferenceMonths(startMonth, months);

  for (const referenceMonth of monthList) {
    const result = await upsertTuitionPayment(supabase, {
      studentId,
      referenceMonth,
      amount: amountPerMonth,
      status: "PAID",
      paymentMethod: parsedMethod.method,
    });
    if (result.error) {
      return { error: `${referenceMonth}: ${result.error}` };
    }
  }

  await clearGraceOnPaidPayment(supabase, studentId);
  await syncStudentPaymentStatus(supabase, studentId);

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/admin/financeiro/antecipado");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/financeiro");
  return { success: true, monthsPaid: months };
}

export type CreateFirstPaymentResult = { error?: string };

/** Primeiro pagamento do aluno: mensalidade + matrícula (opcional) + seguro (obrigatório). */
export async function createFirstPayment(
  _prev: CreateFirstPaymentResult | null,
  formData: FormData
): Promise<CreateFirstPaymentResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const studentId = (formData.get("studentId") as string)?.trim();
  { const schoolErr = await schoolAccessErrorForStudent(studentId); if (schoolErr) return { error: schoolErr }; }
  const referenceMonth = (formData.get("referenceMonth") as string)?.trim();
  const tuitionStr = (formData.get("tuitionAmount") as string)?.trim();
  const tuitionMonthsStr = (formData.get("tuitionMonths") as string)?.trim() || "1";
  const referenceYear = (formData.get("referenceYear") as string)?.trim() || new Date().getFullYear().toString();
  const includeEnrollment = formData.get("includeEnrollment") === "on";
  const includeInsurance = formData.get("includeInsurance") === "on";

  if (!studentId) return { error: "Aluno é obrigatório." };
  const tuitionAmount = parseFloat(tuitionStr ?? "");
  if (Number.isNaN(tuitionAmount) || tuitionAmount < 0) return { error: "Valor da mensalidade inválido." };
  const tuitionMonths = parseInt(tuitionMonthsStr, 10);
  if (Number.isNaN(tuitionMonths) || tuitionMonths < 1 || tuitionMonths > 12) {
    return { error: "Número de meses deve ser entre 1 e 12." };
  }
  const parsedMethod = parseFinancePaymentMethodRequired((formData.get("paymentMethod") as string) ?? "");
  if ("error" in parsedMethod) return { error: parsedMethod.error };

  const supabase = createAdminClient();
  const result = await createFirstPaymentBundle(supabase, {
    studentId,
    referenceMonth,
    tuitionAmount,
    tuitionMonths,
    includeEnrollment,
    includeInsurance,
    referenceYear,
    adminUserId: dbUser.id,
    paymentMethod: parsedMethod.method,
  });
  if (result.error) return { error: result.error };

  await clearGraceOnPaidPayment(supabase, studentId);
  await syncStudentPaymentStatus(supabase, studentId);

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/admin/financeiro/primeiro-pagamento");
  revalidatePath("/admin/financeiro/novo");
  revalidatePath(`/admin/alunos/${studentId}`);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/financeiro");
  revalidatePath("/escolher-plano");
  redirect("/admin/financeiro");
}

export type CashDepositActionResult = { error?: string; success?: boolean };

/** Regista depósito de espécie na conta bancária (movimento interno, não é receita). */
export async function createCashDeposit(
  _prev: CashDepositActionResult | null,
  formData: FormData
): Promise<CashDepositActionResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const amountStr = (formData.get("amount") as string)?.trim();
  const description = (formData.get("description") as string)?.trim() || "Depósito de espécie na conta";
  const occurredOn = parseDateOnly((formData.get("occurredOn") as string) ?? "");
  const amount = parseFloat(amountStr ?? "");
  if (Number.isNaN(amount) || amount <= 0) return { error: "Indica um valor positivo." };
  if (!occurredOn) return { error: "Data inválida (AAAA-MM-DD)." };

  const newSchool = await schoolIdForNewRecord();
  if (newSchool.error) return { error: newSchool.error };
  const supabase = createAdminClient();
  const { error } = await supabase.from("TreasuryMovement").insert({
    id: crypto.randomUUID(),
    schoolId: newSchool.schoolId,
    kind: "CASH_DEPOSIT",
    amount: amount.toFixed(2),
    occurredOn,
    description,
    createdByUserId: dbUser.id,
  });
  if (error) {
    if (/TreasuryMovement|relation|does not exist/i.test(error.message)) {
      return { error: "Tabela TreasuryMovement em falta — aplica a migração treasury_cash_deposit.sql no Supabase." };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/financeiro", "layout");
  return { success: true };
}

export async function deleteCashDeposit(formData: FormData) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) redirect("/dashboard");
  const id = (formData.get("id") as string)?.trim();
  if (!id) return;
  if (await schoolAccessErrorForRows("TreasuryMovement", [id])) redirect("/dashboard");
  const supabase = createAdminClient();
  const { error } = await supabase.from("TreasuryMovement").delete().eq("id", id).eq("kind", "CASH_DEPOSIT");
  if (error) {
    redirect(`/admin/financeiro?depositError=${encodeURIComponent(error.message)}`);
  }
  revalidatePath("/admin/financeiro", "layout");
}

export type UndoQuickReceiveResult = { error?: string; success?: boolean };

/**
 * «Desfazer» logo a seguir a «Recebido» (só mensalidades): volta a pôr a mensalidade em atraso com o valor que tinha.
 * Só aceita pagamentos marcados há menos de 10 minutos, sem Stripe nem Revolut.
 */
export async function undoQuickReceive(input: {
  paymentId?: string | null;
  studentId: string;
  referenceMonth?: string | null;
  previousAmount: number;
}): Promise<UndoQuickReceiveResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };
  const schoolErr = await schoolAccessErrorForStudent(input.studentId);
  if (schoolErr) return { error: schoolErr };

  const supabase = createAdminClient();
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  let query = supabase
    .from("Payment")
    .select("id, studentId, status, paymentType, paidAt, stripeInvoiceId, revolutOrderId")
    .eq("status", "PAID")
    .eq("paymentType", "TUITION")
    .gte("paidAt", since);
  if (input.paymentId) query = query.eq("id", input.paymentId);
  else if (input.referenceMonth && /^\d{4}-\d{2}$/.test(input.referenceMonth)) {
    query = query.eq("studentId", input.studentId).like("referenceMonth", `${input.referenceMonth}%`);
  } else return { error: "Pagamento inválido." };
  const { data: rows, error } = await query.order("paidAt", { ascending: false }).limit(1);
  if (error) return { error: error.message };
  const row = rows?.[0] as { id: string; studentId: string; stripeInvoiceId: string | null; revolutOrderId: string | null } | undefined;
  if (!row) return { error: "Já não dá para desfazer (passaram mais de 10 minutos). Usa Pagamentos e receitas." };
  if (row.stripeInvoiceId || row.revolutOrderId) return { error: "Pagamento online: não se desfaz aqui." };

  const prev = Number(input.previousAmount);
  const { error: updErr } = await supabase
    .from("Payment")
    .update({ status: "LATE", paymentMethod: null, ...(Number.isFinite(prev) && prev >= 0 ? { amount: prev.toFixed(2) } : {}) })
    .eq("id", row.id);
  if (updErr) return { error: updErr.message };
  await syncStudentPaymentStatus(supabase, row.studentId);

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath("/admin");
  revalidatePath("/dashboard/financeiro");
  revalidatePath(`/admin/alunos/${row.studentId}`);
  return { success: true };
}
