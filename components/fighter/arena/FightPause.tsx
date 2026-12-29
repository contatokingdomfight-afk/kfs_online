"use client";

import { useState } from "react";
import type { ArenaModality } from "@/lib/fighter/arena/config";
import { ArenaIcon } from "./ArenaIcon";
import { MoveSheet } from "./MoveList";
import f from "./FightScreens.module.css";

type Props = {
  /** Onde ficou a luta (ex. «Round 1, faltam 32 segundos»). */
  note: string;
  moveset: ArenaModality;
  gesture: boolean;
  touch: boolean;
  muted: boolean;
  fullscreen: boolean;
  training: boolean;
  /** Telemóvel ao alto: deitar ou levantar o jogo. */
  turn: { on: boolean; toggle: () => void } | null;
  onResume: () => void;
  onMute: () => void;
  onFullscreen: () => void;
  onLeave: () => void;
};

/** Menu de pausa: a luta fica parada atrás. */
export function FightPause({ note, moveset, gesture, touch, muted, fullscreen, training, turn, onResume, onMute, onFullscreen, onLeave }: Props) {
  const [list, setList] = useState(false);
  return (
    <div className={`${f.scr} ${f.over}`}>
      <div className={f.dim} />
      {list ? <MoveSheet moveset={moveset} gesture={gesture} touch={touch} onBack={() => setList(false)} onResume={onResume} /> : (
        <div className={f.sheet} role="dialog" aria-modal="true" aria-label="Pausa">
          <h2>Pausa</h2>
          <p>{note}</p>
          <button type="button" className={f.main} onClick={onResume} autoFocus>Continuar</button>
          <div className={`${f.tiles} ${turn ? f.four : ""}`}>
            <button type="button" aria-pressed={!muted} onClick={onMute}><ArenaIcon name={muted ? "mute" : "sound"} /><span>{muted ? "Som desligado" : "Som ligado"}</span></button>
            <button type="button" onClick={() => setList(true)}><ArenaIcon name="list" /><span>Golpes e defesas</span></button>
            {turn && <button type="button" onClick={turn.toggle}><ArenaIcon name="turn" /><span>{turn.on ? "Jogar ao alto" : "Deitar o jogo"}</span></button>}
            <button type="button" onClick={onFullscreen}><ArenaIcon name="full" /><span>{fullscreen ? "Sair do ecrã inteiro" : "Ecrã inteiro"}</span></button>
          </div>
          <button type="button" className={f.leave} onClick={onLeave}>{training ? "Sair do treino" : "Sair do combate"}</button>
        </div>
      )}
    </div>
  );
}
