import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { ARENA_MODALITIES, type ArenaModality } from "@/lib/fighter/arena/config";
import { lisbonToday, loadMonthlyRanking, monthName, studentContext } from "@/lib/fighter/arena/tournament.server";

export const metadata = { title: "Arena · Ranking" };

type Props = { searchParams?: Promise<{ modalidade?: string; mes?: string; escola?: string }> };

const pill = (on: boolean) =>
  `shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold no-underline ${on ? "border-[#f97316] bg-[var(--bg-secondary)] text-[var(--text-primary)]" : "border-[var(--border)] text-[var(--text-secondary)]"}`;

/** Ranking do mês da Arena: por modalidade, na escola do aluno ou em todas, e meses anteriores. */
export default async function ArenaRankingPage({ searchParams }: Props) {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");
  const sp = (await searchParams) ?? {};
  const modality: ArenaModality = ARENA_MODALITIES.some((m) => m.id === sp.modalidade) ? (sp.modalidade as ArenaModality) : "muaythai";
  const allSchools = sp.escola === "todas";
  const today = lisbonToday();
  // Últimos 6 meses (0 = este).
  const back = Math.max(0, Math.min(5, Number(sp.mes) || 0));
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(today.y, today.m0 - i, 1)); return { i, y: d.getUTCFullYear(), m0: d.getUTCMonth() }; });
  const sel = months[back];

  const ctx = await studentContext(studentId).catch(() => null);
  if (!ctx) redirect("/dashboard/fighter/arena");
  const { rows, mine } = await loadMonthlyRanking({ studentId, schoolId: allSchools ? null : ctx.schoolId, modality, ageGroup: ctx.ageGroup, y: sel.y, m0: sel.m0 }).catch(() => ({ rows: [], mine: null }));
  const href = (p: { modalidade?: string; mes?: number; escola?: string }) => {
    const q = new URLSearchParams();
    const mod = p.modalidade ?? modality, mes = p.mes ?? back, esc = p.escola ?? (allSchools ? "todas" : "");
    if (mod !== "muaythai") q.set("modalidade", mod);
    if (mes) q.set("mes", String(mes));
    if (esc) q.set("escola", esc);
    const s = q.toString();
    return `/dashboard/fighter/arena/ranking${s ? `?${s}` : ""}`;
  };
  const podium = rows.slice(0, 3);
  const ahead = mine && mine.pos > 1 ? rows[mine.pos - 2] : null;

  return (
    <div className="max-w-[min(760px,100%)] mx-auto pb-10 flex flex-col gap-4">
      <div>
        <Link href="/dashboard/fighter/arena" className="text-[var(--text-secondary)] text-sm font-medium no-underline hover:text-[var(--text-primary)]">← Arena</Link>
      </div>
      <header>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Ranking de {monthName(sel.m0)}</h1>
        <p className="m-0 text-sm text-[var(--text-secondary)]">Pontos de Arena do mês{ctx.ageGroup === "kids" ? " · KIDS" : ""}. Volta a zero no dia 1; o campeão do torneio ganha +150.</p>
      </header>

      <nav className="flex flex-col gap-2" aria-label="Filtros do ranking">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {ARENA_MODALITIES.map((m) => <Link key={m.id} href={href({ modalidade: m.id })} scroll={false} className={pill(m.id === modality)} aria-current={m.id === modality ? "page" : undefined}>{m.icon} {m.name}</Link>)}
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <Link href={href({ escola: "" })} scroll={false} className={pill(!allSchools)} aria-current={!allSchools ? "page" : undefined}>A minha escola</Link>
          <Link href={href({ escola: "todas" })} scroll={false} className={pill(allSchools)} aria-current={allSchools ? "page" : undefined}>Todas as escolas</Link>
          <span className="mx-1 w-px shrink-0 bg-[var(--border)]" aria-hidden />
          {months.map((m) => <Link key={m.i} href={href({ mes: m.i })} scroll={false} className={pill(m.i === back)} aria-current={m.i === back ? "page" : undefined}>{m.i === 0 ? "Este mês" : monthName(m.m0)}</Link>)}
        </div>
      </nav>

      {rows.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--text-secondary)]">Ainda ninguém tem pontos neste mês. {back === 0 ? "Sê o primeiro!" : ""}</p>
      ) : (
        <>
          <section className="grid grid-cols-3 items-end gap-2 text-center" aria-label="Pódio">
            {[podium[1], podium[0], podium[2]].map((r, i) => r ? (
              <div key={r.studentId}>
                <div className="text-2xl" aria-hidden>{["🥈", "🥇", "🥉"][i]}</div>
                <div className={`rounded-t-[var(--radius-md)] border bg-[var(--surface)] px-1 py-2 ${i === 1 ? "border-[#eab308]" : "border-[var(--border)]"}`} style={{ height: [72, 96, 58][i] }}>
                  <b className="block truncate text-sm text-[var(--text-primary)]">{r.me ? "Tu" : r.name}</b>
                  <span className={`font-mono text-lg font-bold tabular-nums ${i === 1 ? "text-[#eab308]" : "text-[var(--text-primary)]"}`}>{r.points}</span>
                </div>
              </div>
            ) : <div key={i} />)}
          </section>

          {mine && (
            <p className="m-0 rounded-[var(--radius-md)] border border-[#f97316] px-3 py-2 text-sm text-[var(--text-primary)]" style={{ background: "#f9731614" }}>
              Estás em <b>{mine.pos}.º</b> com {mine.points} pontos{ahead ? <> · faltam <b>{ahead.points - mine.points + 1}</b> para passares o {ahead.pos}.º</> : " · estás na frente!"}
            </p>
          )}

          <ol className="m-0 flex list-none flex-col rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-2">
            {rows.slice(3, 100).map((r) => (
              <li key={r.studentId} className={`flex items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-sm ${r.me ? "bg-[var(--bg-secondary)] font-bold" : ""}`}>
                <span className="truncate text-[var(--text-primary)]"><span className="mr-2 inline-block w-6 text-right tabular-nums text-[var(--text-secondary)]">{r.pos}</span>{r.me ? "Tu" : r.name}</span>
                <span className="font-mono tabular-nums text-[#eab308]">{r.points}</span>
              </li>
            ))}
            {rows.length <= 3 && <li className="px-2 py-1.5 text-sm text-[var(--text-secondary)]">Só há {rows.length} no ranking.</li>}
          </ol>
        </>
      )}
    </div>
  );
}
