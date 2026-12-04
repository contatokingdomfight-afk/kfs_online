import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { REINOS, REINO_ALL_BONUS, REINO_BONUS, REINO_GUARDIAN_WINS, REINO_WINS_PER_FOE } from "@/lib/fighter/arena/reinos";
import { loadReinosPage, upcomingReinosMonth } from "@/lib/fighter/arena/reinos.server";

export const metadata = { title: "Arena · Os 5 Reinos" };

const STAGE_BG: Record<string, string> = {
  ringue: "linear-gradient(135deg,#0b2a3a,var(--surface) 70%)",
  kingdom: "linear-gradient(135deg,#3a1d0b,var(--surface) 70%)",
  templo: "linear-gradient(135deg,#2e1238,var(--surface) 70%)",
  ginasio: "linear-gradient(135deg,#1d2a12,var(--surface) 70%)",
};

/** Torneio de janeiro: os 5 reinos (armas do Muay Thai), o meu progresso e a classificação da escola. */
export default async function ReinosPage() {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");
  const data = await loadReinosPage(studentId).catch(() => null);
  const back = (
    <div>
      <Link href="/dashboard/fighter/arena" className="text-[var(--text-secondary)] text-sm font-medium no-underline hover:text-[var(--text-primary)]">← Arena</Link>
    </div>
  );

  if (!data) {
    const soon = upcomingReinosMonth();
    if (!soon) redirect("/dashboard/fighter/arena");
    return (
      <div className="max-w-[min(760px,100%)] mx-auto pb-10 flex flex-col gap-4">
        {back}
        <header>
          <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-wider text-[#eab308]">Começa a 1 de {soon.label}</p>
          <h1 className="m-0 text-2xl font-extrabold text-[var(--text-primary)]">🏯 Os 5 Reinos</h1>
          <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">Socos, chutes, cotovelos, joelhos e clinch: um reino por arma do Muay Thai. Não há inscrição, quem joga entra.</p>
        </header>
        <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
          {REINOS.map((r) => (
            <li key={r.id} className="rounded-[var(--radius-lg)] border border-[var(--border)] p-3" style={{ background: STAGE_BG[r.stage] }}>
              <b className="text-[var(--text-primary)]">{r.icon} {r.name}</b>
              <p className="m-0 mt-0.5 text-xs text-[var(--text-secondary)]">{r.tip}</p>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const conquered = data.progress.filter((p) => p.conquered).length;
  const mine = data.standings.find((s) => s.me);
  const ahead = mine && mine.pos > 1 ? data.standings[mine.pos - 2] : null;

  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-10 flex flex-col gap-4">
      {back}
      <header>
        <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-wider text-[#eab308]">
          Torneio de {data.monthLabel} · {data.daysLeft === 1 ? "último dia" : `faltam ${data.daysLeft} dias`}{data.ageGroup === "kids" ? " · KIDS" : ""}
        </p>
        <h1 className="m-0 text-2xl font-extrabold text-[var(--text-primary)]">🏯 Os 5 Reinos</h1>
        <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">
          Luta com Muay Thai em cada reino: os golpes com a arma do reino fazem +50%. Para conquistar, vence cada lutador {REINO_WINS_PER_FOE} vezes, depois o guardião, e acerta a meta de golpes com a arma. Cada reino conquistado vale +{REINO_BONUS} pontos, e os 5 juntos +{REINO_ALL_BONUS}.
        </p>
        {data.legend ? (
          <p className="m-0 mt-2 text-sm text-[var(--text-secondary)]">Como Lenda podes jogar, mas não entras na classificação.</p>
        ) : mine ? (
          <p className="m-0 mt-2 rounded-[var(--radius-md)] border border-[#f97316] px-3 py-2 text-sm text-[var(--text-primary)]" style={{ background: "#f9731614" }}>
            Estás em <b>{mine.pos}.º</b> com {mine.points} pontos · {conquered} de 5 reinos 👑{ahead ? <> · faltam <b>{ahead.points - mine.points + 1}</b> para passares o {ahead.pos}.º</> : " · vais na frente!"}
          </p>
        ) : null}
      </header>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Reinos">
        {REINOS.map((r) => {
          const p = data.progress.find((x) => x.id === r.id)!;
          const pct = Math.min(100, Math.round((p.hits / r.goal) * 100));
          return (
            <article key={r.id} className={`rounded-[var(--radius-lg)] border p-3.5 ${p.conquered ? "border-[#eab308]" : "border-[var(--border)]"}`} style={{ background: STAGE_BG[r.stage] }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="m-0 text-base font-extrabold text-[var(--text-primary)]">{r.icon} {r.name}</h2>
                  <p className="m-0 text-xs text-[var(--text-secondary)]">{p.conquered ? "Conquistado · +25" : r.tip}</p>
                </div>
                {p.conquered && <span className="text-2xl" aria-label="Conquistado">👑</span>}
              </div>
              <div className="mt-2.5">
                <div className="flex justify-between text-xs text-[var(--text-secondary)]"><span>Golpes de {r.weapon}</span><span className="font-mono tabular-nums">{Math.min(p.hits, r.goal)}/{r.goal}</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--bg-secondary)]" aria-hidden><span className="block h-full rounded-full bg-[#eab308]" style={{ width: `${pct}%` }} /></div>
              </div>
              <ul className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0">
                {r.foes.map((f) => {
                  const need = f.n === 4 ? REINO_GUARDIAN_WINS : REINO_WINS_PER_FOE;
                  const have = Math.min(p.wins[f.n], need);
                  const locked = f.n === 4 && !p.guardianOpen;
                  return (
                    <li key={f.n} className="flex items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">
                        {f.n === 4 ? "👹 " : ""}{f.name}
                        <span className="ml-1 text-xs text-[var(--text-secondary)]">{f.n === 4 ? "guardião" : ""}</span>
                      </span>
                      <span className="shrink-0 font-mono text-xs tabular-nums" aria-label={`${have} de ${need} vitórias`}>
                        {Array.from({ length: need }, (_, i) => (i < have ? "●" : "○")).join("")}
                      </span>
                      {locked ? (
                        <span className="shrink-0 rounded-[var(--radius-md)] border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-secondary)]" title="Vence 2 vezes cada um dos 3 lutadores">🔒</span>
                      ) : (
                        <Link href={`/dashboard/fighter/arena/reinos/${r.id}/${f.n}`} className={`shrink-0 rounded-[var(--radius-md)] px-2.5 py-1 text-xs font-bold no-underline ${have >= need ? "border border-[var(--border)] text-[var(--text-secondary)]" : "bg-[#f97316] text-[#111]"}`}>
                          {have >= need ? "Repetir" : "Lutar"}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </article>
          );
        })}
      </section>

      <section className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4" aria-labelledby="reinos-class">
        <h2 id="reinos-class" className="mb-2 text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">Classificação</h2>
        {data.standings.length === 0 ? (
          <p className="m-0 text-sm text-[var(--text-secondary)]">Ainda ninguém lutou nos reinos. Sê o primeiro!</p>
        ) : (
          <ol className="m-0 flex list-none flex-col p-0">
            {data.standings.slice(0, 50).map((s) => (
              <li key={s.studentId} className={`flex items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-sm ${s.me ? "bg-[var(--bg-secondary)] font-bold" : ""}`}>
                <span className="min-w-0 truncate text-[var(--text-primary)]">
                  <span className="mr-2 inline-block w-6 text-right tabular-nums text-[var(--text-secondary)]">{s.pos <= 3 ? ["🏆", "🥈", "🥉"][s.pos - 1] : s.pos}</span>
                  {s.me ? "Tu" : s.name}
                  {s.conquered > 0 && <span className="ml-1.5 text-xs text-[#eab308]">{"👑".repeat(s.conquered)}</span>}
                </span>
                <span className="font-mono tabular-nums text-[#eab308]">{s.points}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
