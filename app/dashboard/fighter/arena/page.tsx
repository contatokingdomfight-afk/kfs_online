import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { PixelFighter } from "@/components/fighter/PixelFighter";
import { InlineInfoTip } from "@/components/ui/InlineInfoTip";
import { CPU_TIERS, cpuLook, ARENA_DAILY_SCORED_MATCHES, isLegend } from "@/lib/fighter/arena/config";
import { loadFighterAvatar, loadFighterGrade, loadFighterTraits } from "@/lib/fighter/fighter.server";
import { buildFighterLook } from "@/lib/fighter/look";
import { listChallengeOpponents, loadArenaSummary, loadCpuProgress } from "@/lib/fighter/arena/arena.server";

export const metadata = { title: "Arena" };

const card = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4";
const h2 = "text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]";
const stage = { background: "repeating-linear-gradient(0deg,#1a1f2b 0 6px,#171b26 6px 12px)" };

export default async function ArenaPage() {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");

  const db = getAdminClientOrNull().client;
  const { data: me } = db ? await db.from("Student").select("schoolId").eq("id", studentId).maybeSingle() : { data: null };
  const schoolId = (me as { schoolId?: string | null } | null)?.schoolId ?? null;

  let tablesReady = true;
  const [avatar, traits, grade] = await Promise.all([loadFighterAvatar(studentId), loadFighterTraits(studentId), loadFighterGrade(studentId)]);
  const myLook = buildFighterLook(avatar, traits.map((t) => t.code), grade.colors, { legend: isLegend(studentId) });

  const [best, opponents, summary] = await Promise.all([
    loadCpuProgress(studentId),
    listChallengeOpponents(studentId).catch(() => []),
    loadArenaSummary(studentId, schoolId).catch(() => { tablesReady = false; return null; }),
  ]);

  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-10 flex flex-col gap-5">
      <div>
        <Link href="/dashboard/evolucao" className="text-[var(--text-secondary)] text-sm font-medium no-underline hover:text-[var(--text-primary)]">
          ← Evolução
        </Link>
      </div>

      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Arena</h1>
          <InlineInfoTip
            ariaLabel="Sobre a Arena"
            detail={`Treina contra a CPU e desafia o Fighter dos teus colegas. A Arena dá Pontos de Arena para o ranking da escola (últimos 30 dias): não mexe no teu nível, nos atributos nem na graduação, que vêm do treino real. Só os primeiros ${ARENA_DAILY_SCORED_MATCHES} combates de cada dia dão pontos.`}
          />
        </div>
        <Link
          href="/dashboard/fighter"
          className="flex w-full items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-2 pr-4 no-underline hover:border-[#f97316]"
          style={{ background: "linear-gradient(120deg,#2a1a0e,var(--surface) 60%)" }}
        >
          <span className="rounded-[var(--radius-md)] px-1" style={stage}>
            <PixelFighter look={myLook} scale={2.2} title="O teu Fighter" />
          </span>
          <span className="flex-1 text-base font-bold text-[var(--text-primary)]">O meu Fighter</span>
          <span className="text-lg text-[var(--text-secondary)]" aria-hidden>›</span>
        </Link>
        {summary && (
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              [summary.pointsTotal, "pontos"],
              [`${summary.scoredToday}/${ARENA_DAILY_SCORED_MATCHES}`, "com pontos hoje"],
              [`${summary.desafio.w}–${summary.desafio.l}`, "desafios"],
            ].map(([v, l]) => (
              <div key={String(l)} className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                <div className="font-mono text-lg font-bold text-[var(--text-primary)] tabular-nums">{v}</div>
                <div className="text-[11px] text-[var(--text-secondary)]">{l}</div>
              </div>
            ))}
          </div>
        )}
      </header>

      {!tablesReady && (
        <p className="rounded-[var(--radius-md)] border border-[var(--warning)] px-3 py-2 text-sm text-[var(--text-secondary)]">
          A Arena ainda está a ser preparada: podes lutar, mas os combates ainda não ficam gravados.
        </p>
      )}

      {summary && summary.received.length > 0 && (
        <section className={card}>
          <h2 className={`${h2} mb-3`}>Desafiaram-te</h2>
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {summary.received.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-[var(--text-primary)]">
                  <b>{r.fromName}</b> {r.challengerWon ? "ganhou-te" : "perdeu contra o teu Fighter"}
                  <span className="text-[var(--text-secondary)]"> · {new Date(r.createdAt).toLocaleDateString("pt-PT", { day: "numeric", month: "short" })}</span>
                </span>
                <Link href={`/dashboard/fighter/arena/desafio/${r.fromId}`} className="rounded-[var(--radius-md)] bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-white no-underline">
                  {r.challengerWon ? "Desforra" : "Desafiar"}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2 className={h2}>Treino contra a CPU</h2>
          <InlineInfoTip ariaLabel="Sobre o treino contra a CPU" detail={`${CPU_TIERS.length} sparrings, do mais fácil ao mais difícil: ${CPU_TIERS.map((t) => `${t.name} (${t.style.replace(/.$/, "").toLowerCase()})`).join("; ")}. Vence um para desbloquear o seguinte.`} />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {CPU_TIERS.map((t) => {
            const beaten = t.tier <= best;
            const open = t.tier <= best + 1;
            const body = (
              <>
                <div className="flex justify-center rounded-[var(--radius-md)] pt-1" style={stage}>
                  <PixelFighter look={cpuLook(t)} scale={3} title={t.name} className={open ? "" : "opacity-40 grayscale"} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <b className="text-sm text-[var(--text-primary)]">{t.tier}. {t.name}</b>
                  <span className="text-xs">{beaten ? "✅" : open ? "" : "🔒"}</span>
                </div>
                <div className="mt-2 text-center text-xs font-bold rounded-[var(--radius-md)] py-1.5 border border-[var(--border)]"
                  style={open ? { background: "var(--primary)", color: "#fff", borderColor: "var(--primary)" } : undefined}>
                  {open ? (beaten ? "Lutar outra vez" : "Lutar") : `Vence o ${CPU_TIERS[t.tier - 2]?.name ?? ""}`}
                </div>
              </>
            );
            return open ? (
              <Link key={t.tier} href={`/dashboard/fighter/arena/cpu/${t.tier}`} className={`${card} no-underline hover:border-[var(--primary)]`}>{body}</Link>
            ) : (
              <div key={t.tier} className={card} aria-disabled="true">{body}</div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className="flex flex-col gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <h2 className={h2}>Desafiar um colega</h2>
            <InlineInfoTip
              ariaLabel="Sobre os desafios"
              detail="Lutas contra o Fighter de um colega da tua escola e do teu escalão, controlado pela CPU com os atributos e o golpe especial dele. Ele recebe o resultado e pode pedir a desforra. As Lendas (⭐) são o desafio máximo."
            />
          </div>
          {opponents.length === 0 ? (
            <p className={`${card} text-sm text-[var(--text-secondary)]`}>Ainda não há colegas da tua escola e do teu escalão para desafiar.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {opponents.map((o) => (
                <Link key={o.studentId} href={`/dashboard/fighter/arena/desafio/${o.studentId}`} className={`${card} no-underline hover:border-[var(--primary)] p-3`}>
                  <div className="flex justify-center rounded-[var(--radius-md)] pt-1" style={stage}>
                    <PixelFighter look={o.look} scale={2.5} title={o.name} />
                  </div>
                  <div className="mt-2 text-sm font-semibold text-[var(--text-primary)] truncate">{o.name}</div>
                  {o.legend && <div className="font-mono text-[10px] font-bold text-[#facc15]">⭐ LENDA</div>}
                  <div className="text-xs text-[var(--text-secondary)]">{o.wins + o.losses > 0 ? `Tu: ${o.wins}V ${o.losses}D` : "Ainda não lutaram"}</div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className={`${card} h-fit`}>
          <div className="mb-3 flex items-center gap-2">
            <h2 className={h2}>Ranking da Arena · 30 dias</h2>
            <InlineInfoTip
              ariaLabel="Sobre o ranking da Arena"
              detail={`Soma dos Pontos de Arena dos últimos 30 dias na tua escola. Só os primeiros ${ARENA_DAILY_SCORED_MATCHES} combates de cada dia dão pontos: treinar no tatame continua a valer mais.`}
            />
          </div>
          {!summary || summary.ranking.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">Ainda ninguém tem pontos. Sê o primeiro!</p>
          ) : (
            <ol className="flex flex-col gap-1.5 text-sm">
              {summary.ranking.map((r, i) => (
                <li key={r.studentId} className={`flex justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1 ${r.me ? "bg-[var(--bg-secondary)] font-bold" : ""}`}>
                  <span className="text-[var(--text-primary)] truncate"><span className="text-[var(--text-secondary)] tabular-nums mr-2">{i + 1}.</span>{r.name}</span>
                  <span className="font-mono tabular-nums text-[#eab308]">{r.points}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
