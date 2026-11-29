import { ARENA_DAILY_SCORED_MATCHES, CPU_TIERS } from "@/lib/fighter/arena/config";

const TIPS: [string, string, string][] = [
  ["💪", "Treina para ficar mais forte", "Os atributos vêm das tuas avaliações."],
  ["⚡", "O teu golpe especial", "É a técnica que o coach marca em ti."],
  ["👕", "O armário é só visual", "Desbloqueias peças a treinar. Não dão força."],
  ["🥊", "Arena", "Pontos de Arena: não mexem no nível nem nos graus."],
];

/** «Como funciona»: 4 dicas curtas e o detalhe escondido em «Saber mais». */
export function HowItWorks() {
  return (
    <section className="mt-5" aria-labelledby="como-funciona">
      <h2 id="como-funciona" className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Como funciona</h2>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {TIPS.map(([icon, title, text]) => (
          <div key={title} className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="text-lg leading-none" aria-hidden>{icon}</div>
            <div className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">{title}</div>
            <div className="text-xs text-[var(--text-secondary)]">{text}</div>
          </div>
        ))}
      </div>
      <details className="mt-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-secondary)]">
        <summary className="cursor-pointer font-semibold text-[var(--text-primary)]">Saber mais</summary>
        <ul className="mt-2 flex flex-col gap-1.5 pb-1">
          <li>Atributos de 0 a 10: Técnico, Tático, Físico, Mental e Teórico. Na Arena, a diferença máxima entre dois alunos é de 15 %, para ser justo.</li>
          <li>O coach também marca o teu físico (pernas fortes, ombros largos…) e o avatar muda. A braçadeira tem as cores do teu grau.</li>
          <li>Arena: {CPU_TIERS.length} sparrings da CPU e Desafios contra o Fighter dos colegas. Só os primeiros {ARENA_DAILY_SCORED_MATCHES} combates de cada dia dão pontos.</li>
          <li>No telemóvel, deita-o para jogar: a barra da esquerda anda, os botões da direita atacam.</li>
        </ul>
      </details>
    </section>
  );
}
