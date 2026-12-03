import { NextRequest, NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron/authorize-cron";
import { runTournamentDaily } from "@/lib/fighter/arena/tournament.server";

/**
 * Cron diário do torneio da Arena: sorteia, fecha fases e avisa os alunos (mesmo que ninguém abra
 * a Arena), e a 2 dias do fim de cada fase avisa quem vai atrás. Idempotente.
 *
 * GET /api/cron/arena-tournament
 *   Authorization: Bearer <CRON_SECRET>
 */
export async function GET(request: NextRequest) {
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const res = await runTournamentDaily();
    return NextResponse.json({ ok: true, ...res });
  } catch (e) {
    console.error("[cron arena-tournament]", e);
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "erro" }, { status: 500 });
  }
}
