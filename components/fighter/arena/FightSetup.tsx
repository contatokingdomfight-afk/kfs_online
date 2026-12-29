"use client";

import { useEffect, useRef, useState } from "react";
import { BRAND_EMBLEM_HEADER } from "@/lib/brand";
import { ARENA_MODALITIES, type ArenaFighterSetup, type ArenaModality, type ArenaSpecial } from "@/lib/fighter/arena/config";
import { ARENA_FLOOR, ARENA_W } from "@/lib/fighter/arena/engine";
import { createStage, type StageId } from "@/lib/fighter/arena/stages";
import { drawVectorBag, drawVectorFighter, drawVectorShadow } from "@/lib/fighter/arena/vector/draw";
import { GUARD, solve } from "@/lib/fighter/arena/vector/rig";
import { ArenaIcon } from "./ArenaIcon";
import { bodyLook } from "./gesture-game";
import { MoveSheet } from "./MoveList";
import f from "./FightScreens.module.css";

const STAGE_H = 270;

/** Emblema da escola para os cenários (carregado uma vez; os cenários desenham-no assim que estiver pronto). */
let emblemImg: HTMLImageElement | null = null;
export function getEmblem(): HTMLImageElement {
  if (!emblemImg) { emblemImg = new Image(); emblemImg.src = BRAND_EMBLEM_HEADER; }
  return emblemImg;
}

/** Miniatura de um cenário (desenhada uma vez; volta a desenhar quando o emblema carrega). */
function StageThumb({ id, name, schoolName, selected, onSelect }: { id: StageId; name: string; schoolName: string; selected: boolean; onSelect: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null), btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const img = getEmblem();
    const paint = () => createStage(id, schoolName, img).draw(ctx, 40);
    paint();
    img.addEventListener("load", paint);
    return () => img.removeEventListener("load", paint);
  }, [id, schoolName]);
  // O lugar escolhido fica à vista na fila.
  useEffect(() => {
    const b = btn.current, row = b?.parentElement;
    if (selected && b && row) row.scrollLeft = b.offsetLeft - (row.clientWidth - b.clientWidth) / 2;
  }, [selected]);
  return (
    <button ref={btn} type="button" role="radio" aria-checked={selected} onClick={onSelect}>
      <canvas ref={ref} width={ARENA_W} height={STAGE_H} />
      <span>{name}</span>
    </button>
  );
}

type Props = {
  player: ArenaFighterSetup;
  /** Visual do aluno na modalidade escolhida. */
  look: ArenaFighterSetup["look"];
  special: ArenaSpecial;
  opponent: ArenaFighterSetup;
  note: string;
  schoolName: string;
  training: boolean;
  touch: boolean;
  gesture: boolean;
  modality: ArenaModality;
  /** `null` = modalidade fixa (Reinos e Modo História). */
  onModality: ((m: ArenaModality) => void) | null;
  /** Lendas escolhem o especial («random» sorteia). */
  specials?: ArenaSpecial[];
  specialPick: string;
  onSpecial: (label: string) => void;
  stages: { id: StageId; name: string }[];
  stageId: StageId;
  onStage: (id: StageId) => void;
  /** Lições já feitas todas: passa de «aprender» a «rever». */
  learnt: boolean;
  onLearn: (what: "next" | "def") => void;
  fullscreen: boolean;
  onFullscreen: () => void;
  onBack: () => void;
  onFight: () => void;
};

const ATTRS = [["tecnico", "Técnico"], ["tatico", "Tático"], ["fisico", "Físico"], ["mental", "Mental"], ["teorico", "Teórico"]] as const;
const small = (t: string) => t.toLowerCase();

/** Preparação do combate: os dois lutadores já no cenário escolhido. */
export function FightSetup({ player, look, special, opponent, note, schoolName, training, touch, gesture, modality, onModality, specials, specialPick, onSpecial, stages, stageId, onStage, learnt, onLearn, fullscreen, onFullscreen, onBack, onFight }: Props) {
  const rootRef = useRef<HTMLDivElement>(null), sceneRef = useRef<HTMLCanvasElement>(null), dockRef = useRef<HTMLDivElement>(null);
  const [help, setHelp] = useState(false);
  const looks = useRef({ me: look, foe: opponent.look });
  looks.current = { me: look, foe: opponent.look };

  useEffect(() => {
    const root = rootRef.current, cv = sceneRef.current, dock = dockRef.current, c = cv?.getContext("2d");
    if (!root || !cv || !dock || !c) return;
    const back = document.createElement("canvas");
    back.width = ARENA_W; back.height = STAGE_H;
    const b = back.getContext("2d")!, stage = createStage(stageId, schoolName, getEmblem());
    let w = 0, h = 0, floor = 0, dpr = 1;
    const measure = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = root.clientWidth; h = root.clientHeight; floor = dock.offsetTop - 6;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      root.style.setProperty("--floor", `${floor}px`);
    };
    let from = looks.current, me = bodyLook({ ...from.me, aura: null }), foe = bodyLook({ ...from.foe, aura: null });
    const draw = (t: number) => {
      if (!w || !h) return;
      if (from.me !== looks.current.me || from.foe !== looks.current.foe) { from = looks.current; me = bodyLook({ ...from.me, aura: null }); foe = bodyLook({ ...from.foe, aura: null }); }
      const tall = h > w, z = tall ? w / 255 : Math.max(w / ARENA_W, h / 280), cx = ARENA_W / 2;
      stage.draw(b, t);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = "#0b0812"; c.fillRect(0, 0, w, h);
      c.translate(w / 2 - cx * z, floor - ARENA_FLOOR * z); c.scale(z, z);
      c.imageSmoothingEnabled = false;
      c.drawImage(back, 0, 0, ARENA_W, 2, 0, -900, ARENA_W, 901); // por cima do cenário, continua o teto
      c.drawImage(back, 0, 0);
      c.imageSmoothingEnabled = true;
      // Encolhe os lutadores quando a altura é pouca, para não taparem os nomes.
      const size = Math.min(1, (floor - (tall ? 112 : 46)) / (178 * z)), gap = tall ? 70 : Math.min(130, (w / z) * 0.27);
      const breathe = Math.sin(t / 16), pose = { ...GUARD, lean: GUARD.lean + breathe, uF: GUARD.uF + breathe * 1.5, uB: GUARD.uB + breathe * 1.5 };
      const put = (x: number, paint: () => void) => { c.save(); c.translate(x, ARENA_FLOOR); c.scale(size, size); paint(); c.restore(); };
      const fighter = (l: typeof me, dir: 1 | -1) => { const rig = solve(pose, 0, dir, "H"); drawVectorShadow(c, rig, 0); drawVectorFighter(c, rig, l, 0, "calm", t); };
      put(cx - gap, () => fighter(me, 1));
      put(cx + gap, () => { if (training) { c.translate(0, -ARENA_FLOOR); drawVectorBag(c, 0, ARENA_FLOOR, 0, false); } else fighter(foe, -1); });
    };
    measure(); draw(0);
    let raf = 0, t = 0;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Metade dos quadros chega para o cenário mexer e poupa bateria.
    const tick = () => { t++; if (still ? t % 30 === 0 : t % 2 === 0) draw(still ? 0 : t); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    const ro = new ResizeObserver(() => { measure(); draw(t); });
    ro.observe(root); ro.observe(dock);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [stageId, schoolName, training]);

  const longNote = note.length > 64;
  const chosen = specials ? (specialPick === "random" ? "aleatório" : small(specialPick)) : small(special.label);
  return (
    <div ref={rootRef} className={f.scr}>
      <canvas ref={sceneRef} className={f.scene} aria-hidden="true" />
      <div className={f.shade} />
      <header className={f.top}>
        <button type="button" onClick={onBack} aria-label="Voltar à Arena"><ArenaIcon name="back" /></button>
        <p>{longNote ? "" : note}</p>
        <div>
          <button type="button" onClick={() => setHelp(true)} aria-label="Golpes e defesas" title="Golpes e defesas"><ArenaIcon name="help" /></button>
          <button type="button" onClick={onFullscreen} aria-label={fullscreen ? "Sair do ecrã inteiro" : "Ecrã inteiro"} title={fullscreen ? "Sair do ecrã inteiro" : "Ecrã inteiro"}><ArenaIcon name="full" /></button>
        </div>
      </header>
      <div className={f.names}>
        <div><b>{player.name}</b><span>Nível {player.level ?? 1} · especial: {chosen}</span></div>
        {training
          ? <div><b>Saco</b><span>Vê o dano de cada golpe</span></div>
          : <div><b>{opponent.legend ? "⭐ " : ""}{opponent.name}</b><span>{opponent.level ? `Nível ${opponent.level}` : "CPU"} · especial: {small(opponent.special.label)}</span></div>}
      </div>
      <div className={f.gap} />

      <div ref={dockRef} className={f.dock}>
        {!training && (
          <div className={f.mid} role="group" aria-label="Atributos comparados">
            <em aria-hidden="true">VS</em>
            {ATTRS.map(([k, label]) => {
              const a = player.legend ? 10 : player.attrs[k], o = opponent.legend ? 10 : opponent.attrs[k];
              return (
                <div key={k} className={f.att}>
                  <small>{player.legend ? "MAX" : a.toFixed(0)}</small><u><i style={{ width: `${a * 10}%` }} /></u>
                  <span>{label}</span>
                  <u><i style={{ width: `${o * 10}%` }} /></u><small>{opponent.legend ? "MAX" : o.toFixed(0)}</small>
                </div>
              );
            })}
          </div>
        )}
        <div className={f.pick}>
          {longNote && <p className={f.note}>{note}</p>}
          {(onModality || (specials && specials.length > 0)) && (
            <div className={f.line}>
              {onModality && (
                <div className={f.seg} role="radiogroup" aria-label="A tua modalidade">
                  {ARENA_MODALITIES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={modality === m.id} title={m.desc} onClick={() => onModality(m.id)}>{m.name}</button>)}
                </div>
              )}
              {specials && specials.length > 0 && (
                <label className={f.special}>Especial
                  <select value={specialPick} onChange={(e) => onSpecial(e.target.value)}>
                    <option value="random">Aleatório</option>
                    {specials.map((x) => <option key={x.label} value={x.label}>{x.label.charAt(0) + small(x.label.slice(1))}</option>)}
                  </select>
                </label>
              )}
            </div>
          )}
          <div className={f.places} role="radiogroup" aria-label="Lugar do combate">
            {stages.map((st) => <StageThumb key={st.id} id={st.id} name={st.name} schoolName={schoolName} selected={stageId === st.id} onSelect={() => onStage(st.id)} />)}
          </div>
        </div>
        <div className={f.go}>
          {gesture && (
            <div className={f.learn}>
              <button type="button" onClick={() => onLearn("next")}><ArenaIcon name="learn" />{learnt ? "Rever os golpes" : "Aprender os comandos"}</button>
              {learnt && <button type="button" onClick={() => onLearn("def")}>Rever as defesas</button>}
            </div>
          )}
          <button type="button" className={f.main} onClick={onFight}>{training ? "Treinar" : "Lutar"}</button>
        </div>
      </div>
      {help && <div className={f.overlay}><div className={f.dim} onClick={() => setHelp(false)} /><MoveSheet moveset={modality} gesture={gesture} touch={touch} onBack={() => setHelp(false)} /></div>}
    </div>
  );
}
