import { redirect } from "next/navigation";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { ArenaGame } from "@/components/fighter/arena/ArenaGame";
import { canChallenge, loadArenaFighter, opponentAi } from "@/lib/fighter/arena/arena.server";
import { recordArenaMatch } from "../../actions";

export const metadata = { title: "Arena · Desafio" };

type Props = { params: Promise<{ studentId: string }> };

export default async function ArenaDesafioPage({ params }: Props) {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");

  const opponentId = (await params).studentId;
  if (!(await canChallenge(studentId, opponentId))) redirect("/dashboard/fighter/arena");

  const [me, op] = await Promise.all([loadArenaFighter(studentId), loadArenaFighter(opponentId)]);
  if (!me || !op) redirect("/dashboard/fighter/arena");

  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-6">
      <ArenaGame
        player={{ name: me.name, level: me.level, look: me.look, attrs: me.attrs, special: me.special, legend: me.legend }}
        opponent={{ name: op.name, level: op.level, look: op.look, attrs: op.attrs, special: op.special, legend: op.legend, ai: opponentAi(op) }}
        opponentNote={op.legend ? `⭐ ${op.name} é uma LENDA da escola: atributos no máximo e bónus de Lenda. Vencê-lo é o desafio máximo da Arena.` : `Desafio: o Fighter de ${op.name} luta sozinho, com os atributos e o golpe especial (${op.special.label}) dele. ${op.name} vai saber o resultado.`}
        schoolName={me.schoolName}
        onFinish={recordArenaMatch.bind(null, { mode: "DESAFIO", opponentId })}
        exitHref="/dashboard/fighter/arena"
      />
    </div>
  );
}
