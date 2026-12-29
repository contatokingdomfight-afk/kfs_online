import { saveFighterSize } from "@/app/dashboard/fighter/size-action";
import { redirect } from "next/navigation";
import { loadUnlockedStoryStages } from "@/lib/fighter/arena/story.server";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { ArenaGame } from "@/components/fighter/arena/ArenaGame";
import { canChallenge, loadArenaFighter, opponentAi } from "@/lib/fighter/arena/arena.server";
import { ALL_SPECIALS, randomSpecial } from "@/lib/fighter/arena/config";
import { recordArenaMatch } from "../../actions";

export const metadata = { title: "Arena · Desafio" };

type Props = { params: Promise<{ studentId: string }> };

export default async function ArenaDesafioPage({ params }: Props) {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");

  const opponentId = (await params).studentId;
  if (!(await canChallenge(studentId, opponentId))) redirect("/dashboard/fighter/arena");

  const [me, op, extraStages] = await Promise.all([loadArenaFighter(studentId), loadArenaFighter(opponentId, { rival: true }), loadUnlockedStoryStages(studentId).catch(() => [])]);
  if (!me || !op) redirect("/dashboard/fighter/arena");
  // Uma Lenda controlada pela CPU muda de golpe especial em cada combate.
  const opSpecial = op.legend ? randomSpecial() : op.special;

  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-6">
      <ArenaGame
        extraStages={extraStages}
        player={{ name: me.name, level: me.level, look: me.look, attrs: me.attrs, special: me.special, legend: me.legend, techniques: me.techniques }}
        opponent={{ name: op.name, level: op.level, look: op.look, attrs: op.attrs, special: opSpecial, legend: op.legend, techniques: op.techniques, ai: opponentAi(op) }}
        opponentNote={op.legend ? `⭐ ${op.name} é uma LENDA da escola: atributos no máximo e bónus de Lenda. Hoje luta com o ${opSpecial.label}. Vencê-lo é o desafio máximo da Arena.` : `Desafio: o Fighter de ${op.name} luta sozinho, com os atributos e o golpe especial (${opSpecial.label}) dele. ${op.name} vai saber o resultado.`}
        schoolName={me.schoolName}
        onFinish={recordArenaMatch.bind(null, { mode: "DESAFIO", opponentId })}
        onSaveSize={me.needsSize ? saveFighterSize : undefined}
        exitHref="/dashboard/fighter/arena"
        specialChoices={me.legend ? ALL_SPECIALS : undefined}
      />
    </div>
  );
}
