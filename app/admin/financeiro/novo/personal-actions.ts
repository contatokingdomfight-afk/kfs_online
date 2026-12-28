"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { parseFinancePaymentMethodRequired } from "@/lib/finance-payment-method";
import { todayYmdLisbon } from "@/lib/lisbon-payment-dates";
import { parseDecimalAmount } from "@/lib/parse-decimal-amount";
import { adminPermissionError } from "@/lib/permissions/assert";
import { loadPersonalCoachOptions } from "@/lib/personal-training";
import { schoolAccessErrorForStudent } from "@/lib/school-scope";
import { createAdminClient } from "@/lib/supabase/admin";

export type PersonalPackResult = { error?: string } | null;

/** Regista um pacote de aulas personal: pagamento + professor e percentagem fixados nesse dia. */
export async function registerPersonalPack(_prev: PersonalPackResult, formData: FormData): Promise<PersonalPackResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };

  const studentId = String(formData.get("studentId") ?? "").trim();
  const coachId = String(formData.get("coachId") ?? "").trim();
  const paidOn = String(formData.get("paidOn") ?? "");
  if (!studentId) return { error: "Aluno é obrigatório." };
  const schoolErr = await schoolAccessErrorForStudent(studentId);
  if (schoolErr) return { error: schoolErr };
  const amount = parseDecimalAmount(String(formData.get("amount") ?? ""));
  if (amount === null || amount <= 0) return { error: "Indica o valor do pacote." };
  if (!coachId) return { error: "Escolhe o professor." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(Date.parse(paidOn)) || paidOn > todayYmdLisbon()) return { error: "Data de recebimento inválida." };
  const method = parseFinancePaymentMethodRequired(String(formData.get("paymentMethod") ?? ""));
  if ("error" in method) return { error: method.error };

  const db = createAdminClient();
  const { data: student } = await db.from("Student").select("schoolId").eq("id", studentId).maybeSingle();
  const schoolId = (student?.schoolId as string | null) ?? null;
  if (!schoolId) return { error: "Aluno não encontrado." };
  // A percentagem vem sempre da ficha do professor, nunca do formulário.
  const coach = ((await loadPersonalCoachOptions(db, [schoolId])).get(schoolId) ?? []).find((o) => o.id === coachId);
  if (!coach) return { error: "Este professor não tem percentagem de aulas personal nesta escola." };

  const month = paidOn.slice(0, 7);
  const { data: payout } = await db
    .from("CoachPayout")
    .select("status")
    .eq("coachId", coachId)
    .eq("schoolId", schoolId)
    .eq("referenceMonth", month)
    .maybeSingle();
  if (payout?.status === "PAID") {
    return { error: `Já pagaste a ${coach.name} o mês ${month}. Anula esse pagamento em Financeiro › Pagar antes de juntar este pacote.` };
  }

  const paymentId = crypto.randomUUID();
  const { error } = await db.from("Payment").insert({
    id: paymentId,
    studentId,
    amount: amount.toFixed(2),
    status: "PAID",
    paymentType: "EXTRA_SESSION",
    referenceMonth: month,
    paymentMethod: method.method,
    // Meio-dia: o dia é o mesmo em Lisboa e em UTC.
    paidAt: `${paidOn}T12:00:00Z`,
  });
  if (error) return { error: "Não foi possível registar o pagamento." };
  const { error: shareErr } = await db
    .from("PaymentPersonalShare")
    .insert({ paymentId, coachId, sharePct: coach.sharePct, createdByUserId: dbUser.id });
  if (shareErr) {
    // Sem a parte do professor as contas ficariam erradas: desfaz o pagamento.
    await db.from("Payment").delete().eq("id", paymentId);
    return { error: "Não foi possível registar a parte do professor. Nada ficou gravado." };
  }

  revalidatePath("/admin/financeiro", "layout");
  revalidatePath(`/admin/alunos/${studentId}`, "layout");
  revalidatePath("/coach/financeiro");
  revalidatePath("/dashboard/financeiro");
  redirect("/admin/financeiro");
}
