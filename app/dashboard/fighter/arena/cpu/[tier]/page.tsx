import { redirect } from "next/navigation";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { ArenaGame } from "@/components/fighter/arena/ArenaGame";
import { ALL_SPECIALS, CPU_TIERS, cpuLook, getCpuTier } from "@/lib/fighter/arena/config";
import { isCpuTierUnlocked, loadArenaFighter, loadCpuProgress } from "@/lib/fighter/arena/arena.server";
import { recordArenaMatch } from "../../actions";

export const metadata = { title: "Arena · CPU" };

type Props = { params: Promise<{ tier: string }> };

export default async function ArenaCpuPage({ params }: Props) {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");

  const tierNum = Number((await params).tier);
  const tier = getCpuTier(tierNum);
  if (!tier || !isCpuTierUnlocked(tierNum, await loadCpuProgress(studentId))) redirect("/dashboard/fighter/arena");

  const me = await loadArenaFighter(studentId);
  if (!me) redirect("/dashboard/fighter");
  const next = getCpuTier(tierNum + 1);

  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-6">
      <ArenaGame
        player={{ name: me.name, level: me.level, look: me.look, attrs: me.attrs, special: me.special, legend: me.legend }}
        opponent={{ name: tier.name, level: null, look: cpuLook(tier), attrs: tier.attrs, special: tier.special, ai: tier.ai }}
        opponentNote={`Sparring ${tier.tier} de ${CPU_TIERS.length} · ${tier.style}`}
        schoolName={me.schoolName}
        onFinish={recordArenaMatch.bind(null, { mode: "CPU", cpuTier: tier.tier })}
        exitHref="/dashboard/fighter/arena"
        specialChoices={me.legend ? ALL_SPECIALS : undefined}
        nextHref={next ? `/dashboard/fighter/arena/cpu/${next.tier}` : null}
        nextLabel={next ? `Enfrentar o ${next.name}` : null}
        defaultStage={(["kingdom", "ginasio", "ringue", "ringue", "templo", "ginasio", "ringue", "kingdom", "templo", "templo"] as const)[tier.tier - 1] ?? "ringue"}
      />
    </div>
  );
}
