import { redirect } from "next/navigation";
import { canSeeStory } from "@/lib/fighter/arena/story-access.server";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { ArenaGame } from "@/components/fighter/arena/ArenaGame";
import { ALL_SPECIALS, cpuLook, modalityLook, modalitySpecial } from "@/lib/fighter/arena/config";
import { saveFighterSize } from "@/app/dashboard/fighter/size-action";
import { loadArenaFighter } from "@/lib/fighter/arena/arena.server";
import { getChapter, stepOpen, storyFoeAsTier, storyFoeAttrs } from "@/lib/fighter/arena/story";
import { foeStyle } from "@/lib/fighter/arena/story-styles";
import { loadStoryProgress } from "@/lib/fighter/arena/story.server";
import { recordArenaMatch } from "../../../actions";
import { StoryCutscene } from "../../StoryCutscene";

export const metadata = { title: "Arena · O Caminho do Dragão" };

type Props = { params: Promise<{ chapter: string; step: string }> };

/** Combate do Modo História: cena antes do mestre, cenário e modalidade do capítulo. */
export default async function StoryFightPage({ params }: Props) {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");
  if (!(await canSeeStory())) redirect("/dashboard/fighter/arena");
  const p = await params;
  const ch = getChapter(Number(p.chapter));
  const step = Number(p.step);
  const foe = ch?.foes.find((f) => f.step === step);
  if (!ch || !foe) redirect("/dashboard/fighter/arena/historia");
  const { states } = await loadStoryProgress(studentId);
  if (!stepOpen(states, ch.n, step)) redirect("/dashboard/fighter/arena/historia");

  const me = await loadArenaFighter(studentId);
  if (!me) redirect("/dashboard/fighter");

  const beaten = !!states.find((s) => s.n === ch.n)?.beaten;
  // A cena com o mestre só aparece antes do mestre (e no primeiro combate do capítulo, a abertura).
  const lines = foe.boss ? ch.intro : step === 1 && !beaten ? [{ who: "Narrador", text: ch.blurb }] : [];
  const rival = { ...cpuLook(storyFoeAsTier(foe)), ...foe.look };
  const total = ch.foes.length;

  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-6">
      <StoryCutscene lines={lines} place={`${ch.title} · ${ch.place}`} icon={ch.icon}>
        <ArenaGame
          player={{ name: me.name, level: me.level, look: me.look, attrs: me.attrs, special: me.special, legend: me.legend, techniques: me.techniques }}
          defaultModality={ch.modality}
          story
          rage={!!foe.boss}
          opponent={{
            name: foe.name, level: null,
            look: ch.modality === "muaythai" ? rival : modalityLook(rival, ch.modality),
            attrs: storyFoeAttrs(me.attrs, ch.n, foe),
            special: modalitySpecial(foe.special, ch.modality), ai: foe.ai, moveset: ch.modality, fight: foeStyle(ch.n, step),
          }}
          opponentNote={`${ch.icon} ${ch.title} · ${ch.place} · ${foe.boss ? "mestre" : `combate ${step} de ${total}`}. ${foe.style}`}
          schoolName={me.schoolName}
          onFinish={recordArenaMatch.bind(null, { mode: "HISTORIA", chapter: ch.n, step })}
          onSaveSize={me.needsSize ? saveFighterSize : undefined}
          exitHref="/dashboard/fighter/arena/historia"
          nextHref={step < total ? `/dashboard/fighter/arena/historia/${ch.n}/${step + 1}` : null}
          nextLabel={step < total ? (ch.foes[step]?.boss ? `Enfrentar ${ch.foes[step].name}` : "Próximo combate") : null}
          specialChoices={me.legend ? ALL_SPECIALS : undefined}
          defaultStage={ch.stage}
        />
      </StoryCutscene>
    </div>
  );
}
