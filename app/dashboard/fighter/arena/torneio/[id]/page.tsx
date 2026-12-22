import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { loadTournament } from "@/lib/fighter/arena/tournament.server";
import { Bracket, EntrantList, TournamentCard } from "../../TournamentViews";

export const metadata = { title: "Arena · Torneio" };

type Props = { params: Promise<{ id: string }> };

export default async function ArenaTorneioPage({ params }: Props) {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");
  const view = await loadTournament((await params).id, studentId).catch(() => null);
  if (!view) redirect("/dashboard/fighter/arena");

  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-10 flex flex-col gap-5">
      <div>
        <Link href="/dashboard/fighter/arena" className="text-[var(--text-secondary)] text-sm font-medium no-underline hover:text-[var(--text-primary)]">
          ← Arena
        </Link>
      </div>
      <header>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Torneio de {view.monthLabel}</h1>
        <p className="m-0 text-sm text-[var(--text-secondary)]">
          Todas as modalidades{view.ageGroup === "kids" ? " · KIDS" : ""} · {view.size ?? view.entries} lutadores · em cada fase passa quem fizer mais Pontos de Arena com a modalidade com que entrou (vitórias a dobrar). Em empate, passa quem tiver mais vitórias.
        </p>
      </header>
      <TournamentCard view={view} />
      {view.rounds.length > 0 && (
        <section className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">Chave</h2>
          <Bracket view={view} />
        </section>
      )}
      <section className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">Inscritos ({view.entrants.length})</h2>
        <EntrantList entrants={view.entrants} />
      </section>
    </div>
  );
}
