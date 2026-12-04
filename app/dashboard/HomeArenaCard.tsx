import Link from "next/link";
import { PixelFighter } from "@/components/fighter/PixelFighter";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { loadFighterAvatar, loadFighterGrade, loadFighterTraits } from "@/lib/fighter/fighter.server";
import { buildFighterLook } from "@/lib/fighter/look";
import { CPU_TIERS, isLegend } from "@/lib/fighter/arena/config";
import { loadCurrentTournaments, loadRegistration } from "@/lib/fighter/arena/tournament.server";
import { HomeTournamentInvite } from "./HomeTournamentInvite";
import { loadReinosPage } from "@/lib/fighter/arena/reinos.server";

/** Dias em que um desafio recebido aparece em destaque no «Hoje». */
const CHALLENGE_DAYS = 7;

/**
 * Atalho para o Fighter e a Arena no «Hoje»: o avatar do aluno e, quando alguém o desafiou,
 * o convite para a desforra. Nunca parte a página: sem dados, mostra só o atalho.
 */
export async function HomeArenaCard({ studentId }: { studentId: string }) {
  try {
    return await renderCard(studentId);
  } catch (e) {
    console.error("[home] HomeArenaCard:", e instanceof Error ? e.message : e);
    return null;
  }
}

async function renderCard(studentId: string) {
  const db = getAdminClientOrNull().client;
  const [avatar, traits, grade] = await Promise.all([loadFighterAvatar(studentId), loadFighterTraits(studentId), loadFighterGrade(studentId)]);
  const look = buildFighterLook(avatar, traits.map((t) => t.code), grade.colors, { legend: isLegend(studentId) });

  let challenge: { fromId: string; fromName: string; won: boolean; count: number } | null = null;
  let best = 0;
  if (db) {
    const since = new Date(Date.now() - CHALLENGE_DAYS * 86400000).toISOString();
    const [rec, prog] = await Promise.all([
      db.from("ArenaMatch").select("studentId, won").eq("opponentStudentId", studentId).eq("mode", "DESAFIO").gte("createdAt", since).order("createdAt", { ascending: false }).limit(20),
      db.from("ArenaMatch").select("cpuTier").eq("studentId", studentId).eq("mode", "CPU").eq("won", true).lte("cpuTier", 10).order("cpuTier", { ascending: false }).limit(1),
    ]);
    best = Number((prog.data?.[0] as { cpuTier?: number } | undefined)?.cpuTier ?? 0);
    const rows = (rec.data ?? []) as { studentId: string; won: boolean }[];
    if (rows.length > 0) {
      const first = rows[0];
      const [{ data: prof }, { data: st }] = await Promise.all([
        db.from("StudentProfile").select("nickname").eq("studentId", first.studentId).maybeSingle(),
        db.from("Student").select("User!Student_userId_fkey(name)").eq("id", first.studentId).maybeSingle(),
      ]);
      const parts = ((st as unknown as { User?: { name?: string | null } } | null)?.User?.name ?? "").trim().split(/\s+/).filter(Boolean);
      const name = (prof as { nickname?: string | null } | null)?.nickname?.trim() || (parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0] || "Um colega");
      challenge = { fromId: first.studentId, fromName: name, won: first.won, count: rows.length };
    }
  }

  // Torneio: o meu confronto em curso, ou as inscrições abertas (têm prioridade sobre o resto).
  const [tours, reg] = await Promise.all([loadCurrentTournaments(studentId).catch(() => []), loadRegistration(studentId).catch(() => null)]);
  const live = tours.find((t) => t.myMatch);
  // Os 5 Reinos: no mês do torneio, o cartão leva aos reinos.
  const reinos = await loadReinosPage(studentId).catch(() => null);
  const reinosMe = reinos?.standings.find((s) => s.me) ?? null;
  const lm = live?.myMatch;
  const meSide = lm ? (lm.a?.me ? lm.a : lm.b) : null, opSide = lm ? (lm.a?.me ? lm.b : lm.a) : null;
  const regOpen = reg && !reg.enrolled && !reg.spectator && reg.options.length > 0 ? reg : null;

  const next = CPU_TIERS.find((t) => t.tier === best + 1);
  const title = reinos
    ? `🏯 Os 5 Reinos: ${reinos.progress.filter((p) => p.conquered).length} de 5 conquistados`
    : live && lm && meSide && opSide
    ? `🏆 ${lm.label}: ${meSide.score}–${opSide.score} contra ${opSide.name}`
    : challenge
    ? challenge.won ? `${challenge.fromName} ganhou-te na Arena` : `${challenge.fromName} desafiou-te e perdeu`
    : "Arena do Fighter";
  const detail = reinos
    ? `${reinosMe ? `Estás em ${reinosMe.pos}.º com ${reinosMe.points} pontos. ` : "Ainda não lutaste nos reinos. "}${reinos.daysLeft <= 1 ? "Último dia!" : `Faltam ${reinos.daysLeft} dias.`}`
    : live && lm && meSide && opSide
    ? `${meSide.score >= opSide.score ? "Vais à frente." : `Estás ${opSide.score - meSide.score} pontos atrás.`} ${lm.daysLeft <= 1 ? "Último dia!" : `Faltam ${lm.daysLeft} dias.`}`
    : challenge
    ? `${challenge.won ? "Queres a revanche? Vale +50% de pontos." : "Desafia-o de volta."}${challenge.count > 1 ? ` · ${challenge.count} desafios esta semana` : ""}`
    : next ? `Próximo sparring: ${next.name}. Ou desafia o Fighter de um colega.` : "Venceste todos os sparrings! Desafia os teus colegas.";
  const href = reinos ? "/dashboard/fighter/arena/reinos" : live && lm ? `/dashboard/fighter/arena/torneio/${live.id}` : challenge ? `/dashboard/fighter/arena/desafio/${challenge.fromId}` : "/dashboard/fighter/arena";

  const card = (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-[var(--radius-lg)] border p-3 no-underline"
      style={{ borderColor: challenge ? "#f97316" : "var(--border)", background: "linear-gradient(120deg,#2a1a0e,var(--surface) 65%)" }}
    >
      <span className="shrink-0 rounded-[var(--radius-md)] px-1.5 pt-0.5" style={{ background: "repeating-linear-gradient(0deg,#1a1f2b 0 5px,#171b26 5px 10px)" }}>
        <PixelFighter look={look} scale={2.5} title="O teu Fighter" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[11px] font-bold tracking-wider text-[#fde047]">🥊 ARENA</span>
        <span className="block text-sm font-semibold text-[var(--text-primary)] truncate">{title}</span>
        <span className="block text-xs text-[var(--text-secondary)]">{detail}</span>
      </span>
      <span className="shrink-0 rounded-[var(--radius-md)] bg-[#f97316] px-3 py-2 text-xs font-bold text-[#111]">
        {challenge ? (challenge.won ? "Desforra" : "Desafiar") : "Lutar"}
      </span>
    </Link>
  );
  if (!regOpen) return card;
  // Inscrições abertas: o convite com o botão de inscrição vem primeiro.
  return (
    <div className="flex flex-col gap-3">
      <HomeTournamentInvite monthLabel={regOpen.monthLabel} closesDay={regOpen.closesDay} drawDay={regOpen.drawDay} count={regOpen.count} options={regOpen.options} tournamentId={regOpen.tournamentId} />
      {card}
    </div>
  );
}
