import Link from "next/link";
import { PixelFighter } from "@/components/fighter/PixelFighter";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { loadFighterAvatar, loadFighterGrade, loadFighterTraits } from "@/lib/fighter/fighter.server";
import { buildFighterLook } from "@/lib/fighter/look";
import { CPU_TIERS, isLegend } from "@/lib/fighter/arena/config";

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

  const next = CPU_TIERS.find((t) => t.tier === best + 1);
  const title = challenge
    ? challenge.won ? `${challenge.fromName} ganhou-te na Arena` : `${challenge.fromName} desafiou-te e perdeu`
    : "Arena do Fighter";
  const detail = challenge
    ? `${challenge.won ? "Queres a desforra?" : "Desafia-o de volta."}${challenge.count > 1 ? ` · ${challenge.count} desafios esta semana` : ""}`
    : next ? `Próximo sparring: ${next.name}. Ou desafia o Fighter de um colega.` : "Venceste todos os sparrings! Desafia os teus colegas.";
  const href = challenge ? `/dashboard/fighter/arena/desafio/${challenge.fromId}` : "/dashboard/fighter/arena";

  return (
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
}
