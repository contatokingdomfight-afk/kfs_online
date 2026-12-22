import { HomePaymentPrompt } from "./HomePaymentPrompt";
import { HomeWellnessPrompt } from "./HomeWellnessPrompt";
import { HomeRpePrompt } from "./HomeRpePrompt";
import { HomeArenaCard } from "./HomeArenaCard";

/**
 * Página inicial: só um cartão de ação de cada vez, por prioridade —
 * 1 pagamento por fazer · 2 «Como estás hoje?» · 3 cansaço do treino · 4 Arena.
 * Cada cartão devolve null quando não se aplica; mostra-se o primeiro que existir.
 */
export async function HomeNextAction({ studentId, locale, hasPlan, hasCheckIn }: { studentId: string; locale: "pt" | "en"; hasPlan: boolean; hasCheckIn: boolean }) {
  const steps: (() => Promise<React.ReactNode>)[] = [() => HomePaymentPrompt({ studentId })];
  if (hasPlan && hasCheckIn) {
    steps.push(() => HomeWellnessPrompt({ studentId, locale }));
    steps.push(() => HomeRpePrompt({ studentId, locale }));
  }
  if (hasPlan) steps.push(() => HomeArenaCard({ studentId }));
  for (const step of steps) {
    const node = await step().catch((e) => {
      console.error("[home next action]", e);
      return null;
    });
    if (node) return node;
  }
  return null;
}
