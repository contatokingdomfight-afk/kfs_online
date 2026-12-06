"use server";

import { revalidatePath } from "next/cache";
import { canSeeStory } from "@/lib/fighter/arena/story-access.server";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { createInAppNotification } from "@/lib/notifications/in-app";
import { ARENA_DAILY_SCORED_MATCHES, ARENA_MIN_DURATION_SEC, ARENA_MODALITIES, arenaPoints, cpuTierStatus, getCpuTier, previousTier, type ArenaModality } from "@/lib/fighter/arena/config";
import { ARENA_REMATCH_DAYS, findOpenRematch } from "@/lib/fighter/arena/arena.server";
import { enrollInTournament } from "@/lib/fighter/arena/tournament.server";
import { canChallenge, countScoredToday, loadCpuLadder } from "@/lib/fighter/arena/arena.server";
import type { ArenaResult } from "@/lib/fighter/arena/engine";
import { getReino, reinoPoints, type ReinoId } from "@/lib/fighter/arena/reinos";
import { currentReinosMonth, loadMyReinos } from "@/lib/fighter/arena/reinos.server";
import type { ArenaFinishResponse } from "@/components/fighter/arena/ArenaGame";
import { getChapter, stepOpen, storyPoints } from "@/lib/fighter/arena/story";
import { loadStoryProgress } from "@/lib/fighter/arena/story.server";
import { stageInfo } from "@/lib/fighter/arena/stages";

export type ArenaMatchContext = { mode: "CPU"; cpuTier: number } | { mode: "DESAFIO"; opponentId: string } | { mode: "REINO"; realm: string; foe: number } | { mode: "HISTORIA"; chapter: number; step: number };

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
  // Reinos: só no mês do torneio, e o guardião só depois de vencer os outros três.
  let realm: ReinoId | null = null, realmFoe: number | null = null, reinoBefore = false;
  // Modo História: o passo tem de estar aberto (capítulo aberto e passos anteriores vencidos).
  let storyChapter: number | null = null, storyStep: number | null = null, storyBossFirst = false;
  if (ctx.mode === "HISTORIA") {
    if (!(await canSeeStory())) return { points: 0, error: "O Modo História ainda não está aberto." };
    const ch = getChapter(int(ctx.chapter, 99));
    const step = int(ctx.step, 9);
    const foe = ch?.foes.find((f) => f.step === step);
    if (!ch || !foe) return { points: 0, error: "Capítulo desconhecido." };
    const { states } = await loadStoryProgress(studentId);
    if (!stepOpen(states, ch.n, step)) return { points: 0, error: "Este combate ainda está fechado." };
    storyChapter = ch.n; storyStep = step;
    storyBossFirst = !!foe.boss && !states.find((s) => s.n === ch.n)?.beaten;
  } else if (ctx.mode === "REINO") {
    const r = getReino(String(ctx.realm));
    realmFoe = int(ctx.foe, 4);
    if (!r || realmFoe < 1 || !currentReinosMonth()) return { points: 0, error: "Os Reinos não estão abertos." };
    realm = r.id;
    const prog = (await loadMyReinos(studentId))?.find((p) => p.id === r.id);
    if (realmFoe === 4 && !prog?.guardianOpen) return { points: 0, error: "O guardião ainda não está aberto." };
    reinoBefore = !!prog?.conquered;
  } else if (ctx.mode === "CPU") {
    cpuTier = int(ctx.cpuTier, 99);
    ladder = await loadCpuLadder(studentId);
    if (!getCpuTier(cpuTier) || !ladder.status(cpuTier).open) return { points: 0, error: "Este nível ainda está bloqueado." };
  } else {
    opponentId = String(ctx.opponentId ?? "");
    if (!(await canChallenge(studentId, opponentId))) return { points: 0, error: "Não podes desafiar este aluno." };
  }

  // Modalidade com que o aluno lutou (CPU: a do sparring; Desafio: a que escolheu).
  const tierMod = cpuTier ? getCpuTier(cpuTier)?.modality ?? "muaythai" : realm ? "muaythai" : storyChapter != null ? getChapter(storyChapter)!.modality : null;
  const modality: ArenaModality = tierMod ?? (ARENA_MODALITIES.some((m) => m.id === result?.modality) ? (result.modality as ArenaModality) : "muaythai");
  // Revanche: vingar uma derrota do meu Fighter contra este colega (até 7 dias) dá +50%.
  const rematchOf = ctx.mode === "DESAFIO" && opponentId ? await findOpenRematch(studentId, opponentId) : null;

  const scoredToday = await countScoredToday(studentId);
  const base = scoredToday >= ARENA_DAILY_SCORED_MATCHES ? 0 : ctx.mode === "REINO" ? reinoPoints(won, realmFoe ?? 1) : ctx.mode === "HISTORIA" ? storyPoints(won, storyChapter ?? 0, !!getChapter(storyChapter ?? 0)?.foes.find((f) => f.step === storyStep)?.boss) : arenaPoints(ctx.mode, won, cpuTier);
  const points = rematchOf && won ? Math.round(base * 1.5) : base;
  const st = result?.stats ?? ({} as ArenaResult["stats"]);
  const stats = {
    thrown: int(st.thrown, 999), landed: int(st.landed, 999), blocked: int(st.blocked, 999),
    specials: int(st.specials, 99), dmg: int(st.dmg, 999), bestCombo: int(st.bestCombo, 99),
    // Golpes por arma (o jogo corre no telemóvel: limite por combate).
    weapons: Object.fromEntries((["socos", "chutes", "cotovelos", "joelhos", "clinch"] as const).map((w) => [w, int(st.weapons?.[w], w === "clinch" ? 15 : 80)])),
  };

  const { data: me } = await db.from("Student").select("schoolId").eq("id", studentId).maybeSingle();
  const { error } = await db.from("ArenaMatch").insert({
    studentId, schoolId: (me as { schoolId?: string | null } | null)?.schoolId ?? null, mode: ctx.mode, cpuTier, opponentStudentId: opponentId,
    won, roundsWon: rw, roundsLost: rl, durationSec: duration, stats, points, modality, rematchOf,
    ...(realm ? { realm, realmFoe } : {}),
    ...(storyChapter != null ? { storyChapter, storyStep } : {}),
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
  let note: string | null = rematchOf && won && points > 0 ? "Revanche ganha! +50% de pontos." : rematchOf && !won ? "Revanche perdida. Treina e volta a tentar." : points === 0 && scoredToday >= ARENA_DAILY_SCORED_MATCHES
    ? `Já fizeste ${ARENA_DAILY_SCORED_MATCHES} combates com pontos hoje. Os seguintes contam só para treinar.`
    : null;
  // Progresso na escada (só dentro da mesma modalidade): desbloqueou o seguinte, ou quanto falta.
  const nextCand = cpuTier ? getCpuTier(cpuTier + 1) : undefined;
  const next = nextCand && previousTier(nextCand.tier) === cpuTier ? nextCand : undefined;
  let nextOpen = false;
  if (ctx.mode === "CPU" && cpuTier && next && ladder) {
    const before = ladder.status(next.tier);
    const after = cpuTierStatus(next.tier, { ...ladder.wins, [cpuTier]: (ladder.wins[cpuTier] ?? 0) + (won ? 1 : 0) }, ladder.level, ladder.legend);
    nextOpen = after.open;
    let progress: string | null = null;
    if (won && after.open && !before.open) progress = `Desbloqueaste o ${next.name}!`;
    else if (!after.open && after.winsHave < after.winsNeeded) progress = `Mais ${after.winsNeeded - after.winsHave} ${after.winsNeeded - after.winsHave === 1 ? "vitória" : "vitórias"} contra o ${getCpuTier(cpuTier)!.name} para desbloquear o ${next.name}.`;
    else if (!after.open && !after.levelOk) progress = `Para lutar com o ${next.name} precisas do nível ${after.levelNeeded} (treina para subir).`;
    if (progress) note = note ? `${note} ${progress}` : progress;
  }
  // Modo História: mestre vencido pela primeira vez → fala final, cenário aberto e o desafio seguinte.
  if (storyChapter != null) {
    revalidatePath("/dashboard/fighter/arena/historia");
    const ch = getChapter(storyChapter)!;
    // Ganhou: o combate seguinte do capítulo abre (o botão «Próximo combate» aparece).
    nextOpen = won;
    if (won && storyBossFirst) {
      const outro = ch.outro.map((l) => `${l.who}: «${l.text}»`).join(" ");
      const stage = stageInfo(ch.stage)?.name;
      const next = ch.challenge ? ` Para abrir a próxima porta: ${ch.challenge.title}.` : "";
      note = `${outro} 🎁 O cenário «${stage}» abriu na Arena.${next}`;
    }
  }
  // Reinos: progresso e conquista.
  if (realm) {
    const r = getReino(realm)!;
    const prog = (await loadMyReinos(studentId))?.find((p) => p.id === realm);
    revalidatePath("/dashboard/fighter/arena/reinos");
    if (prog?.conquered && !reinoBefore) note = `👑 Conquistaste o ${r.name}! +25 pontos.`;
    else if (prog && !prog.conquered) {
      const parts: string[] = [];
      if (prog.hits < r.goal) parts.push(`${r.goal - prog.hits} golpes de ${r.weapon}`);
      if (!prog.guardianOpen) parts.push("vitórias contra os 3 lutadores");
      else if (prog.wins[4] < 1) parts.push("vencer o guardião");
      const extra = parts.length ? `Para conquistar o reino faltam: ${parts.join(", ")}.` : null;
      if (extra) note = note ? `${note} ${extra}` : extra;
    }
  }
  return { points, note, nextOpen };
}

/** Inscrição (ou desistência) no torneio do próximo mês. */
/** Inscreve no torneio do próximo mês com a modalidade escolhida (null = sair). */
export async function setTournamentEntry(modality: ArenaModality | null): Promise<{ ok: boolean; error?: string }> {
  const studentId = await getCurrentStudentId();
  if (!studentId) return { ok: false, error: "Sessão inválida." };
  const res = await enrollInTournament(studentId, modality);
  revalidatePath("/dashboard/fighter/arena");
  revalidatePath("/dashboard");
  return res;
}
