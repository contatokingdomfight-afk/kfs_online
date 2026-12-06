import Link from "next/link";
import { canSeeStory } from "@/lib/fighter/arena/story-access.server";
import { redirect } from "next/navigation";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { STORY, STORY_FINAL_TITLE, STORY_TITLE, type ChallengeKind } from "@/lib/fighter/arena/story";
import { loadStoryProgress } from "@/lib/fighter/arena/story.server";

export const metadata = { title: "Arena · O Caminho do Dragão" };

const ACTS: { title: string; from: number; to: number }[] = [
  { title: "Ato I · O recruta", from: 0, to: 2 },
  { title: "Ato II · O guerreiro", from: 3, to: 5 },
  { title: "Ato III · O cavaleiro", from: 6, to: 8 },
];
const KIND: Record<ChallengeKind, { label: string; icon: string; color: string }> = {
  individual: { label: "Individual", icon: "💪", color: "#38bdf8" },
  par: { label: "Em par", icon: "🤝", color: "#f97316" },
  grupo: { label: "Em grupo", icon: "👥", color: "#a78bfa" },
};

/** Modo História: o mapa das 8 portas, o progresso e os desafios na escola. */
export default async function HistoriaPage() {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");
  if (!(await canSeeStory())) redirect("/dashboard/fighter/arena");
  const { states } = await loadStoryProgress(studentId);
  const beaten = states.filter((s) => s.beaten).length;
  const done = beaten === STORY.length;
  // Onde está o aluno: desafio por cumprir, ou o próximo combate.
  const waiting = STORY.find((ch) => ch.challenge && states.find((s) => s.n === ch.n)?.beaten && !states.find((s) => s.n === ch.n)?.challengeDone && !states.find((s) => s.n === ch.n + 1)?.open);
  const current = states.find((s) => s.open && !s.beaten);

  return (
    <div className="max-w-[min(820px,100%)] mx-auto pb-10 flex flex-col gap-4">
      <div><Link href="/dashboard/fighter/arena" className="text-[var(--text-secondary)] text-sm font-medium no-underline hover:text-[var(--text-primary)]">← Arena</Link></div>
      <header>
        <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-wider text-[#eab308]">Modo História · {beaten} de {STORY.length} capítulos</p>
        <h1 className="m-0 text-2xl font-extrabold text-[var(--text-primary)]">🐉 {STORY_TITLE}</h1>
        <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">Chegaste ao reino como recruta. Atravessa as 8 portas e vence os mestres: no jogo, e no tatami da tua escola.</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--bg-secondary)]" aria-hidden><span className="block h-full rounded-full bg-[#eab308]" style={{ width: `${Math.round((beaten / STORY.length) * 100)}%` }} /></div>
      </header>

      {done && (
        <div className="rounded-[var(--radius-lg)] border border-[#eab308] p-4" style={{ background: "linear-gradient(120deg,#2a220a,var(--surface) 60%)" }}>
          <b className="text-lg text-[var(--text-primary)]">👑 És {STORY_FINAL_TITLE}!</b>
          <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">Venceste as 8 portas. Podes repetir qualquer combate, e todos os cenários estão abertos na Arena.</p>
        </div>
      )}
      {waiting?.challenge && (() => {
        const k = KIND[waiting.challenge.kind];
        const next = STORY.find((x) => x.n === waiting.n + 1);
        return (
          <div className="rounded-[var(--radius-lg)] border p-4" style={{ borderColor: k.color, background: `${k.color}14` }}>
            <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: k.color }}>Para abrir a {next?.title}</p>
            <b className="block text-base text-[var(--text-primary)]">{k.icon} {waiting.challenge.title}</b>
            <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">{waiting.challenge.desc}</p>
            <p className="m-0 mt-1 text-xs text-[var(--text-secondary)]">{k.label} · {waiting.challenge.auto ? "fica cumprido sozinho quando o fizeres" : "pede a um professor para confirmar"}</p>
          </div>
        );
      })()}

      {ACTS.map((act) => (
        <section key={act.title} aria-label={act.title} className="flex flex-col gap-2">
          <h2 className="m-0 mt-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">{act.title}</h2>
          {STORY.filter((ch) => ch.n >= act.from && ch.n <= act.to).map((ch) => {
            const s = states.find((x) => x.n === ch.n)!;
            const isNow = current?.n === ch.n;
            return (
              <div key={ch.n} className="flex flex-col gap-2">
                <div className={`rounded-[var(--radius-lg)] border p-3 ${s.beaten ? "border-[#eab308]" : isNow ? "border-[#f97316]" : "border-[var(--border)]"} ${s.open ? "" : "opacity-55"}`} style={{ background: "var(--surface)" }}>
                  <div className="flex items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] border border-[var(--border)] text-2xl" style={{ background: "#0006" }} aria-hidden>{ch.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-xs text-[var(--text-secondary)]">{ch.title} · {ch.place} · {ch.modality === "boxe" ? "Boxe" : "Muay Thai"}</p>
                      <b className="block text-[15px] text-[var(--text-primary)]">{ch.master}</b>
                      <p className="m-0 text-xs text-[var(--text-secondary)]">{s.open ? ch.blurb : ch.n > 0 && STORY[ch.n - 1].challenge && !states[ch.n - 1].challengeDone && states[ch.n - 1].beaten ? "Abre quando cumprires o desafio na escola." : "Abre quando venceres a porta anterior."}</p>
                    </div>
                    <span className="shrink-0 text-xl" aria-label={s.beaten ? "Vencido" : s.open ? "Aberto" : "Fechado"}>{s.beaten ? "👑" : s.open ? "" : "🔒"}</span>
                  </div>
                  {s.open && (
                    <ul className="m-0 mt-2.5 flex list-none flex-col gap-1.5 p-0">
                      {ch.foes.map((f) => {
                        const won = s.stepsWon.includes(f.step);
                        const playable = ch.foes.filter((x) => x.step < f.step).every((x) => s.stepsWon.includes(x.step));
                        return (
                          <li key={f.step} className="flex items-center gap-2 text-sm">
                            <span className="w-5 text-center" aria-hidden>{won ? "✓" : f.boss ? "👹" : "·"}</span>
                            <span className={`min-w-0 flex-1 truncate ${f.boss ? "font-bold" : ""} text-[var(--text-primary)]`}>{f.name}{f.boss ? <span className="ml-1 text-xs font-normal text-[var(--text-secondary)]">mestre</span> : null}</span>
                            {playable ? (
                              <Link href={`/dashboard/fighter/arena/historia/${ch.n}/${f.step}`} className={`shrink-0 rounded-[var(--radius-md)] px-3 py-1.5 text-xs font-bold no-underline ${won ? "border border-[var(--border)] text-[var(--text-secondary)]" : "bg-[#f97316] text-[#111]"}`}>
                                {won ? "Repetir" : "Lutar"}
                              </Link>
                            ) : <span className="shrink-0 px-3 py-1.5 text-xs text-[var(--text-secondary)]" aria-label="Fechado">🔒</span>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
                {ch.challenge && (() => {
                  const k = KIND[ch.challenge.kind];
                  return (
                    <div className="ml-5 flex items-center gap-2.5 rounded-[var(--radius-md)] border border-dashed px-3 py-2 text-sm" style={{ borderColor: s.challengeDone ? "#22c55e" : `${k.color}88`, background: s.challengeDone ? "#22c55e0d" : "transparent" }}>
                      <span aria-hidden>{k.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="mr-1.5 rounded px-1 font-mono text-[10px] font-bold" style={{ color: k.color, border: `1px solid ${k.color}66` }}>{k.label.toUpperCase()}</span>
                        <span className="text-[var(--text-primary)]">{ch.challenge.title}</span>
                      </span>
                      <span className="shrink-0 text-xs text-[var(--text-secondary)]">{s.challengeDone ? "✓ feito" : s.beaten ? "por fazer" : "depois do mestre"}</span>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
