"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import type { ArenaEngine, ArenaResult, ArenaWeapon } from "@/lib/fighter/arena/engine";
import type { ArenaAiProfile, ArenaFighterSetup } from "@/lib/fighter/arena/config";
import type { ArenaAudio } from "@/lib/fighter/arena/sound";
import type { Stage } from "@/lib/fighter/arena/stages";
import { DEFENSES, GestureGame, LESSONS, MOVES, type LessonId } from "./gesture-game";
import type { Replay } from "./replay";
import g from "./GesturePlay.module.css";

type Props = {
  player: ArenaFighterSetup;
  opponent: ArenaFighterSetup & { ai: ArenaAiProfile };
  createStage: () => Stage;
  lesson: LessonId | null;
  training: boolean;
  focus: ArenaWeapon | null;
  rage: boolean;
  touch: boolean;
  /** O jogo está deitado à mão (rodado 90° por CSS). */
  rotated: boolean;
  /** Telemóvel ao alto: pode deitar o jogo. */
  onTurn: (() => void) | null;
  paused: boolean;
  onPause: () => void;
  onFullscreen: () => void;
  onEnd: (r: ArenaResult) => void;
  /** Acabou (ou saltou) a lição. */
  onLesson: (next: LessonId | null) => void;
  engineRef: MutableRefObject<ArenaEngine | null>;
  audioRef: MutableRefObject<ArenaAudio | null>;
  replay: Replay;
  /** Outra lição ainda por fazer. */
  nextLesson: LessonId | null;
};

/** Ecrã do combate com gestos: a luta ocupa o ecrã todo e não há botões por cima dos lutadores. */
export function GesturePlay({ player, opponent, createStage, lesson, training, focus, rage, touch, rotated, onTurn, paused, onPause, onFullscreen, onEnd, onLesson, engineRef, audioRef, replay, nextLesson }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<GestureGame | null>(null);
  const [step, setStep] = useState(0);
  const cb = useRef({ onEnd, onPause, onFullscreen });
  cb.current = { onEnd, onPause, onFullscreen };

  useEffect(() => {
    const game = new GestureGame({
      root: rootRef.current!, player, opponent, stage: createStage(), touch, lesson, training, focus, rage, replay,
      sfx: (n) => audioRef.current?.sfx(n),
      onEnd: (r) => cb.current.onEnd(r), onPause: () => cb.current.onPause(), onFullscreen: () => cb.current.onFullscreen(),
      onStep: setStep,
    });
    gameRef.current = game; engineRef.current = game.engine;
    game.rotated = rotated;
    const audio = audioRef.current;
    audio?.startMusic();
    const onVisibility = () => { if (document.hidden) audio?.stopMusic(); else if (game.engine.phase !== "victory" && game.engine.phase !== "end") audio?.startMusic(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { document.removeEventListener("visibilitychange", onVisibility); audio?.stopMusic(); game.dispose(); gameRef.current = null; engineRef.current = null; };
    // Um combate por montagem (o `key` do ArenaGame recomeça); os lutadores não mudam a meio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (gameRef.current) { gameRef.current.rotated = rotated; gameRef.current.measure(); } }, [rotated]);

  const plan = lesson ? LESSONS[lesson] : [], now = plan[step], done = !!lesson && !now;
  const goOn = nextLesson === "def" ? "Aprender as defesas" : nextLesson === "atq" ? "Aprender os golpes" : training ? "Bater no saco" : "Lutar a sério";

  return (
    <div ref={rootRef} className={g.root} data-lesson={lesson ? (done ? "done" : "on") : undefined}>
      <canvas data-view="" className={g.view} />
      <div className={g.hud}>
        {(["p", "c"] as const).map((side) => (
          <div key={side} className={`${g.side} ${side === "c" ? g.right : ""}`}>
            <canvas data-face={side} width={96} height={96} />
            <div className={g.bars}>
              <div className={g.hp}><u data-lag={side} /><b data-hp={side} /></div>
              <div className={g.st}><b data-st={side} /></div>
              <div className={g.name}>{side === "p" ? player.name : opponent.name}</div>
              <div className={g.wins} data-wins={side}><i /><i /></div>
            </div>
          </div>
        ))}
        <div className={g.time} data-time="">45</div>
      </div>
      <div className={g.combo} data-combo=""><b /> golpes</div>
      <div className={g.msg} data-msg="" role="status" />
      <div className={g.zone} data-zone="">
        <div className={`${g.half} ${g.halfL}`}>{DEFENSES.map((d) => <span key={d.id} className={g.def}><i>{d.sign}</i>{d.label}</span>)}</div>
        <div className={`${g.half} ${g.halfR}`} />
      </div>
      <div className={g.hints} data-hints="" />
      <button type="button" className={g.special} data-special="" aria-label={`Golpe especial: ${player.special.label}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h6l-1 8 9-12h-6z" /></svg>
      </button>

      {lesson && (
        <div className={g.teach} data-side={now?.side} data-move={now?.move}>
          <div key={step} className={g.say} role="status">
            {now ? <><small>{step + 1} de {plan.length}</small>{touch ? now.touch : now.keys}</> : lesson === "def" ? "Já sabes defender" : "Já sabes atacar"}
          </div>
          {touch && now && <><div className={g.finger} />{now.side === "duo" && <div className={`${g.finger} ${g.still}`} />}</>}
        </div>
      )}
      {lesson && (done
        ? <button type="button" className={g.go} onClick={() => onLesson(nextLesson)}>{goOn}</button>
        : <button type="button" className={g.skip} onClick={() => gameRef.current?.goTo(step + 1)}>Saltar passo</button>)}
      <div className={g.sys}>
        {onTurn && <button type="button" onClick={onTurn} aria-label={rotated ? "Jogar ao alto" : "Jogar deitado"} title={rotated ? "Jogar ao alto" : "Jogar deitado"}>⟳</button>}
        <button type="button" onClick={onPause} aria-label={paused ? "Continuar" : "Pausa"}>{paused ? "▶" : "II"}</button>
      </div>
    </div>
  );
}

const RIGHT: [string, string, "tap" | "side" | "up" | "down" | "hold"][] = [["Tocar", "J", "tap"], ["Deslizar para o lado", "K", "side"], ["Deslizar para cima", "I", "up"], ["Deslizar para baixo", "U", "down"], ["Segurar", "O", "hold"]];
const DEF_TOUCH: Record<string, string> = { aparar: "tocar no momento certo", bloqueio: "segurar", canela: "segurar e puxar para cima", esquiva: "deslizar para trás", baixar: "deslizar para baixo", desvio: "deslizar para a frente", salto: "deslizar para cima" };
const DEF_FOR: Record<string, string> = { aparar: "socos", bloqueio: "socos e chutes ao corpo", canela: "low kick e chutes ao corpo", esquiva: "joelhadas e golpes diretos", baixar: "golpes à cabeça", desvio: "socos diretos e teep; entra logo", salto: "rasteiras" };

/** Lista de todos os golpes e defesas (ecrã inicial e pausa). */
export function GestureHelp({ touch }: { touch: boolean }) {
  return (
    <div className={g.help}>
      <table>
        <thead><tr><th scope="col">{touch ? "Mão direita" : "Tecla"}</th><th scope="col">Golpe</th><th scope="col">{touch ? "A segurar à esquerda" : "A segurar S"}</th></tr></thead>
        <tbody>{RIGHT.map(([t, k, id]) => <tr key={id}><th scope="row">{touch ? t : <kbd>{k}</kbd>}</th><td>{MOVES.livre[id]?.[1]}{id === "hold" ? " de braço" : ""}</td><td>{MOVES.guarda[id]?.[1]}</td></tr>)}</tbody>
      </table>
      <p>{touch ? "No ar" : "No ar (W)"}: cotovelo, joelho e chute voador, com os mesmos gestos. No clinch: {touch ? "toca" : "J"} para dar joelhadas e {touch ? "desliza para baixo" : "U"} para derrubar. {touch ? "Raio cheio" : "L"}: golpe especial.</p>
      <table>
        <thead><tr><th scope="col">{touch ? "Mão esquerda" : "Tecla"}</th><th scope="col">Defesa</th><th scope="col">Contra</th></tr></thead>
        <tbody>{DEFENSES.map((d) => <tr key={d.id}><th scope="row">{touch ? DEF_TOUCH[d.id] : <kbd>{d.key}</kbd>}</th><td>{d.label}</td><td>{DEF_FOR[d.id]}</td></tr>)}</tbody>
      </table>
      <p>Depois de uma boa defesa, ataca logo: +50% de dano.{touch ? "" : " A e D andam, P faz pausa."}</p>
    </div>
  );
}
