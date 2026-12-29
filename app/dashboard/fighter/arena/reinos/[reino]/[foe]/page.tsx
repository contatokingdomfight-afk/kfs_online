import { redirect } from "next/navigation";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { ArenaGame } from "@/components/fighter/arena/ArenaGame";
import { ALL_SPECIALS, cpuLook } from "@/lib/fighter/arena/config";
import { saveFighterSize } from "@/app/dashboard/fighter/size-action";
import { loadArenaFighter } from "@/lib/fighter/arena/arena.server";
import { foeAsTier, foeAttrs, getReino, REINO_WINS_PER_FOE } from "@/lib/fighter/arena/reinos";
import { loadMyReinos } from "@/lib/fighter/arena/reinos.server";
import { recordArenaMatch } from "../../../actions";

export const metadata = { title: "Arena · Os 5 Reinos" };

type Props = { params: Promise<{ reino: string; foe: string }> };

/** Combate num reino: Muay Thai, arma do reino em foco (+50%), lutador ajustado ao nível do aluno. */
export default async function ReinoFightPage({ params }: Props) {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");
  const { reino, foe } = await params;
  const r = getReino(reino);
  const n = Number(foe) as 1 | 2 | 3 | 4;
  const f = r?.foes.find((x) => x.n === n);
  const progress = await loadMyReinos(studentId);
  if (!r || !f || !progress) redirect("/dashboard/fighter/arena/reinos");
  const prog = progress.find((p) => p.id === r.id)!;
  if (n === 4 && !prog.guardianOpen) redirect("/dashboard/fighter/arena/reinos");

  const me = await loadArenaFighter(studentId);
  if (!me) redirect("/dashboard/fighter");

  const who = n === 4 ? "guardião" : `lutador ${n} de 3`;
  const wins = n === 4 ? (prog.wins[4] ? "já venceste" : "vence 1 vez") : `${Math.min(prog.wins[n], REINO_WINS_PER_FOE)} de ${REINO_WINS_PER_FOE} vitórias`;
  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-6">
      <ArenaGame
        player={{ name: me.name, level: me.level, look: me.look, attrs: me.attrs, special: me.special, legend: me.legend, techniques: me.techniques }}
        defaultModality="muaythai"
        focus={r.id}
        opponent={{ name: f.name, level: null, look: cpuLook(foeAsTier(f)), attrs: foeAttrs(me.attrs, n), special: f.special, ai: f.ai, moveset: "muaythai" }}
        opponentNote={`${r.icon} ${r.name} · ${who} · ${wins}. ${f.style} ${r.tip}`}
        schoolName={me.schoolName}
        onFinish={recordArenaMatch.bind(null, { mode: "REINO", realm: r.id, foe: n })}
        onSaveSize={me.needsSize ? saveFighterSize : undefined}
        exitHref="/dashboard/fighter/arena/reinos"
        specialChoices={me.legend ? ALL_SPECIALS : undefined}
        defaultStage={r.stage}
      />
    </div>
  );
}
