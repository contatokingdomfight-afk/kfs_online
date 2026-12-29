import type { ReactNode } from "react";
import { MOVESET_UI } from "@/lib/fighter/arena/engine";
import type { ArenaModality } from "@/lib/fighter/arena/config";
import { ArenaIcon } from "./ArenaIcon";
import { DEFENSES, MOVES } from "./gesture-game";
import f from "./FightScreens.module.css";

const ATTACKS = [["●", "J", "tap"], ["→", "K", "side"], ["↑", "I", "up"], ["↓", "U", "down"], ["◉", "O", "hold"]] as const;
const DEF_FOR: Record<string, string> = { aparar: "socos, no momento certo", bloqueio: "socos e chutes ao corpo", canela: "low kick e chutes ao corpo", esquiva: "joelhadas e golpes diretos", baixar: "golpes à cabeça", desvio: "socos diretos e teep", salto: "rasteiras" };

const Line = ({ sign, name, note }: { sign: ReactNode; name: string; note?: string }) => <li><i>{sign}</i><b>{name}</b>{note && <span>{note}</span>}</li>;
const lower = (t: string) => t.charAt(0) + t.slice(1).toLowerCase();

/** Muay Thai: gestos no telemóvel, teclas no computador. */
function GestureMoves({ touch }: { touch: boolean }) {
  return <>
    {touch && <p>● tocar, ◉ segurar, setas: deslizar para esse lado. O adversário está à direita.</p>}
    <div className={f.moves}>
      <section>
        <h4>{touch ? "Mão esquerda: defesa" : "Defesa"}</h4>
        <ul>{DEFENSES.map((d) => <Line key={d.id} sign={touch ? d.sign : <kbd>{d.key}</kbd>} name={d.label} note={DEF_FOR[d.id]} />)}</ul>
      </section>
      <section>
        <h4>{touch ? "Mão direita: ataque" : "Ataque"}</h4>
        <small>{touch ? "Com a esquerda a segurar" : "Com S a segurar"}, sai o segundo golpe.</small>
        <ul>{ATTACKS.map(([sign, key, id]) => <Line key={id} sign={touch ? sign : <kbd>{key}</kbd>} name={MOVES.livre[id]?.[1] ?? ""} note={MOVES.guarda[id]?.[1]} />)}</ul>
      </section>
    </div>
    <p>
      <b>{touch ? "No ar" : "No ar (W)"}:</b> cotovelo, joelho e chute voador, com os mesmos {touch ? "gestos" : "botões"}. <b>No clinch:</b> {touch ? "toca" : "J"} para dar joelhadas e {touch ? "desliza para baixo" : "U"} para derrubar. <b>{touch ? "Raio cheio" : "L"}:</b> golpe especial. Depois de uma boa defesa, ataca logo: +50% de dano.{touch ? "" : " A e D andam, P faz pausa."}
    </p>
  </>;
}

/** Boxe e Jiu-Jitsu: jogam-se com botões. */
function ButtonMoves({ moveset, touch }: { moveset: ArenaModality; touch: boolean }) {
  const ui = MOVESET_UI[moveset], def = touch ? "DEF" : "S", key = (k: string) => (touch ? "●" : <kbd>{k}</kbd>);
  return <>
    <div className={f.moves}>
      <section>
        <h4>Defesa</h4>
        <ul>
          <Line sign="●" name="Perfeita" note={`${def} quando o «!» fica azul: não perdes vida`} />
          <Line sign="◀" name="Para trás" note={`${def} e andar para longe`} />
          <Line sign="▶" name="Por baixo" note={`${def} e andar para o adversário: golpes à cabeça`} />
        </ul>
      </section>
      <section>
        <h4>Ataque</h4>
        <ul>
          <Line sign={key("U")} name={lower(ui.jab)} /><Line sign={key("I")} name={lower(ui.cross)} />
          <Line sign={key("J")} name={lower(ui.kickF)} /><Line sign={key("K")} name={lower(ui.kickR)} />
          {ui.sweep && <Line sign={key("O")} name={lower(ui.sweep)} note="de perto" />}
          <Line sign={touch ? "⚡" : <kbd>L</kbd>} name="Especial" note="com o ⚡ cheio" />
        </ul>
      </section>
    </div>
    <p>
      {moveset === "bjj" && <><b>Finalizar:</b> derruba primeiro e carrega no ⚡ com o adversário no chão. As quedas não se bloqueiam: esquiva-te para trás. A pegada enche o ⚡ depressa. </>}
      <b>Contra-ataque:</b> ataca logo a seguir a uma boa defesa: +50% de dano.{touch ? "" : ` Setas para andar${ui.jump ? ", ↑ para saltar" : ""}.`}
    </p>
  </>;
}

/** Folha «Golpes e defesas» (preparação e pausa). `onResume` só existe na pausa. */
export function MoveSheet({ moveset, gesture, touch, onBack, onResume }: { moveset: ArenaModality; gesture: boolean; touch: boolean; onBack: () => void; onResume?: () => void }) {
  return (
    <div className={`${f.sheet} ${f.listSheet}`} role="dialog" aria-modal="true" aria-label="Golpes e defesas">
      <div className={f.sheetHead}><button type="button" onClick={onBack} aria-label="Voltar" autoFocus><ArenaIcon name="back" /></button><h2>Golpes e defesas</h2></div>
      <div className={f.scroll}>{gesture ? <GestureMoves touch={touch} /> : <ButtonMoves moveset={moveset} touch={touch} />}</div>
      <button type="button" className={f.main} onClick={onResume ?? onBack}>{onResume ? "Continuar" : "Fechar"}</button>
    </div>
  );
}
