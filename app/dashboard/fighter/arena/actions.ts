"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { createInAppNotification } from "@/lib/notifications/in-app";
import { ARENA_DAILY_SCORED_MATCHES, ARENA_MIN_DURATION_SEC, arenaPoints, cpuTierStatus, getCpuTier } from "@/lib/fighter/arena/config";
import { canChallenge, countScoredToday, loadCpuLadder } from "@/lib/fighter/arena/arena.server";
import type { ArenaResult } from "@/lib/fighter/arena/engine";
import type { ArenaFinishResponse } from "@/components/fighter/arena/ArenaGame";

export type ArenaMatchContext = { mode: "CPU"; cpuTier: number } | { mode: "DESAFIO"; opponentId: string };

const int = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

/**
 * Grava um combate da Arena. O jogo corre no telemóvel, por isso tudo é validado aqui:
 * resultado coerente, duração plausível, nível da CPU desbloqueado, adversário da mesma escola e escalão,
 * e só os primeiros combates do dia dão Pontos de Arena.
 */
export async function recordArenaMatch(ctx: ArenaMatchContext, result: ArenaResult): Promise<ArenaFinishResponse> {
  const studentId = await getCurrentStudentId();
  if (!studentId) return { points: 0, error: "Sessão inválida." };
  const db = getAdminClientOrNull().client;
  if (!db) return { points: 0, error: "Configuração do servidor em falta." };

  const won = !!result?.won;
  const rw = int(result?.roundsWon, 3), rl = int(result?.roundsLost, 3);
  const coherent = won ? rw === 2 && rl <= 1 : rl === 2 && rw <= 1;
  const duration = int(result?.durationSec, 600);
  if (!coherent || duration < ARENA_MIN_DURATION_SEC) return { points: 0, error: "Resultado inválido." };

  // Um combate de cada vez: no máximo um registo a cada 10 segundos.
  const { data: lastRow } = await db.from("ArenaMatch").select("createdAt").eq("studentId", studentId).order("createdAt", { ascending: false }).limit(1);
  const last = (lastRow?.[0] as { createdAt?: string } | undefined)?.createdAt;
  if (last && Date.now() - new Date(last).getTime() < 10_000) return { points: 0, error: "Combate já registado." };

  let cpuTier: number | null = null;
  let opponentId: string | null = null;
  let ladder: Awaited<ReturnType<typeof loadCpuLadder>> | null = null;
  if (ctx.mode === "CPU") {
    cpuTier = int(ctx.cpuTier, 99);
    ladder = await loadCpuLadder(studentId);
    if (!getCpuTier(cpuTier) || !ladder.status(cpuTier).open) return { points: 0, error: "Este nível ainda está bloqueado." };
  } else {
    opponentId = String(ctx.opponentId ?? "");
    if (!(await canChallenge(studentId, opponentId))) return { points: 0, error: "Não podes desafiar este aluno." };
  }

  const scoredToday = await countScoredToday(studentId);
  const points = scoredToday >= ARENA_DAILY_SCORED_MATCHES ? 0 : arenaPoints(ctx.mode, won, cpuTier);
  const st = result?.stats ?? ({} as ArenaResult["stats"]);
  const stats = {
    thrown: int(st.thrown, 999), landed: int(st.landed, 999), blocked: int(st.blocked, 999),
    specials: int(st.specials, 99), dmg: int(st.dmg, 999), bestCombo: int(st.bestCombo, 99),
  };

  const { data: me } = await db.from("Student").select("schoolId").eq("id", studentId).maybeSingle();
  const { error } = await db.from("ArenaMatch").insert({
    studentId, schoolId: (me as { schoolId?: string | null } | null)?.schoolId ?? null, mode: ctx.mode, cpuTier, opponentStudentId: opponentId,
    won, roundsWon: rw, roundsLost: rl, durationSec: duration, stats, points,
  });
  if (error) {
    console.error("[arena] recordArenaMatch:", error.message);
    return { points: 0, error: "Não foi possível gravar o combate." };
  }

  // Avisa o colega desafiado (no máximo um aviso por dia de cada desafiador).
  if (ctx.mode === "DESAFIO" && opponentId) {
    const since = new Date(); since.setHours(0, 0, 0, 0);
    const { count } = await db.from("ArenaMatch").select("id", { count: "exact", head: true })
      .eq("studentId", studentId).eq("opponentStudentId", opponentId).gte("createdAt", since.toISOString());
    if ((count ?? 0) <= 1) {
      const { data: who } = await db.from("StudentProfile").select("nickname").eq("studentId", studentId).maybeSingle();
      const { data: u } = await db.from("Student").select("User!Student_userId_fkey(name)").eq("id", studentId).maybeSingle();
      const full = ((u as unknown as { User?: { name?: string | null } } | null)?.User?.name ?? "").trim().split(/\s+/);
      const name = (who as { nickname?: string | null } | null)?.nickname?.trim() || (full.length > 1 ? `${full[0]} ${full[full.length - 1][0]}.` : full[0] || "Um colega");
      await createInAppNotification(db, {
        studentId: opponentId,
        type: "GENERAL",
        title: won ? `🥊 ${name} desafiou-te na Arena e ganhou ${rw}–${rl}` : `🥊 ${name} desafiou-te na Arena e perdeu ${rw}–${rl}`,
        body: won ? "Queres a desforra? Luta contra o Fighter dele." : "O teu Fighter defendeu-se sozinho! Desafia-o de volta.",
        href: `/dashboard/fighter/arena/desafio/${studentId}`,
      });
    }
  }

  revalidatePath("/dashboard/fighter/arena");
  let note: string | null = points === 0 && scoredToday >= ARENA_DAILY_SCORED_MATCHES
    ? `Já fizeste ${ARENA_DAILY_SCORED_MATCHES} combates com pontos hoje. Os seguintes contam só para treinar.`
    : null;
  // Progresso na escada: desbloqueou o seguinte, ou quanto falta.
  const next = cpuTier ? getCpuTier(cpuTier + 1) : undefined;
  if (!note && ctx.mode === "CPU" && won && cpuTier && next && ladder) {
    const before = ladder.status(next.tier);
    const after = cpuTierStatus(next.tier, { ...ladder.wins, [cpuTier]: (ladder.wins[cpuTier] ?? 0) + 1 }, ladder.level, ladder.legend);
    if (after.open && !before.open) note = `Desbloqueaste o ${next.name}!`;
    else if (!after.open && after.winsHave < after.winsNeeded) note = `Mais ${after.winsNeeded - after.winsHave} vitória(s) contra o ${getCpuTier(cpuTier)!.name} para desbloquear o ${next.name}.`;
    else if (!after.open && !after.levelOk) note = `Para lutar com o ${next.name} precisas do nível ${after.levelNeeded} (treina para subir).`;
  }
  return { points, note };
}
