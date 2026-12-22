"use server";

import { revalidatePath } from "next/cache";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { adminPermissionError } from "@/lib/permissions/assert";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncRevolutFees } from "@/lib/revolut/fees";
import { getSchoolScope, schoolIdForNewRecord, scopedSchoolIds } from "@/lib/school-scope";
import { getTreasuryBalances } from "@/lib/cash-balance";
import { currentReferenceMonthLisbon } from "@/lib/lisbon-payment-dates";

export type FeeSyncState = { message?: string; error?: string };

/** «Ler taxas da Revolut agora»: o mesmo que o cron diário faz. */
export async function syncRevolutFeesNow(_prev: FeeSyncState | null): Promise<FeeSyncState> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };
  try {
    const r = await syncRevolutFees(createAdminClient());
    revalidatePath("/admin/financeiro", "layout");
    const eur = r.total.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const parts = [
      r.recorded ? `${r.recorded} ${r.recorded === 1 ? "taxa registada" : "taxas registadas"} (${eur} €)` : "Sem taxas novas",
      r.pending ? `${r.pending} ainda por liquidar na Revolut` : "",
      r.errors ? `${r.errors} com erro` : "",
    ].filter(Boolean);
    return { message: parts.join(" · ") + "." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não foi possível ler as taxas." };
  }
}

export type SaveReconciliationResult = { ok?: boolean; error?: string };

/** Guarda o acerto (saldo da Revolut vs. conta na plataforma): serve para o aviso «Banco não acertado há X dias». */
export async function saveBankReconciliation(bankBalance: number): Promise<SaveReconciliationResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await adminPermissionError("admin:financeiro:write");
  if (permErr) return { error: permErr };
  if (!Number.isFinite(bankBalance)) return { error: "Valor inválido." };
  const newSchool = await schoolIdForNewRecord();
  if (newSchool.error) return { error: newSchool.error };
  const admin = createAdminClient();
  // O saldo da plataforma é recalculado aqui (não se confia no valor do browser).
  const treasury = await getTreasuryBalances(admin, currentReferenceMonthLisbon(new Date()), scopedSchoolIds(await getSchoolScope()));
  const platform = Math.round(treasury.caixaBankTotal * 100) / 100;
  const { error } = await admin.from("BankReconciliation").insert({
    schoolId: newSchool.schoolId,
    bankBalance: bankBalance.toFixed(2),
    platformBalance: platform.toFixed(2),
    difference: (bankBalance - platform).toFixed(2),
    createdByUserId: dbUser.id,
  });
  if (error) return { error: "Não foi possível guardar o acerto." };
  revalidatePath("/admin/financeiro", "layout");
  return { ok: true };
}
