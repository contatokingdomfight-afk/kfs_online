import { redirect } from "next/navigation";
import { canSeeStory } from "@/lib/fighter/arena/story-access.server";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { ArenaGame } from "@/components/fighter/arena/ArenaGame";
import { ALL_SPECIALS, cpuLook, getCpuTier } from "@/lib/fighter/arena/config";
import { loadArenaFighter } from "@/lib/fighter/arena/arena.server";

export const metadata = { title: "Arena · Treino" };

/** Treino no saco: sem tempo, sem resultado e sem pontos (nada é gravado). */
export default async function ArenaTreinoPage() {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");
  const me = await loadArenaFighter(studentId);
  if (!me) redirect("/dashboard/fighter");
  const base = getCpuTier(1)!;

  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-6">
      <ArenaGame
        newSprites={await canSeeStory()}
        training
        player={{ name: me.name, level: me.level, look: me.look, attrs: me.attrs, special: me.special, legend: me.legend, techniques: me.techniques }}
        opponent={{ name: "Saco", level: null, look: cpuLook(base), attrs: base.attrs, special: base.special, ai: base.ai }}
        opponentNote="Treino livre: nada é gravado."
        schoolName={me.schoolName}
        exitHref="/dashboard/fighter/arena"
        specialChoices={me.legend ? ALL_SPECIALS : undefined}
        defaultStage="kingdom"
      />
    </div>
  );
}
