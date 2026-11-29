import { ARENA_DAILY_SCORED_MATCHES, CPU_TIERS } from "@/lib/fighter/arena/config";
import { MAX_SIGNATURE_TECHNIQUES } from "@/lib/fighter/catalog";

const card = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4";
const h3 = "text-sm font-bold text-[var(--text-primary)] mb-2";
const p = "text-sm text-[var(--text-secondary)] leading-relaxed";

const ATTRS: [string, string, string][] = [
  ["🎯", "Técnico", "golpes mais fortes"],
  ["🧠", "Tático", "recuperas mais depressa depois de atacar"],
  ["🔋", "Físico", "mais energia e recuperação"],
  ["🛡️", "Mental", "aguentas mais quando a vida está baixa"],
  ["📜", "Teórico", "enches o ⚡ mais depressa"],
];

/** «Como funciona»: o jogo, como o Fighter fica mais forte e as Lendas. */
export function HowItWorks() {
  return (
    <section className="mt-6 flex flex-col gap-3" aria-labelledby="como-funciona">
      <h2 id="como-funciona" className="text-lg font-extrabold text-[var(--text-primary)]">Como funciona</h2>

      <div className="grid gap-3 md:grid-cols-2">
        <div className={card}>
          <h3 className={h3}>💪 Como o teu Fighter fica mais forte</h3>
          <p className={p}>
            O teu Fighter é o espelho do teu treino. Nada se compra e nada se ganha só a jogar: <b className="text-[var(--text-primary)]">o que conta é o tatame</b>.
          </p>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            <li className="text-[var(--text-secondary)]">
              <b className="text-[var(--text-primary)]">Atributos (0 a 10):</b> vêm das tuas avaliações de performance. Quando o coach te avalia e melhoras, o Fighter fica mais forte:
              <ul className="mt-1.5 grid gap-1 sm:grid-cols-2">
                {ATTRS.map(([icon, name, fx]) => (
                  <li key={name}>{icon} <b className="text-[var(--text-primary)]">{name}</b>: {fx}</li>
                ))}
              </ul>
            </li>
            <li className="text-[var(--text-secondary)]">
              <b className="text-[var(--text-primary)]">Golpe especial:</b> é a tua técnica de assinatura (até {MAX_SIGNATURE_TECHNIQUES}), marcada pelo coach quando vê que a dominas. Sem técnica marcada, o teu especial é o Teep.
            </li>
            <li className="text-[var(--text-secondary)]">
              <b className="text-[var(--text-primary)]">Físico do avatar:</b> pernas fortes, braços fortes, ombros largos, alto ou compacto. Também é o coach que marca, a partir do que vê no treino.
            </li>
            <li className="text-[var(--text-secondary)]">
              <b className="text-[var(--text-primary)]">Braçadeira:</b> tem as cores do teu grau real. Sobe de grau no exame e a braçadeira muda.
            </li>
            <li className="text-[var(--text-secondary)]">
              <b className="text-[var(--text-primary)]">Armário:</b> luvas, calções e efeitos desbloqueiam com o teu nível, as aulas e as semanas seguidas. São só para o visual: não dão força.
            </li>
          </ul>
          <p className={`${p} mt-3`}>
            Para ser justo para todos, a diferença entre um atributo 0 e um 10 é de no máximo 15 % na Arena: quem joga melhor pode ganhar a quem tem mais avaliação.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <div className={card}>
            <h3 className={h3}>🥊 A Arena</h3>
            <ul className="flex flex-col gap-1.5 text-sm text-[var(--text-secondary)]">
              <li><b className="text-[var(--text-primary)]">Treino contra a CPU:</b> {CPU_TIERS.length} sparrings, do {CPU_TIERS[0].name} ao {CPU_TIERS[CPU_TIERS.length - 1].name}. Vence um para desbloquear o seguinte.</li>
              <li><b className="text-[var(--text-primary)]">Desafios:</b> lutas contra o Fighter de um colega da tua escola, controlado pela CPU com os atributos e o estilo dele. Ele recebe o resultado e pode pedir a desforra.</li>
              <li><b className="text-[var(--text-primary)]">Combate:</b> 3 rounds de 45 segundos; ganha quem vencer 2. Cada golpe gasta energia; golpes certeiros enchem o ⚡ e, com 2 barras, soltas o especial. Combo: jab → direto → chute de trás.</li>
              <li><b className="text-[var(--text-primary)]">Pontos de Arena:</b> contam para o ranking da Arena da escola (últimos 30 dias). Só os primeiros {ARENA_DAILY_SCORED_MATCHES} combates de cada dia dão pontos. Não mexem no teu nível, nos atributos nem na graduação.</li>
            </ul>
          </div>

          <div className={card} style={{ borderColor: "#facc15" }}>
            <h3 className={h3}>⭐ As Lendas da escola</h3>
            <p className={p}>
              O <b className="text-[var(--text-primary)]">Icaro</b>, o <b className="text-[var(--text-primary)]">Oséias</b> e a <b className="text-[var(--text-primary)]">Kingdom Fight</b> são as Lendas da PM Team: têm a aura dourada, o armário inteiro desbloqueado, os atributos no máximo e um bónus de Lenda que nenhum aluno consegue atingir.
              São sempre os Fighters mais fortes. Desafiá-los é o teste máximo da Arena: quem ganha a uma Lenda tem muito para contar no treino seguinte.
            </p>
          </div>

          <div className={card}>
            <h3 className={h3}>🎮 Controlos</h3>
            <p className={p}>
              <b className="text-[var(--text-primary)]">Teclado:</b> ← → mover · U jab · I direto · J chute de frente · K chute de trás · L especial · S defender · P pausa · F ecrã inteiro.
              <br />
              <b className="text-[var(--text-primary)]">Telemóvel:</b> roda para a horizontal. Arrasta o polegar na barra da esquerda para andar e usa os botões da direita para atacar.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
