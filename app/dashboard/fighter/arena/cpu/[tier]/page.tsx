import { redirect } from "next/navigation";
import { loadUnlockedStoryStages } from "@/lib/fighter/arena/story.server";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { ArenaGame } from "@/components/fighter/arena/ArenaGame";
import { ALL_SPECIALS, ARENA_MODALITIES, cpuLook, getCpuTier, tierRank, tiersOf } from "@/lib/fighter/arena/config";
import { saveFighterSize } from "@/app/dashboard/fighter/size-action";
import { loadArenaFighter, loadCpuLadder } from "@/lib/fighter/arena/arena.server";
import type { StageId } from "@/lib/fighter/arena/stages";
import { recordArenaMatch } from "../../actions";

export const metadata = { title: "Arena · CPU" };

type Props = { params: Promise<{ tier: string }> };

/** Lugar por omissão: Muay Thai varia por sparring; Boxe no ringue; Jiu-Jitsu nos tatamis. */
const MUAY_THAI_STAGES: StageId[] = ["kingdom", "ginasio", "ringue", "ringue", "templo", "ginasio", "ringue", "kingdom", "templo", "templo"];

export default async function ArenaCpuPage({ params }: Props) {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");

  const tierNum = Number((await params).tier);
  const tier = getCpuTier(tierNum);
  if (!tier || !(await loadCpuLadder(studentId)).status(tierNum).open) redirect("/dashboard/fighter/arena");

  const [me, extraStages] = await Promise.all([loadArenaFighter(studentId), loadUnlockedStoryStages(studentId).catch(() => [])]);
  if (!me) redirect("/dashboard/fighter");

  const modality = tier.modality ?? "muaythai";
  const ladder = tiersOf(modality);
  const rank = tierRank(tier.tier);
  const next = ladder[rank] ?? null;
  const modalityName = ARENA_MODALITIES.find((m) => m.id === modality)?.name ?? "";
  const stage: StageId = modality === "boxe" ? "ringue" : modality === "bjj" ? "ginasio" : MUAY_THAI_STAGES[rank - 1] ?? "ringue";

  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-6">
      <ArenaGame
        player={{ name: me.name, level: me.level, look: me.look, attrs: me.attrs, special: me.special, legend: me.legend, techniques: me.techniques }}
        defaultModality={modality}
        opponent={{ name: tier.name, level: null, look: cpuLook(tier), attrs: tier.attrs, special: tier.special, ai: tier.ai, moveset: modality }}
        opponentNote={`${modalityName} · sparring ${rank} de ${ladder.length} · ${tier.style}`}
        schoolName={me.schoolName}
        onFinish={recordArenaMatch.bind(null, { mode: "CPU", cpuTier: tier.tier })}
        onSaveSize={me.needsSize ? saveFighterSize : undefined}
        exitHref={`/dashboard/fighter/arena${modality === "muaythai" ? "" : `?modalidade=${modality}`}`}
        specialChoices={me.legend ? ALL_SPECIALS : undefined}
        nextHref={next ? `/dashboard/fighter/arena/cpu/${next.tier}` : null}
        nextLabel={next ? `Enfrentar o ${next.name}` : null}
        defaultStage={stage}
        extraStages={extraStages}
      />
    </div>
  );
}
