import Link from "next/link";
import { canSeeStory } from "@/lib/fighter/arena/story-access.server";
import { loadStoryProgress } from "@/lib/fighter/arena/story.server";
import { STORY, STORY_TITLE } from "@/lib/fighter/arena/story";
import { loadReinosPage, upcomingReinosMonth } from "@/lib/fighter/arena/reinos.server";
import { redirect } from "next/navigation";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { PixelFighter } from "@/components/fighter/PixelFighter";
import { InlineInfoTip } from "@/components/ui/InlineInfoTip";
import { ARENA_MODALITIES, CPU_UNLOCK, cpuLook, ARENA_DAILY_SCORED_MATCHES, getCpuTier, isLegend, previousTier, tiersOf, type ArenaModality } from "@/lib/fighter/arena/config";
import { loadFighterAvatar, loadFighterGrade, loadFighterTraits } from "@/lib/fighter/fighter.server";
import { buildFighterLook } from "@/lib/fighter/look";
import { listChallengeOpponents, loadArenaSummary, loadCpuLadder } from "@/lib/fighter/arena/arena.server";
import { ChallengeBrowser } from "./ChallengeBrowser";
import { lisbonToday, loadCurrentTournaments, loadMonthlyRanking, loadRegistration, monthName, studentContext } from "@/lib/fighter/arena/tournament.server";
import { TournamentRegistration } from "./TournamentRegistration";
import { TournamentCard } from "./TournamentViews";

export const metadata = { title: "Arena" };

const card = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4";
const h2 = "text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]";
const stage = { background: "repeating-linear-gradient(0deg,#1a1f2b 0 6px,#171b26 6px 12px)" };

type PageProps = { searchParams?: Promise<{ modalidade?: string }> };

export default async function ArenaPage({ searchParams }: PageProps) {
  const requested = (await searchParams)?.modalidade;
  const modality: ArenaModality = ARENA_MODALITIES.some((m) => m.id === requested) ? (requested as ArenaModality) : "muaythai";
  const ladderTiers = tiersOf(modality);
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");

  const db = getAdminClientOrNull().client;
  const { data: me } = db ? await db.from("Student").select("schoolId").eq("id", studentId).maybeSingle() : { data: null };
  const schoolId = (me as { schoolId?: string | null } | null)?.schoolId ?? null;

  let tablesReady = true;
  const [avatar, traits, grade] = await Promise.all([loadFighterAvatar(studentId), loadFighterTraits(studentId), loadFighterGrade(studentId)]);
  const myLook = buildFighterLook(avatar, traits.map((t) => t.code), grade.colors, { legend: isLegend(studentId) });

  const today = lisbonToday();
  const [ladder, opponents, summary, registration, tournaments, ctx] = await Promise.all([
    loadCpuLadder(studentId),
    listChallengeOpponents(studentId).catch(() => []),
    loadArenaSummary(studentId, schoolId).catch(() => { tablesReady = false; return null; }),
    loadRegistration(studentId).catch(() => null),
    loadCurrentTournaments(studentId).catch(() => []),
    studentContext(studentId).catch(() => null),
  ]);
  // Os 5 Reinos (torneio de janeiro): em curso, ou a começar dentro de 7 dias.
  const reinos = await loadReinosPage(studentId).catch(() => null);
  const reinosSoon = reinos ? null : upcomingReinosMonth();
  const story = (await canSeeStory()) ? await loadStoryProgress(studentId).catch(() => null) : null;
  const storyBeaten = story?.states.filter((s) => s.beaten).length ?? 0;
  const storyNow = story?.states.find((s) => s.open && !s.beaten);
  const storyNowCh = storyNow ? STORY.find((c) => c.n === storyNow.n) : null;
  // Ranking do mês na modalidade escolhida (escola e escalão do aluno).
  const ranking = ctx
    ? await loadMonthlyRanking({ studentId, schoolId: ctx.schoolId, modality, ageGroup: ctx.ageGroup, y: today.y, m0: today.m0 }).catch(() => null)
    : null;
  const modName = ARENA_MODALITIES.find((m) => m.id === modality)?.name ?? "";
  const top = ranking?.rows.slice(0, 8) ?? [];
  const mineOutside = ranking?.mine && ranking.mine.pos > 8 ? ranking.mine : null;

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
            detail={`Treina contra a CPU e desafia o Fighter dos teus colegas. A Arena dá Pontos de Arena para o ranking do mês e para o torneio: não mexe no teu nível, nos atributos nem na graduação, que vêm do treino real. Só os primeiros ${ARENA_DAILY_SCORED_MATCHES} combates de cada dia dão pontos.`}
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
        <Link
          href="/dashboard/fighter/arena/treino"
          className="flex w-full items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 no-underline hover:border-[#f97316]"
        >
          <span className="text-2xl" aria-hidden>🥊</span>
          <span className="flex-1">
            <span className="block text-base font-bold text-[var(--text-primary)]">Treino no saco</span>
            <span className="block text-xs text-[var(--text-secondary)]">Experimenta os golpes sem tempo nem adversário</span>
          </span>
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

      {reinos && (
        <Link href="/dashboard/fighter/arena/reinos" className="block rounded-[var(--radius-lg)] border border-[#eab308] p-4 no-underline" style={{ background: "linear-gradient(120deg,#2a220a,var(--surface) 60%)" }}>
          <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-wider text-[#eab308]">Torneio de {reinos.monthLabel} · {reinos.daysLeft === 1 ? "último dia" : `faltam ${reinos.daysLeft} dias`}</p>
          <h2 className="m-0 text-lg font-extrabold text-[var(--text-primary)]">🏯 Os 5 Reinos</h2>
          <p className="m-0 mt-0.5 text-sm text-[var(--text-secondary)]">
            {reinos.progress.filter((p) => p.conquered).length} de 5 reinos conquistados
            {(() => { const me = reinos.standings.find((s) => s.me); return me ? ` · estás em ${me.pos}.º com ${me.points} pontos` : ""; })()}
          </p>
          <span className="mt-2 inline-block rounded-[var(--radius-md)] bg-[#f97316] px-3 py-1.5 text-xs font-bold text-[#111]">Entrar nos reinos ›</span>
        </Link>
      )}
      {reinosSoon && (
        <Link href="/dashboard/fighter/arena/reinos" className="block rounded-[var(--radius-lg)] border border-[#eab308] p-4 no-underline" style={{ background: "linear-gradient(120deg,#2a220a,var(--surface) 60%)" }}>
          <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-wider text-[#eab308]">Começa a 1 de {reinosSoon.label}</p>
          <h2 className="m-0 text-lg font-extrabold text-[var(--text-primary)]">🏯 Os 5 Reinos</h2>
          <p className="m-0 mt-0.5 text-sm text-[var(--text-secondary)]">Socos, chutes, cotovelos, joelhos e clinch. Sem inscrição: quem joga, entra. Ver os reinos ›</p>
        </Link>
      )}
      {story && (
        <Link href="/dashboard/fighter/arena/historia" className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] p-4 no-underline" style={{ background: "radial-gradient(ellipse at 0% 0%, #3b1d4f 0%, var(--surface) 70%)" }}>
          <span className="text-4xl" aria-hidden>🐉</span>
          <span className="min-w-0 flex-1">
            <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#eab308]">Modo História · {storyBeaten} de {STORY.length} capítulos</span>
            <span className="block text-lg font-extrabold text-[var(--text-primary)]">{STORY_TITLE}</span>
            <span className="block text-sm text-[var(--text-secondary)]">{storyBeaten === STORY.length ? "És Cavaleiro do Dragão. Repete os combates quando quiseres." : storyNowCh ? `Próximo: ${storyNowCh.master}, em ${storyNowCh.place}.` : "Tens um desafio para fazer na escola antes da próxima porta."}</span>
          </span>
          <span className="shrink-0 rounded-[var(--radius-md)] bg-[#f97316] px-3 py-2 text-xs font-bold text-[#111]">{storyBeaten === 0 ? "Começar" : "Continuar"}</span>
        </Link>
      )}
      {registration && (registration.options.length > 0 || registration.spectator) && <TournamentRegistration state={registration} />}
      {tournaments.slice(0, 3).map((t) => <TournamentCard key={t.id} view={t} />)}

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
                <Link href={`/dashboard/fighter/arena/desafio/${r.fromId}`} className="shrink-0 rounded-[var(--radius-md)] bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-white no-underline">
                  {r.rematchOpen ? "⚔️ Revanche +50%" : r.challengerWon ? "Desforra" : "Desafiar"}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="lutar" className="flex scroll-mt-20 flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2 className={h2}>Treino contra a CPU</h2>
          <InlineInfoTip ariaLabel="Sobre o treino contra a CPU" detail={`${ARENA_MODALITIES.find((m) => m.id === modality)?.desc}. ${ladderTiers.length} sparrings, do mais fácil ao mais difícil: ${ladderTiers.map((t) => `${t.name} (${t.style.replace(/\.$/, "").toLowerCase()})`).join("; ")}. Para desbloquear o seguinte tens de vencer várias vezes o anterior; os mais difíceis pedem também o nível dos teus treinos (no Muay Thai, o Dragão pede o nível ${CPU_UNLOCK[10]?.level}).`} />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Modalidade">
          {ARENA_MODALITIES.map((m) => (
            <Link
              key={m.id}
              href={m.id === "muaythai" ? "/dashboard/fighter/arena" : `/dashboard/fighter/arena?modalidade=${m.id}`}
              role="tab"
              aria-selected={modality === m.id}
              scroll={false}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold no-underline ${modality === m.id ? "border-[#f97316] bg-[var(--bg-secondary)] text-[var(--text-primary)]" : "border-[var(--border)] text-[var(--text-secondary)]"}`}
            >
              {m.icon} {m.name}
            </Link>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {ladderTiers.map((t, idx) => {
            const st = ladder.status(t.tier);
            const myWins = ladder.wins[t.tier] ?? 0;
            const prevId = previousTier(t.tier);
            const prev = prevId ? getCpuTier(prevId) : undefined;
            const body = (
              <>
                <div className="flex justify-center rounded-[var(--radius-md)] pt-1" style={stage}>
                  <PixelFighter look={cpuLook(t)} scale={3} title={t.name} className={st.open ? "" : "opacity-40 grayscale"} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <b className="text-sm text-[var(--text-primary)]">{idx + 1}. {t.name}</b>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">{st.open ? (myWins > 0 ? `✅ ${myWins}` : "") : "🔒"}</span>
                </div>
                {st.open ? (
                  <div className="mt-2 rounded-[var(--radius-md)] py-1.5 text-center text-xs font-bold" style={{ background: "var(--primary)", color: "#fff" }}>
                    {myWins > 0 ? "Lutar outra vez" : "Lutar"}
                  </div>
                ) : (
                  <div className="mt-2 flex flex-col gap-1 text-[11px] text-[var(--text-secondary)]">
                    <span>Vence o {prev?.name}: {Math.min(st.winsHave, st.winsNeeded)}/{st.winsNeeded}</span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                      <span className="block h-full bg-[#f97316]" style={{ width: `${Math.min(100, (st.winsHave / st.winsNeeded) * 100)}%` }} />
                    </span>
                    {st.levelNeeded && <span className={st.levelOk ? "" : "text-[#f59e0b]"}>Nível {st.levelNeeded} {st.levelOk ? "✓" : `(tens ${ladder.level})`}</span>}
                  </div>
                )}
              </>
            );
            return st.open ? (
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
          <ChallengeBrowser opponents={opponents} myLevel={ladder.level} />
        </section>

        <section className={`${card} h-fit`}>
          <div className="mb-3 flex items-center gap-2">
            <h2 className={h2}>Ranking de {monthName(today.m0)} · {modName}</h2>
            <InlineInfoTip
              ariaLabel="Sobre o ranking da Arena"
              detail={`Soma dos Pontos de Arena deste mês, nesta modalidade, na tua escola e no teu escalão. Volta a zero no dia 1. Só os primeiros ${ARENA_DAILY_SCORED_MATCHES} combates de cada dia dão pontos; o campeão do torneio ganha +150.`}
            />
          </div>
          {top.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">Ainda ninguém tem pontos este mês. Sê o primeiro!</p>
          ) : (
            <ol className="flex flex-col gap-1.5 text-sm">
              {[...top, ...(mineOutside ? [mineOutside] : [])].map((r) => (
                <li key={r.studentId} className={`flex justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1 ${r.me ? "bg-[var(--bg-secondary)] font-bold" : ""}`}>
                  <span className="text-[var(--text-primary)] truncate"><span className="text-[var(--text-secondary)] tabular-nums mr-2">{r.pos <= 3 ? ["🥇", "🥈", "🥉"][r.pos - 1] : `${r.pos}.`}</span>{r.me ? "Tu" : r.name}</span>
                  <span className="font-mono tabular-nums text-[#eab308]">{r.points}</span>
                </li>
              ))}
            </ol>
          )}
          <Link href={`/dashboard/fighter/arena/ranking${modality === "muaythai" ? "" : `?modalidade=${modality}`}`} className="mt-3 block text-sm font-semibold text-[var(--text-secondary)] no-underline hover:text-[var(--text-primary)]">
            Ver ranking completo ›
          </Link>
        </section>
      </div>
    </div>
  );
}
