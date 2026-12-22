import { NextRequest, NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron/authorize-cron";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncAllRevolutConnections } from "@/lib/revolut/reconcile";
import { syncRevolutFees } from "@/lib/revolut/fees";

/**
 * Cron diário de segurança: lê os movimentos da conta de cada escola mesmo que algum aviso automático falhe,
 * e regista as taxas da Revolut dos pagamentos online já liquidados (aparecem no Extrato).
 */
export async function GET(request: NextRequest) {
  if (!authorizeCronRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  const bank = await syncAllRevolutConnections(admin);
  const fees = await syncRevolutFees(admin).catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }));
  return NextResponse.json({ bank, fees });
}
