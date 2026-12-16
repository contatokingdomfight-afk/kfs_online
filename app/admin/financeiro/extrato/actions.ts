"use server";

import { revalidatePath } from "next/cache";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { adminPermissionError } from "@/lib/permissions/assert";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncRevolutFees } from "@/lib/revolut/fees";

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
