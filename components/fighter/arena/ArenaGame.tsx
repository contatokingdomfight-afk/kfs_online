"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from "react";
import { createPortal } from "react-dom";
import { Press_Start_2P } from "next/font/google";
import {
  ArenaEngine,
  MOVESET_UI,
  ARENA_FLOOR,
  ARENA_W,
  POSE_H,
  POSE_W,
  buildPoses,
  type ArenaResult,
  type ArenaWeapon,
  type Fighter,
  type PoseName,
} from "@/lib/fighter/arena/engine";
import { ARENA_MODALITIES, modalityLook, modalitySpecial, type ArenaAiProfile, type ArenaFighterSetup, type ArenaModality, type ArenaMoveName, type ArenaSpecial } from "@/lib/fighter/arena/config";
import { STAGES, STORY_STAGES, createStage, type StageId } from "@/lib/fighter/arena/stages";
import { HD_IDLE_B, HD_POSES, SK_CX, SK_FOOT, SK_H, SK_HD_R, SK_HD_SCALE, SK_SCALE, SK_W, buildSkeletonPoses, drawSkeletonFighter, exprOf, lerpJoints } from "@/lib/fighter/arena/skeleton";
import { ArenaAudio } from "@/lib/fighter/arena/sound";
import { NO_WEAKNESS_TIP } from "@/lib/fighter/arena/story-styles";
import { VectorAnimator } from "@/lib/fighter/arena/vector/animator";
import { bagRig, drawVectorBag, drawVectorFighter, drawVectorShadow, drawVectorStar, drawVectorTrail, vectorLook } from "@/lib/fighter/arena/vector/draw";
import { engineTechLevels } from "@/lib/fighter/arena/techniques";
import { BRAND_EMBLEM_HEADER } from "@/lib/brand";
import { PixelFighter } from "@/components/fighter/PixelFighter";
import type { BodyShape } from "@/lib/fighter/pixel-fighter";
import { GestureHelp, GesturePlay } from "./GesturePlay";
import type { LessonId } from "./gesture-game";
import { REPLAY_FPS, REPLAY_FRAMES, REPLAY_VECTOR, newReplay, recordFrame, type Replay } from "./replay";
import { SizeDialog } from "./SizeDialog";
import g from "./GesturePlay.module.css";
import s from "./ArenaGame.module.css";

const pixel = Press_Start_2P({ weight: "400", subsets: ["latin"], variable: "--font-pixel", display: "swap" });

export type ArenaFinishResponse = { points: number; note?: string | null; error?: string | null; /** CPU: o sparring seguinte já está desbloqueado. */ nextOpen?: boolean };

type Props = {
  player: ArenaFighterSetup;
  opponent: ArenaFighterSetup & { ai: ArenaAiProfile };
  /** Texto curto do adversário no ecrã inicial (ex. «Sparring nível 2 · pressiona sempre»). */
  opponentNote: string;
  schoolName: string;
  /** Grava o resultado no servidor e devolve os Pontos de Arena (não usado no treino). */
  onFinish?: (r: ArenaResult) => Promise<ArenaFinishResponse>;
  /** Modo treino: o adversário é um saco; sem tempo, sem resultado e sem pontos. */
  training?: boolean;
  exitHref: string;
  /** Ligação extra no fim (ex. próximo nível da CPU). */
  nextHref?: string | null;
  nextLabel?: string | null;
  /** Cenário escolhido à partida (o aluno pode trocar no ecrã inicial). */
  defaultStage?: StageId;
  /** Lendas: golpes especiais que podem escolher antes do combate (com a opção «Aleatório»). */
  specialChoices?: ArenaSpecial[];
  /** Modalidade com que o aluno começa (pode trocar no ecrã antes da luta). O `player` vem com o visual e o especial de Muay Thai. */
  defaultModality?: ArenaModality;
  /** Reinos: arma em foco (+50% de dano) e modalidade fixa (Muay Thai). */
  focus?: ArenaWeapon | null;
  /** Cenários do Modo História já abertos (aparecem a seguir aos normais). */
  extraStages?: StageId[];
  /** Modo História: cenário fixo do capítulo e modalidade fixa. */
  story?: boolean;
  /** Modo História: o mestre fica furioso no segundo round. */
  rage?: boolean;
  /** Boneco em vetor e regras novas (omissão). `false` = os antigos, em píxeis. */
  newSprites?: boolean;
  /** Falta a altura ou o peso na ficha: o jogo pede-os antes de lutar e guarda-os com isto. */
  onSaveSize?: (heightCm: number, weightKg: number) => Promise<{ error?: string; body?: BodyShape | null }>;
};

const S = 4; // pixels de jogo por pixel do sprite
const KEYMAP: Record<string, ArenaMoveName | "left" | "right" | "block" | "jump"> = {
  ArrowUp: "jump", w: "jump", W: "jump", " ": "jump", o: "sweep", O: "sweep",
  ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
  u: "jab", U: "jab", i: "cross", I: "cross", j: "kickF", J: "kickF", k: "kickR", K: "kickR", l: "special", L: "special",
  s: "block", S: "block", ArrowDown: "block",
};

/**
 * Poses do lutador. Boneco novo (por esqueleto, ver skeleton.ts: grelha 64×50 a ×2) ou o boneco de
 * sempre (grelha 32×25 a ×4). O que se vê hoje é o em vetor (`NEW_SPRITES`).
 */
type SpriteKind = "old" | "skeleton" | "hd" | "vector";
/** Boneco novo em toda a Arena: em vetor (2026-12-28). Para voltar aos píxeis, trocar por "hd". */
const NEW_SPRITES = "vector" as SpriteKind;
function poseCanvases(look: ArenaFighterSetup["look"], kind: SpriteKind): Record<PoseName, HTMLCanvasElement> {
  const grids = kind === "old" ? buildPoses(look) : buildSkeletonPoses(look, kind === "hd" ? SK_HD_R : 1);
  const out = {} as Record<PoseName, HTMLCanvasElement>;
  for (const [name, g] of Object.entries(grids) as [PoseName, (string | null)[][]][]) out[name] = gridCanvas(g);
  return out;
}
function gridCanvas(g: (string | null)[][]): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = g[0].length; c.height = g.length;
  const x = c.getContext("2d")!;
  g.forEach((row, y) => row.forEach((col, i) => { if (col) { x.fillStyle = col; x.fillRect(i, y, 1, 1); } }));
  return c;
}
/** Silhueta preta da pose (sombra do boneco HD). */
const blackCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function blackOf(img: HTMLCanvasElement): HTMLCanvasElement {
  let w = blackCache.get(img);
  if (!w) {
    w = document.createElement("canvas"); w.width = img.width; w.height = img.height;
    const x = w.getContext("2d")!; x.drawImage(img, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#0b0716"; x.fillRect(0, 0, w.width, w.height);
    blackCache.set(img, w);
  }
  return w;
}
/** Silhueta branca da pose (boneco HD: quem leva o golpe fica todo branco uns quadros). */
const whiteCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function whiteOf(img: HTMLCanvasElement): HTMLCanvasElement {
  let w = whiteCache.get(img);
  if (!w) {
    w = document.createElement("canvas"); w.width = img.width; w.height = img.height;
    const x = w.getContext("2d")!; x.drawImage(img, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#ffffff"; x.fillRect(0, 0, w.width, w.height);
    whiteCache.set(img, w);
  }
  return w;
}
/** Onde se desenha a pose: o centro do corpo em x do lutador e os pés no chão. */
const poseGeometry = (kind: SpriteKind) => {
  if (kind === "old") return { PX: -12 * S, PW: POSE_W * S, PH: POSE_H * S, FOOT: (POSE_H - 1) * S };
  // HD (Modo História): grelha 2× mais fina e 1,5× maior no ecrã (as distâncias do motor já servem este tamanho).
  const k = kind === "hd" ? SK_HD_SCALE : SK_SCALE;
  return { PX: -SK_CX * k, PW: SK_W * k, PH: SK_H * k, FOOT: SK_FOOT * k };
};

/** Emblema da escola para os cenários (carregado uma vez; os cenários desenham-no assim que estiver pronto). */
let emblemImg: HTMLImageElement | null = null;
function getEmblem(): HTMLImageElement {
  if (!emblemImg) { emblemImg = new Image(); emblemImg.src = BRAND_EMBLEM_HEADER; }
  return emblemImg;
}

/** Miniatura de um cenário (desenhada uma vez; volta a desenhar quando o emblema carrega). */
function StageThumb({ id, name, schoolName, selected, onSelect }: { id: StageId; name: string; schoolName: string; selected: boolean; onSelect: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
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
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className={`${s.thumb} ${selected ? s.thumbOn : ""}`}>
      <canvas ref={ref} width={480} height={270} />
      <span>{name}</span>
    </button>
  );
}

/**
 * Pede ao sistema para rodar para a horizontal. Devolve true só se rodou mesmo:
 * no iPhone/Safari não existe `orientation.lock` e aí o próprio jogo tem de rodar.
 */
async function lockLandscape(): Promise<boolean> {
  const o = (window.screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
  if (!o || typeof o.lock !== "function") return false;
  try { await o.lock("landscape"); return true; } catch { return false; }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Monta um vídeo curto (normal + câmara lenta + cartão final) para partilhar. Devolve null se o browser não deixar. */
async function buildKoVideo(rp: Replay, title: string, sub: string, font: string, smooth = false): Promise<File | null> {
  if (typeof MediaRecorder === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 960; c.height = 540;
  if (typeof (c as HTMLCanvasElement & { captureStream?: unknown }).captureStream !== "function") return null;
  const mime = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } });
  if (!mime) return null;
  const n = Math.min(rp.count, REPLAY_FRAMES);
  if (n < 10) return null;
  const ordered = Array.from({ length: n }, (_, i) => rp.frames[(rp.next - n + i + REPLAY_FRAMES) % REPLAY_FRAMES]);
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = smooth;
  const label = (big: string, small: string) => {
    x.textAlign = "center";
    x.font = `36px ${font}`; x.fillStyle = "#000"; x.fillText(big, 483, 83); x.fillStyle = "#fde047"; x.fillText(big, 480, 80);
    x.font = `14px ${font}`; x.fillStyle = "#000"; x.fillText(small, 481, 513); x.fillStyle = "#fff"; x.fillText(small, 480, 512);
  };
  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((r) => { rec.onstop = () => r(); });
  rec.start(250);
  for (const fr of ordered) { x.drawImage(fr, 0, 0, 960, 540); label("", sub); await sleep(1000 / REPLAY_FPS); }
  // Câmara lenta do momento do KO.
  for (const fr of ordered.slice(Math.max(0, n - 22), n - 4)) { x.drawImage(fr, 0, 0, 960, 540); label("KO!", "câmara lenta"); await sleep(3000 / REPLAY_FPS); }
  x.fillStyle = "#05060a"; x.fillRect(0, 0, 960, 540);
  x.drawImage(ordered[n - 1], 240, 100, 480, 270);
  x.textAlign = "center"; x.font = `40px ${font}`; x.fillStyle = "#fde047"; x.fillText(title, 480, 70);
  x.font = `16px ${font}`; x.fillStyle = "#fff"; x.fillText(sub, 480, 420); x.fillStyle = "#f97316"; x.fillText("ARENA · KINGDOM FIGHT SCHOOL", 480, 470);
  await sleep(1400);
  rec.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());
  const type = mime.split(";")[0];
  return new File([new Blob(chunks, { type })], `ko-arena.${type === "video/mp4" ? "mp4" : "webm"}`, { type });
}

function coachTip(st: ArenaResult["stats"]): string {
  const acc = st.thrown ? st.landed / st.thrown : 0;
  if (acc < 0.45) return "falhaste muitos golpes por estares longe. No treino, trabalha a <b>gestão de distância</b>: é o teu atributo <b>Tático</b>.";
  if (st.blocked < 3) return "quase não defendeste. Pede ao coach para trabalhar a <b>guarda e as defesas</b>: sobe o teu <b>Técnico</b>.";
  if (st.bestCombo < 3) return "acertas golpes soltos. Treina a combinação <b>jab, direto, chute de trás</b>: é a base do Muay Thai.";
  return "boa gestão do combate! Usa mais o teu golpe especial para afastar o adversário quando ele pressiona.";
}

/** Defesas do Boxe e do Jiu-Jitsu, que se jogam com botões (o Muay Thai tem o GestureHelp). */
function AdvancedHelp({ moveset, touch }: { moveset: ArenaModality; touch: boolean }) {
  const def = touch ? "DEF" : "S";
  return (
    <div className={s.adv}>
      <ul>
        <li><b>Defesa perfeita:</b> toca em <kbd>{def}</kbd> quando o «!» fica azul. Não perdes vida.</li>
        <li><b>Esquiva:</b> <kbd>{def}</kbd> + ◀ para trás, <kbd>{def}</kbd> + ▶ por baixo dos golpes à cabeça.</li>
        {moveset === "bjj" && <li><b>Finalizar:</b> derruba primeiro e carrega no ⚡ com o adversário no chão. As quedas não se bloqueiam: esquiva-te para trás. A pegada enche o ⚡ depressa.</li>}
        <li><b>Contra-ataque:</b> ataca logo a seguir a uma boa defesa: +50% de dano.</li>
        <li>▶ é para o lado do adversário, ◀ é para longe dele.{touch ? "" : " Setas para andar, L é o especial."}</li>
      </ul>
    </div>
  );
}

export function ArenaGame({ player, opponent, opponentNote, schoolName, onFinish, exitHref, nextHref, nextLabel, defaultStage = "kingdom", specialChoices: allChoices, defaultModality = "muaythai", training = false, focus = null, extraStages = [], story = false, rage = false, newSprites = true, onSaveSize }: Props) {
  // Boneco e regras novas para todos. Para voltar aos antigos: `newSprites = false` na linha de cima.
  const kind: SpriteKind = newSprites ? NEW_SPRITES : "old";
  const vector = kind === "vector";
  /** Píxeis do canvas por píxel de jogo (o motor conta sempre em 480×270). */
  const res = vector ? 2 : 1;
  // Cada lutador na sua modalidade: o aluno escolhe a dele, independente da do adversário.
  const [playerMod, setPlayerMod] = useState<ArenaModality>(defaultModality);
  /** Muay Thai joga-se por gestos, com a luta no ecrã todo; o Boxe e o Jiu-Jitsu ficam com os botões. */
  const gesture = vector && playerMod === "muaythai";
  const [body, setBody] = useState<BodyShape | null>(player.look.body ?? null);
  const fighter: ArenaFighterSetup = {
    ...player,
    look: { ...modalityLook(player.look, playerMod, !!player.legend), body },
    special: modalitySpecial(player.special, playerMod),
    moveset: playerMod,
  };
  // Lendas escolhem o especial: no Boxe só socos; no Jiu-Jitsu é sempre a finalização.
  const specialChoices = !allChoices || playerMod === "bjj" ? undefined
    : playerMod === "boxe" ? allChoices.filter((x) => ["jab", "cross", "hook", "upper"].includes(x.pose)) : allChoices;
  // Golpe especial deste combate: o do lutador, ou o escolhido pela Lenda («random» sorteia ao começar).
  const [specialPick, setSpecialPick] = useState<string>("random");
  const [special, setSpecial] = useState<ArenaSpecial>(fighter.special);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const msgRef = useRef<HTMLDivElement>(null);
  const comboRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ArenaEngine | null>(null);
  const [screen, setScreen] = useState<"start" | "play" | "end">("start");
  const [fs, setFs] = useState(false);
  const [touch, setTouch] = useState(false);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<ArenaResult | null>(null);
  const [saved, setSaved] = useState<ArenaFinishResponse | null>(null);
  const replayRef = useRef<Replay>(newReplay());
  const [koVideo, setKoVideo] = useState<File | null | "busy">(null);
  // Sem rede no fim do combate: guarda o resultado e tenta de novo quando a ligação voltar.
  const pendingRef = useRef<ArenaResult | null>(null);
  const [runId, setRunId] = useState(0);
  // Som: efeitos + música chiptune; a preferência (com/sem som) fica guardada neste dispositivo.
  const audioRef = useRef<ArenaAudio | null>(null);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    try { setMuted(localStorage.getItem("arena-muted") === "1"); } catch { /* sem armazenamento */ }
    return () => { audioRef.current?.dispose(); audioRef.current = null; };
  }, []);
  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    audioRef.current?.setMuted(m);
    if (!m) audioRef.current?.startMusic();
    try { localStorage.setItem("arena-muted", m ? "1" : "0"); } catch { /* sem armazenamento */ }
  };
  const [stageId, setStageId] = useState<StageId>(defaultStage);
  const [showHelp, setShowHelp] = useState(false);
  const moveset = playerMod;
  const ui = MOVESET_UI[moveset];
  // Livro de técnicas: golpes ainda trancados aparecem com cadeado.
  const myTech = engineTechLevels(player.techniques, playerMod);
  const lockedKey = (k: "jab" | "cross" | "kickF" | "kickR" | "sweep") => myTech[k] === 0;
  // App instalada presa na vertical (manifest) ou iPhone: se o ecrã está na vertical, o próprio jogo roda 90°.
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(orientation: portrait)");
    const on = () => setPortrait(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  // Quando o sistema aceita rodar para a horizontal (ecrã inteiro no Android, app instalada), o jogo
  // não roda por cima: as duas rotações juntas davam «giros» esquisitos.
  const [sysLandscape, setSysLandscape] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  // Voltar à Arena: a página fica pré-carregada para a mudança ser quase imediata.
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { router.prefetch(exitHref); }, [router, exitHref]);
  const goBack = () => {
    if (leaving) return;
    setLeaving(true);
    if (engineRef.current) engineRef.current.paused = true;
    audioRef.current?.stopMusic();
    void exitFs();
    router.push(exitHref);
  };
  const resume = () => { engineRef.current?.togglePause(); setPaused(!!engineRef.current?.paused); };
  useEffect(() => setPortalReady(true), []);
  // Com gestos joga-se ao alto; quem quiser deita o jogo com o ⟳. Os ecrãs de início e fim ficam sempre ao alto.
  const [sideways, setSideways] = useState(false);
  const upright = touch && portrait && !sysLandscape;
  const rotated = upright && screen === "play" && (!gesture || sideways);
  // Ao sair da página, devolve a orientação ao sistema.
  useEffect(() => () => {
    try { (window.screen as unknown as { orientation?: { unlock?: () => void } }).orientation?.unlock?.(); } catch { /* opcional */ }
  }, []);

  // Pré-visualização do cenário atrás do ecrã inicial.
  useEffect(() => {
    if (screen !== "start") return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(res, 0, 0, res, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const stage = createStage(stageId, schoolName, getEmblem());
    let raf = 0, t = 0;
    stage.draw(ctx, 0);
    const tick = () => { t++; stage.draw(ctx, t); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [screen, stageId, schoolName, res]);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const sendResult = (r: ArenaResult) => {
    if (!finishRef.current) { setSaved({ points: 0 }); return; }
    finishRef.current(r)
      .then((res) => { pendingRef.current = null; setSaved(res); })
      .catch(() => {
        pendingRef.current = r;
        setSaved({ points: 0, error: navigator.onLine === false ? "Sem rede: o combate fica gravado quando a ligação voltar." : "Não foi possível gravar o combate." });
      });
  };
  useEffect(() => {
    const retry = () => { if (pendingRef.current) { setSaved(null); sendResult(pendingRef.current); } };
    addEventListener("online", retry);
    return () => removeEventListener("online", retry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Fim do combate: mostra o resultado, grava-o e prepara o vídeo do KO. */
  const finishFight = (r: ArenaResult) => {
    setResult(r);
    setSaved(null);
    setScreen("end");
    sendResult(r);
    // Vitória por KO: prepara já o vídeo para o botão «Partilhar» ficar pronto a tocar.
    const rp = replayRef.current;
    if (r.won && rp.frozen) {
      setKoVideo("busy");
      buildKoVideo(rp, "KO!", `${fighter.name.toUpperCase()} vs ${opponent.name.toUpperCase()}`, pixel.style.fontFamily, vector).then(setKoVideo).catch(() => setKoVideo(null));
    } else setKoVideo(null);
  };

  // Controlos de toque: ecrãs tácteis (ou ao primeiro toque).
  useEffect(() => {
    const mq = matchMedia("(pointer:coarse)");
    if (mq.matches || navigator.maxTouchPoints > 0) setTouch(true);
    const on = () => setTouch(true);
    mq.addEventListener?.("change", (e) => { if (e.matches) on(); });
    addEventListener("touchstart", on, { once: true, passive: true });
    return () => removeEventListener("touchstart", on);
  }, []);

  // Ciclo do jogo (recomeça em cada «Revanche»).
  useEffect(() => {
    if (screen !== "play" || gesture) return;
    const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* opcional */ } };
    const engine = new ArenaEngine({ ...fighter, special }, opponent, {
      // No boneco HD o «KO!» é desenhado grande no ecrã (K.O. de arcada); aqui fica só a legenda.
      message: (t, sub) => { if (!msgRef.current) return; const title = newSprites && t === "KO!" ? "" : t; const html = t ? `${title}${sub ? `<small>${sub}</small>` : ""}` : "";
        msgRef.current.innerHTML = html;
        // Arcada: cada mensagem nova entra com um «salto» (reinicia a animação).
        if (newSprites && title) { const el = msgRef.current; el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; }
      },
      buzz,
      sfx: (n) => audioRef.current?.sfx(n),
      end: (r) => finishFight(r),
    }, { training, focus, rage, advanced: vector });
    engineRef.current = engine;
    audioRef.current?.startMusic();
    const onVisibility = () => {
      if (document.hidden) audioRef.current?.stopMusic();
      else if (engine.phase !== "victory" && engine.phase !== "end") audioRef.current?.startMusic();
    };
    document.addEventListener("visibilitychange", onVisibility);
    // O boneco em vetor desenha-se em cada quadro; os outros são imagens preparadas à partida.
    const poses = vector ? null : { p: poseCanvases(fighter.look, kind), c: poseCanvases(opponent.look, kind) };
    const vec = vector ? {
      p: { anim: new VectorAnimator("p"), look: vectorLook(fighter.look), flash: vectorLook(fighter.look, true) },
      c: { anim: new VectorAnimator("c"), look: vectorLook(opponent.look), flash: vectorLook(opponent.look, true) },
    } : null;
    const { PX, PW, PH, FOOT } = poseGeometry(kind);
    // Boneco HD: quadros intermédios nos golpes (meio caminho entre guarda, preparação e golpe), desenhados quando precisos.
    const looks = { p: { ...fighter.look, aura: null, limbs: [] }, c: { ...opponent.look, aura: null, limbs: [] } };
    const tweens = { p: new Map<string, HTMLCanvasElement>(), c: new Map<string, HTMLCanvasElement>() };
    const tween = (side: "p" | "c", a: PoseName, z: PoseName) => {
      const key = `${a}>${z}`;
      let img = tweens[side].get(key);
      if (!img) { img = gridCanvas(drawSkeletonFighter(looks[side], lerpJoints(HD_POSES[a], HD_POSES[z], 0.5), SK_HD_R, exprOf(z))); tweens[side].set(key, img); }
      return img;
    };
    // Guarda a respirar: guarda → meio → peito em cima → meio (ciclo de ~1,3 s, desencontrado entre os dois).
    const breath = (side: "p" | "c", k: 0.5 | 1) => {
      const key = `breath${k}`;
      let img = tweens[side].get(key);
      if (!img) { img = gridCanvas(drawSkeletonFighter(looks[side], lerpJoints(HD_POSES.idle, HD_IDLE_B, k), SK_HD_R)); tweens[side].set(key, img); }
      return img;
    };
    const hdFrame = (f: Fighter): HTMLCanvasElement | null => {
      if (kind === "hd" && f.state === "idle") {
        const ph = Math.floor((engine.t + (f.side === "c" ? 40 : 0)) / 20) % 4;
        return ph === 0 ? null : ph === 2 ? breath(f.side, 1) : breath(f.side, 0.5);
      }
      if (kind !== "hd" || f.state !== "attack" || !f.move) return null;
      const { s: st, a, r, wind, pose } = f.move, t = f.t;
      if (t <= st) return t < st * 0.35 ? tween(f.side, "idle", wind) : t > st * 0.7 ? tween(f.side, wind, pose) : null;
      if (t <= st + a + 3) return null;
      const rt = t - (st + a + 3), rr = Math.max(1, r - 3);
      return rt < rr * 0.35 ? tween(f.side, pose, wind) : rt > rr * 0.75 ? tween(f.side, wind, "idle") : null;
    };
    const stage = createStage(stageId, schoolName, getEmblem());
    // Boneco em vetor: o cenário desenha-se à parte, na resolução dele, e só depois se amplia (muito mais leve).
    const back = vector ? document.createElement("canvas") : null;
    if (back) { back.width = ARENA_W; back.height = 270; }
    const backCtx = back?.getContext("2d") ?? null;
    if (backCtx) backCtx.imageSmoothingEnabled = false;
    // Telemóvel lento: se os quadros não acompanham, o canvas passa para metade da resolução.
    let slow = 0, light = false;
    if (vector) { canvasRef.current!.width = ARENA_W * res; canvasRef.current!.height = 270 * res; }
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.setTransform(res, 0, 0, res, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pixelFamily = pixel.style.fontFamily;
    const hud = hudRef.current!;
    const q = <T extends Element>(sel: string) => hud.querySelector<T>(sel)!;
    const sideEls = (side: "p" | "c") => ({
      hp: q<HTMLElement>(`[data-hp="${side}"]`), lag: q<HTMLElement>(`[data-lag="${side}"]`), st: q<HTMLElement>(`[data-st="${side}"]`),
      stBox: q<HTMLElement>(`[data-stbox="${side}"]`), pips: Array.from(hud.querySelectorAll<HTMLElement>(`[data-sp="${side}"] span`)),
    });
    const els = { p: sideEls("p"), c: sideEls("c"), timer: q<HTMLElement>("[data-timer]"), rd: q<HTMLElement>("[data-rd]"), dots: Array.from(hud.querySelectorAll<HTMLElement>("[data-dots] span")) };
    const spBtn = wrapRef.current?.querySelector<HTMLElement>("[data-k='special']");

    /** Saco de boxe pendurado (modo treino): balança com os golpes. */
    const drawBag = (f: Fighter) => {
      const top = 40, len = 150, a = engine.bag.a;
      ctx.save();
      ctx.fillStyle = "#0006"; ctx.beginPath(); ctx.ellipse(f.x, ARENA_FLOOR + 2, 26, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.translate(f.x, top); ctx.rotate(a);
      ctx.fillStyle = "#9ca3af"; ctx.fillRect(-1, 0, 2, 34);
      ctx.fillStyle = "#6b7280"; ctx.fillRect(-14, 34, 28, 4);
      const y0 = 38;
      ctx.fillStyle = f.flash > 0 ? "#f87171" : "#b91c1c"; ctx.fillRect(-20, y0, 40, len);
      ctx.fillStyle = "#7f1d1d"; ctx.fillRect(10, y0, 10, len); ctx.fillRect(-20, y0 + len - 6, 40, 6);
      ctx.fillStyle = "#111827"; ctx.fillRect(-20, y0 + 22, 40, 8); ctx.fillRect(-20, y0 + len - 34, 40, 8);
      ctx.fillStyle = "#fde047"; ctx.fillRect(-8, y0 + 60, 16, 16);
      ctx.restore();
    };
    /** Boneco em vetor: avança a animação dos dois e desenha-os (quem ataca fica por cima). */
    const drawVectorFighters = (frames: number) => {
      if (!vec) return;
      const { p, c } = engine, taps = engine.clinch?.taps;
      if (training) {
        vec.p.anim.update(p, c, bagRig(c.x, c.face), frames);
        drawVectorBag(ctx, c.x, ARENA_FLOOR, Math.max(-0.42, Math.min(0.42, engine.bag.a)), c.flash > 0);
        ctx.save(); ctx.translate(0, ARENA_FLOOR);
        drawVectorShadow(ctx, vec.p.anim.rig, p.h); drawVectorTrail(ctx, vec.p.anim.trail);
        drawVectorFighter(ctx, vec.p.anim.rig, vec.p.look, p.x, "calm", engine.frame);
        ctx.restore();
        return;
      }
      vec.p.anim.update(p, c, vec.c.anim.rig, frames, !taps || taps.p >= taps.c);
      vec.c.anim.update(c, p, vec.p.anim.rig, frames, !taps || taps.c > taps.p);
      ctx.save(); ctx.translate(0, ARENA_FLOOR);
      for (const f of [p, c]) drawVectorShadow(ctx, vec[f.side].anim.rig, f.h);
      const onTop = (f: Fighter) => Number(f.state === "attack" || f.state === "catch" || vec[f.side].anim.holding);
      for (const f of [p, c].sort((a, b) => onTop(a) - onTop(b))) {
        const v = vec[f.side];
        drawVectorTrail(ctx, v.anim.trail);
        drawVectorFighter(ctx, v.anim.rig, f.flash > 0 ? v.flash : engine.raging && f === c && f.state !== "ko" ? { ...v.look, aura: "#ef4444" } : v.look, f.x, f.state === "ko" ? "ko" : f.state === "hit" || f.state === "down" ? "hurt" : "calm", engine.frame);
      }
      // Aviso do golpe a chegar: «!» amarelo; fica azul quando já dá para a defesa perfeita.
      const m = c.move, left = m ? m.s + 1 - c.t : 0;
      if (engine.advanced && engine.phase === "fight" && c.state === "attack" && m && !c.hitDone && left > 0 && Math.abs(c.x - p.x) <= m.reach + 12) {
        const h = vec.c.anim.rig.head;
        ctx.font = `16px ${pixel.style.fontFamily}`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = "#0b0808";
        ctx.fillStyle = left <= engine.perfectFrames(p) ? "#7dd3fc" : "#fde047";
        ctx.strokeText("!", h.x, h.y - 26); ctx.fillText("!", h.x, h.y - 26);
      }
      ctx.restore();
    };
    const drawFighter = (f: Fighter) => {
      if (!poses) return;
      if (training && f.side === "c") { drawBag(f); return; }
      const img = hdFrame(f) ?? poses[f.side][engine.poseOf(f)];
      const bob = kind === "hd" ? (f.state === "idle" ? -Math.round(Math.abs(Math.sin((engine.t + (f.side === "c" ? 40 : 0)) * 0.08)) * 2) : f.state === "win" ? -Math.round(Math.abs(Math.sin(engine.t * 0.12)) * 10) : 0)
        : f.state === "idle" ? Math.floor(engine.t / 20) % 2 : f.state === "win" ? -Math.round(Math.abs(Math.sin(engine.t * 0.12)) * 10) : 0;
      ctx.save();
      // Riscos de velocidade atrás de quem vai a voar
      if ((f.state === "down" || f.state === "ko") && f.h > 0 && Math.abs(f.vx) > 3) {
        const dir = Math.sign(f.vx);
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = `rgba(255,255,255,${0.55 - i * 0.09})`;
          ctx.fillRect(Math.round(f.x - dir * (34 + i * 10) - (dir > 0 ? 26 : 0)), Math.round(ARENA_FLOOR - 34 - f.h - i * 13), 26, 2);
        }
      }
      if (kind === "hd" && f.state !== "ko" && f.state !== "down") {
        // Sombra com a forma do boneco: a silhueta deitada no chão, inclinada para a direita (mais clara no ar).
        ctx.save(); ctx.globalAlpha = Math.max(0.12, 0.34 - f.h * 0.004);
        ctx.translate(f.x, ARENA_FLOOR + 1); ctx.transform(1, 0, -0.35, -0.16, 0, 0); ctx.scale(f.face, 1);
        ctx.drawImage(blackOf(img), PX, -FOOT, PW, PH); ctx.restore();
      } else { ctx.fillStyle = "#0006"; ctx.beginPath(); ctx.ellipse(f.x, ARENA_FLOOR + 2, Math.max(14, 30 - f.h * 0.35), 4, 0, 0, Math.PI * 2); ctx.fill(); }
      if (f.state === "ko" || f.state === "down") {
        // KO: cai e fica; queda: cai, fica no chão e levanta-se no fim.
        const lying = f.state === "ko" ? Math.min(1, f.t / 18) : f.t < 10 ? f.t / 10 : Math.max(0, Math.min(1, (f.stunFor - f.t) / 14));
        ctx.translate(f.x, ARENA_FLOOR - 6 - f.h); ctx.rotate(-f.face * lying * Math.PI / 2);
        ctx.scale(f.face, 1); ctx.drawImage(img, PX, -FOOT, PW, PH);
      } else {
        ctx.translate(f.x, ARENA_FLOOR + bob - Math.round(f.h)); ctx.scale(f.face, 1);
        if (kind === "hd" && f.flash > 0) ctx.drawImage(whiteOf(img), PX, -FOOT, PW, PH);
        else {
          ctx.drawImage(img, PX, -FOOT, PW, PH);
          if (f.flash > 0) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5; ctx.drawImage(img, PX, -FOOT, PW, PH); }
        }
      }
      ctx.restore();
    };
    const hudSide = (e: ReturnType<typeof sideEls>, f: Fighter) => {
      e.hp.style.width = `${f.hp}%`; e.lag.style.width = `${f.hpLag}%`; e.st.style.width = `${f.st}%`;
      e.stBox.classList.toggle(s.stLow, f.exhausted);
      e.pips.forEach((pip, i) => pip.classList.toggle(s.on, f.sp >= (i + 1) * 25));
    };

    let raf = 0, acc = 0, last = performance.now();
    const loop = (now: number) => {
      const gap = now - last;
      if (vector && !light && gap < 200) {
        slow = Math.max(0, slow + (gap > 24 ? 1 : -1));
        if (slow > 45) {
          light = true;
          canvasRef.current!.width = ARENA_W; canvasRef.current!.height = 270;
          ctx.imageSmoothingEnabled = false;
        }
      }
      acc += Math.min(100, now - last); last = now;
      // Quadros que o motor avançou mesmo (parado na pausa e no congelamento do impacto).
      let frames = 0;
      while (acc >= 1000 / 60) { if (!engine.paused && engine.hitStop <= 0) frames++; engine.step(); acc -= 1000 / 60; }
      ctx.save();
      if (engine.shake && !reduce) ctx.translate((Math.random() - 0.5) * engine.shake, (Math.random() - 0.5) * engine.shake * 0.6);
      if (back && backCtx) { stage.draw(backCtx, engine.frame); ctx.drawImage(back, 0, 0); } else stage.draw(ctx, engine.frame);
      [engine.p, engine.c].sort((a, b) => Number(a.state === "attack") - Number(b.state === "attack")).forEach(drawFighter);
      drawVectorFighters(frames);
      if (engine.flashT > 0) { ctx.fillStyle = `rgba(255,255,255,${engine.flashT / 11})`; ctx.fillRect(0, 0, ARENA_W, 270); }
      if (engine.phase === "victory") {
        if (engine.wins.p === 2) {
          const g = ctx.createRadialGradient(240, 60, 10, 240, 60, 300);
          g.addColorStop(0, `rgba(253,224,71,${0.25 + Math.sin(engine.t * 0.15) * 0.1})`); g.addColorStop(1, "rgba(253,224,71,0)");
          ctx.fillStyle = g; ctx.fillRect(0, 0, ARENA_W, 270);
        } else {
          ctx.fillStyle = `rgba(25,0,0,${Math.min(0.55, engine.t / 120)})`; ctx.fillRect(0, 0, ARENA_W, 270);
        }
      }
      for (const e of engine.fx) {
        if (e.kind === "spark") { ctx.fillStyle = e.color; ctx.globalAlpha = 1 - e.t / 26; ctx.fillRect(Math.round(e.x), Math.round(e.y), 3, 3); ctx.globalAlpha = 1; }
        else if (e.kind === "star") {
          // Faísca em estrela (estilo arcada): núcleo branco e raios amarelos; depois um anel que se abre.
          if (vector) { drawVectorStar(ctx, e.x, e.y, e.t / 12, e.big); continue; }
          if (kind !== "hd") continue;
          const x = Math.round(e.x), y = Math.round(e.y), k = e.t;
          if (k < 3) {
            ctx.fillStyle = "#ffffff"; ctx.fillRect(x - 6, y - 6, 12, 12); ctx.fillStyle = "#ffe14a";
            for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; for (let r = 9; r < (e.big ? 30 : 20); r += 4) ctx.fillRect(x + Math.round(Math.cos(a) * r) - 2, y + Math.round(Math.sin(a) * r) - 2, 4, 4); }
          } else {
            ctx.fillStyle = k < 7 ? "#ffb02e" : "#ff6a3d";
            for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + 0.3, r = 9 + k * (e.big ? 3.5 : 2.5); ctx.fillRect(x + Math.round(Math.cos(a) * r) - 2, y + Math.round(Math.sin(a) * r) - 2, 4, 4); }
          }
        }
        else if (e.kind === "confetti") { ctx.fillStyle = e.color; const flip = Math.floor((e.t + e.x) / 6) % 2; ctx.fillRect(Math.round(e.x), Math.round(e.y), flip ? 3 : 2, flip ? 2 : 3); }
        else {
          ctx.globalAlpha = 1 - Math.max(0, e.t - 30) / 20; ctx.font = `${e.size}px ${pixelFamily}`; ctx.textAlign = "center";
          ctx.fillStyle = "#000"; ctx.fillText(e.text, e.x + 1, e.y + 1); ctx.fillStyle = e.color; ctx.fillText(e.text, e.x, e.y); ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
      // K.O. de arcada (boneco HD): letras grandes a piscar entre vermelho e amarelo, com contorno grosso.
      if ((kind === "hd" || vector) && engine.phase === "ko" && engine.koType === "KO!" && engine.t < 110) {
        const a = Math.floor(engine.t / 6) % 2 === 0, size = engine.t < 4 ? 40 + (4 - engine.t) * 10 : 40;
        ctx.save(); ctx.font = `${size}px ${pixelFamily}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineJoin = "miter"; ctx.lineWidth = 10; ctx.strokeStyle = "#140c1c"; ctx.strokeText("K.O.", 240, 104);
        const g = ctx.createLinearGradient(0, 104 - size / 2, 0, 104 + size / 2);
        g.addColorStop(0, a ? "#ff3a3a" : "#ffe14a"); g.addColorStop(0.5, a ? "#ff3a3a" : "#ffe14a"); g.addColorStop(0.5, a ? "#b0101c" : "#ff8a2e"); g.addColorStop(1, a ? "#b0101c" : "#ff8a2e");
        ctx.fillStyle = g; ctx.fillText("K.O.", 240, 104); ctx.restore();
      }
      // Repetição: guarda uma imagem a cada ~66 ms; pára pouco depois do KO final ganho pelo jogador.
      const rp = replayRef.current;
      const k = vector ? REPLAY_VECTOR : 1;
      if (engine.phase !== "intro") recordFrame(rp, now, ARENA_W * k, 270 * k, (c) => c.drawImage(canvasRef.current!, 0, 0, ARENA_W * k, 270 * k));
      if (!rp.frozen && engine.phase === "ko" && engine.t >= 50 && engine.wins.p === 2 && engine.c.state === "ko") rp.frozen = true;
      if (engine.paused) { ctx.fillStyle = "#000a"; ctx.fillRect(0, 0, ARENA_W, 270); }
      hudSide(els.p, engine.p); hudSide(els.c, engine.c);
      els.timer.textContent = training ? "∞" : String(Math.max(0, Math.ceil(engine.timer / 60)));
      if (training && engine.phase === "fight") {
        ctx.font = `8px ${pixelFamily}`; ctx.textAlign = "center"; ctx.fillStyle = "#000"; ctx.fillText(`GOLPES ${engine.bag.hits} · MAIOR ${engine.bag.best}`, 241, 81); ctx.fillStyle = "#fde047"; ctx.fillText(`GOLPES ${engine.bag.hits} · MAIOR ${engine.bag.best}`, 240, 80);
      }
      els.rd.textContent = `ROUND ${engine.round}`;
      const res = [...Array(engine.wins.p).fill(s.w), ...Array(engine.wins.c).fill(s.l)];
      els.dots.forEach((d, i) => { d.className = res[i] ?? ""; });
      spBtn?.classList.toggle(s.off, engine.p.sp < 50);
      const combo = engine.p.combo >= 2 && engine.p.comboT > 0 ? `${engine.p.combo} HITS!` : "";
      if (comboRef.current && comboRef.current.textContent !== combo) comboRef.current.textContent = combo;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "p" || e.key === "P") { engine.togglePause(); setPaused(engine.paused); return; }
      if (e.key === "f" || e.key === "F") { toggleFsRef.current(); return; }
      const k = KEYMAP[e.key];
      if (!k) return;
      e.preventDefault();
      if (!e.repeat) engine.press(k);
    };
    const onUp = (e: KeyboardEvent) => { const k = KEYMAP[e.key]; if (k) engine.release(k); };
    const onBlur = () => engine.clearKeys();
    addEventListener("keydown", onKey); addEventListener("keyup", onUp); addEventListener("blur", onBlur);
    return () => {
      cancelAnimationFrame(raf);
      audioRef.current?.stopMusic();
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("keydown", onKey); removeEventListener("keyup", onUp); removeEventListener("blur", onBlur);
      engineRef.current = null;
    };
    // `runId` recomeça o combate; os setups chegam do servidor e não mudam durante a página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, runId]);

  // ---------- ecrã inteiro (real quando o browser deixa; senão ocupa a janela)
  const fsEl = () => document.fullscreenElement ?? (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement;
  async function enterFs() {
    const el = wrapRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> }) | null;
    try {
      if (el?.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
      else if (el?.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      if (gesture) { setFs(true); return; } // com gestos, a orientação é a do telemóvel
      // Desliga já a rotação do jogo (evita rodar duas vezes); se o sistema recusar, volta a ligá-la.
      const canLock = typeof (window.screen as unknown as { orientation?: { lock?: unknown } }).orientation?.lock === "function";
      if (canLock) setSysLandscape(true); // evita rodar duas vezes enquanto o sistema roda
      setSysLandscape(await lockLandscape());
    } catch { /* sem ecrã inteiro (ex. iPhone): o modo simulado chega */ }
    setFs(true);
  }
  async function exitFs() {
    if (fsEl()) { try { await document.exitFullscreen(); } catch { /* já saiu */ } }
    try { (window.screen as unknown as { orientation?: { unlock?: () => void } }).orientation?.unlock?.(); } catch { /* opcional */ }
    setSysLandscape(false);
    setFs(false);
  }
  const toggleFsRef = useRef<() => void>(() => {});
  toggleFsRef.current = () => { if (fs) void exitFs(); else void enterFs(); };
  useEffect(() => {
    const onChange = () => { if (!fsEl()) { setFs(false); setSysLandscape(false); } };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  useEffect(() => {
    const lock = fs || touch;
    document.body.style.overflow = lock ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [fs, touch]);

  // ---------- botões de toque
  const btn = (k: ArenaMoveName | "block" | "jump") => ({
    "data-k": k,
    onPointerDown: (e: RPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* opcional */ }
      engineRef.current?.press(k); e.currentTarget.classList.add(s.down);
      try { navigator.vibrate?.(8); } catch { /* opcional */ }
    },
    onPointerUp: (e: RPointerEvent<HTMLDivElement>) => { e.preventDefault(); engineRef.current?.release(k); e.currentTarget.classList.remove(s.down); },
    onPointerCancel: (e: RPointerEvent<HTMLDivElement>) => { engineRef.current?.release(k); e.currentTarget.classList.remove(s.down); },
    onContextMenu: (e: RMouseEvent) => e.preventDefault(),
  });
  const padRef = useRef<HTMLDivElement>(null);
  const padId = useRef<number | null>(null);
  const setDir = (dir: "left" | "right" | null) => {
    const eng = engineRef.current;
    if (!eng) return;
    if (dir === "left") { eng.press("left"); eng.release("right"); } else if (dir === "right") { eng.press("right"); eng.release("left"); } else { eng.release("left"); eng.release("right"); }
    const spans = padRef.current?.querySelectorAll("span");
    spans?.[0]?.classList.toggle(s.on, dir === "left"); spans?.[1]?.classList.toggle(s.on, dir === "right");
  };
  const padAt = (e: RPointerEvent) => {
    const b = padRef.current!.getBoundingClientRect();
    // Com o jogo rodado 90°, o eixo horizontal do pad corre de cima para baixo no ecrã.
    const x = rotated ? (e.clientY - b.top) / b.height : (e.clientX - b.left) / b.width;
    setDir(x < 0.42 ? "left" : x > 0.58 ? "right" : null);
  };

  // Lições dos gestos: `learnt` = as que já fez neste dispositivo.
  const [lesson, setLesson] = useState<LessonId | null>(null);
  const [learnt, setLearnt] = useState<LessonId[]>([]);
  useEffect(() => { try { setLearnt((localStorage.getItem("arena-licoes") ?? "").split(",").filter((x): x is LessonId => x === "atq" || x === "def")); } catch { /* sem armazenamento */ } }, []);
  const lessonDone = (next: LessonId | null) => {
    const all = lesson && !learnt.includes(lesson) ? [...learnt, lesson] : learnt;
    setLearnt(all);
    try { localStorage.setItem("arena-licoes", all.join(",")); } catch { /* sem armazenamento */ }
    void begin(false, next);
  };
  const firstLesson: LessonId = learnt.includes("atq") && !learnt.includes("def") ? "def" : "atq";
  const nextLesson: LessonId | null = lesson === "atq" && !learnt.includes("def") ? "def" : lesson === "def" && !learnt.includes("atq") ? "atq" : null;
  // Altura e peso em falta: pede-se antes de lutar; quem salta só volta a ver a pergunta uma semana depois.
  const [asking, setAsking] = useState<{ full: boolean; lesson: LessonId | null } | null>(null);
  const askSize = () => {
    if (!gesture || !onSaveSize || body) return false;
    try { return Date.now() - Number(localStorage.getItem("arena-medidas") ?? 0) > 7 * 86_400_000; } catch { return true; }
  };
  const sizeDone = (b: BodyShape | null) => {
    if (b) setBody(b);
    try { localStorage.setItem("arena-medidas", String(Date.now())); } catch { /* sem armazenamento */ }
    const go = asking;
    setAsking(null);
    if (go) void begin(go.full, go.lesson, true);
  };

  const begin = async (full: boolean, practice: LessonId | null = null, asked = false) => {
    if (!asked && askSize()) { setAsking({ full, lesson: practice }); return; }
    setLesson(practice);
    // O áudio tem de nascer dentro do clique/toque (regra dos browsers).
    if (!audioRef.current) audioRef.current = new ArenaAudio();
    audioRef.current.muted = muted;
    audioRef.current.start();
    if (full) await enterFs();
    // Android (app instalada ou ecrã inteiro): pede a horizontal ao sistema; se não der, o jogo roda sozinho.
    if (!gesture && !sysLandscape && (await lockLandscape())) setSysLandscape(true);
    setPaused(false); setResult(null); setSaved(null); setKoVideo(null);
    replayRef.current = newReplay();
    if (specialChoices && specialChoices.length > 0) {
      setSpecial(specialPick === "random" ? specialChoices[Math.floor(Math.random() * specialChoices.length)] : specialChoices.find((x) => x.label === specialPick) ?? fighter.special);
    } else setSpecial(fighter.special);
    setScreen("play"); setRunId((n) => n + 1);
  };

  const shareKo = async (file: File) => {
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    try {
      if (nav.canShare?.({ files: [file] })) { await nav.share({ files: [file], title: "KO na Arena", text: "KO na Arena da Kingdom Fight School 🥊" }); return; }
    } catch (e) { if ((e as Error)?.name === "AbortError") return; }
    // Sem partilha nativa (computador): descarrega o vídeo.
    const url = URL.createObjectURL(file);
    const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const wrapCls = [s.wrap, pixel.variable, fs ? s.fs : "", touch ? s.touchMode : "", rotated ? s.rotated : upright ? s.upright : "", fs || touch ? g.cover : "", rotated ? g.turned : "", training ? s.training : "", newSprites ? s.arcade : ""].join(" ");
  const st = result?.stats;
  const acc = st && st.thrown ? Math.round((st.landed / st.thrown) * 100) : 0;

  const content = (
    <div ref={wrapRef} className={wrapCls} onPointerDown={() => audioRef.current?.start()}>
      {gesture && screen === "play" ? <>
        <GesturePlay
          key={runId} player={{ ...fighter, special }} opponent={lesson && training ? { ...opponent, name: "Parceiro" } : opponent}
          createStage={() => createStage(stageId, schoolName, getEmblem())} lesson={lesson} training={training} focus={focus} rage={rage}
          touch={touch} rotated={rotated} onTurn={upright ? () => setSideways((v) => !v) : null} paused={paused} onPause={resume} onFullscreen={() => toggleFsRef.current()}
          onEnd={finishFight} onLesson={lessonDone} nextLesson={nextLesson} engineRef={engineRef} audioRef={audioRef} replay={replayRef.current}
        />
        {paused && (
          <div className={s.screen} style={{ zIndex: 10 }}>
            <div className={`${s.panel} ${s.prefight}`}>
              <h2 className={s.pix}>PAUSA</h2>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.pri} ${s.big}`} onClick={resume}>▶ Continuar</button>
                <button type="button" className={s.btn} aria-pressed={!muted} onClick={toggleMute}>{muted ? "Ligar o som" : "Desligar o som"}</button>
                <button type="button" className={s.btn} onClick={() => toggleFsRef.current()}>{fs ? "Sair do ecrã inteiro" : "Ecrã inteiro"}</button>
                <button type="button" className={s.btn} onClick={goBack}>Voltar à Arena</button>
              </div>
              <GestureHelp touch={touch} />
            </div>
          </div>
        )}
      </> : <div className={s.stage}>
        <canvas ref={canvasRef} className={`${s.canvas} ${vector ? s.smooth : ""}`} width={ARENA_W * res} height={270 * res} />
        <div ref={hudRef} className={s.hud}>
          {(["p", "c"] as const).map((side) => {
            const f = side === "p" ? player : opponent;
            return (
              <div key={side} className={side === "c" ? s.right : undefined} style={side === "c" ? { gridColumn: 3 } : undefined}>
                <div className={`${s.nm} ${s.pix}`}><span>{f.name.toUpperCase()}</span><small>{side === "c" && training ? "TREINO" : side === "c" && !f.level ? "CPU" : `NV ${f.level ?? 1}`}</small></div>
                <div className={s.hp}><b data-lag={side} /><i data-hp={side} /></div>
                <div className={s.st} data-stbox={side}><i data-st={side} /></div>
                <div className={`${s.sp} ${s.pix}`} data-sp={side}>
                  {side === "p" && <>⚡ {special.label}</>}
                  <span /><span /><span /><span />
                  {side === "c" && <>{f.special.label}</>}
                </div>
              </div>
            );
          })}
          <div className={s.mid} style={{ gridColumn: 2, gridRow: 1 }}>
            <div className={`${s.timer} ${s.pix}`} data-timer>45</div>
            <div className={`${s.rd} ${s.pix}`} data-rd>ROUND 1</div>
            <div className={s.dots} data-dots><span /><span /><span /></div>
          </div>
        </div>
        <div ref={comboRef} className={`${s.combo} ${s.pix}`} />
        <div ref={msgRef} className={`${s.msg} ${s.pix}`} />
        {paused && screen === "play" && (
          <div className={s.screen}>
            <div className={`${s.panel} ${s.pausePanel}`}>
              <h2 className={s.pix}>PAUSA</h2>
              {vector && <AdvancedHelp moveset={moveset} touch={touch} />}
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.pri} ${s.big}`} onClick={resume}>▶ Continuar</button>
                <button type="button" className={s.btn} onClick={goBack}>← Voltar à Arena</button>
              </div>
            </div>
          </div>
        )}
        {screen === "play" && (
          <div className={s.sys}>
            <button type="button" aria-label={paused ? "Continuar" : "Pausa"} onClick={() => { engineRef.current?.togglePause(); setPaused(!!engineRef.current?.paused); }}>{paused ? "▶" : "II"}</button>
            <button type="button" aria-label="Voltar à Arena" title="Voltar à Arena" onClick={goBack}>⌂</button>
            <button type="button" aria-label={muted ? "Ligar o som" : "Desligar o som"} aria-pressed={!muted} onClick={toggleMute}>{muted ? "×♪" : "♪"}</button>
            <button type="button" aria-label={fs ? "Sair do ecrã inteiro" : "Ecrã inteiro"} onClick={() => toggleFsRef.current()}>{fs ? "><" : "[ ]"}</button>
          </div>
        )}

        {screen === "start" && (
          <div className={s.screen}>
            <div className={`${s.panel} ${s.prefight}`}>
              {training ? (
                <div className={s.vs}>
                  <div className={s.vsSide}>
                    <PixelFighter look={fighter.look} scale={4} title={player.name} />
                    <b className={s.pix}>{player.name.toUpperCase()}</b>
                  </div>
                  <div className={`${s.vsMid} ${s.pix}`}>TREINO</div>
                  <div className={s.vsSide}>
                    <span style={{ fontSize: 56, lineHeight: 1 }} aria-hidden="true">🥊</span>
                    <b className={s.pix}>SACO</b>
                    <span>Sem tempo e sem pontos · experimenta os golpes e vê o dano de cada um</span>
                  </div>
                </div>
              ) : <>
              <div className={s.vs}>
                <div className={s.vsSide}>
                  <PixelFighter look={fighter.look} scale={4} title={player.name} />
                  <b className={s.pix}>{player.name.toUpperCase()}</b>
                  <span>NV {player.level ?? 1} · ⚡ {specialChoices ? (specialPick === "random" ? "🎲" : specialPick) : fighter.special.label}</span>
                </div>
                <div className={`${s.vsMid} ${s.pix}`}>VS</div>
                <div className={s.vsSide}>
                  <span className={s.mirror}><PixelFighter look={opponent.look} scale={4} title={opponent.name} /></span>
                  <b className={s.pix}>{opponent.legend ? "⭐ " : ""}{opponent.name.toUpperCase()}</b>
                  <span>{opponent.level ? `NV ${opponent.level}` : "CPU"} · ⚡ {opponent.special.label}</span>
                </div>
              </div>

              <div className={s.compare} aria-label="Atributos comparados">
                {([["tecnico", "Técnico"], ["tatico", "Tático"], ["fisico", "Físico"], ["mental", "Mental"], ["teorico", "Teórico"]] as const).map(([k, label]) => {
                  const a = player.legend ? 10 : player.attrs[k];
                  const o = opponent.legend ? 10 : opponent.attrs[k];
                  return (
                    <div key={k} className={s.cmpRow}>
                      <span className={s.cmpVal}>{player.legend ? "MAX" : a.toFixed(0)}</span>
                      <span className={s.cmpBarL}><i style={{ width: `${a * 10}%` }} /></span>
                      <span className={s.cmpLabel}>{label}</span>
                      <span className={s.cmpBarR}><i style={{ width: `${o * 10}%` }} /></span>
                      <span className={s.cmpVal}>{opponent.legend ? "MAX" : o.toFixed(0)}</span>
                    </div>
                  );
                })}
              </div>

              </>}

              {!focus && !story && <div className={s.stages} role="radiogroup" aria-label="A tua modalidade">
                {ARENA_MODALITIES.map((m) => (
                  <button key={m.id} type="button" role="radio" aria-checked={playerMod === m.id} title={m.desc}
                    className={`${s.stageBtn} ${playerMod === m.id ? s.stageOn : ""}`} onClick={() => { setPlayerMod(m.id); setSpecialPick("random"); }}>
                    {m.id === "bjj" ? "🥋" : "🥊"} {m.name}
                  </button>
                ))}
              </div>}
              {specialChoices && specialChoices.length > 0 && (
                <div className={s.stages} role="radiogroup" aria-label="Golpe especial">
                  {[{ label: "random", name: "🎲 Aleatório" }, ...specialChoices.map((x) => ({ label: x.label, name: `⚡ ${x.label.charAt(0)}${x.label.slice(1).toLowerCase()}` }))].map((o) => (
                    <button key={o.label} type="button" role="radio" aria-checked={specialPick === o.label}
                      className={`${s.stageBtn} ${specialPick === o.label ? s.stageOn : ""}`} onClick={() => setSpecialPick(o.label)}>
                      {o.name}
                    </button>
                  ))}
                </div>
              )}

              <div className={s.thumbs} role="radiogroup" aria-label="Lugar do combate">
                {(story ? [...STAGES, ...STORY_STAGES].filter((x) => x.id === defaultStage) : [...STAGES, ...STORY_STAGES.filter((x) => extraStages.includes(x.id))]).map((st) => (
                  <StageThumb key={st.id} id={st.id} name={st.name} schoolName={schoolName} selected={stageId === st.id} onSelect={() => setStageId(st.id)} />
                ))}
              </div>

              {showHelp && gesture && <GestureHelp touch={touch} />}
              {showHelp && vector && !gesture && <AdvancedHelp moveset={moveset} touch={touch} />}
              {showHelp && !vector && (
                <div className={s.keys}>
                  <span><kbd>←</kbd><kbd>→</kbd>mover</span>{ui.jump && <span><kbd>↑</kbd>saltar</span>}<span><kbd>U</kbd>{ui.jab.toLowerCase()}</span><span><kbd>I</kbd>{ui.cross.toLowerCase()}</span>
                  <span><kbd>J</kbd>{ui.kickF.toLowerCase()}</span><span><kbd>K</kbd>{ui.kickR.toLowerCase()}</span><span><kbd>L</kbd>especial ⚡</span><span><kbd>S</kbd>defender</span>{ui.sweep && <span><kbd>O</kbd>{ui.sweep.toLowerCase()} (de perto{moveset === "muaythai" ? ": clinch ou queda, ao acaso" : ""})</span>}
                  {moveset === "muaythai" && <span>No ar: soco = cotovelada, chute de frente = joelhada, chute de trás = chute voador. No clinch, toca depressa nos golpes: quem der mais joelhadas atira o outro ao chão.</span>}
                  {moveset === "bjj" && <span>Derruba com a queda ou a raspagem e finaliza no chão (⚡ cheio). A pegada enche o ⚡ depressa.</span>}
                </div>
              )}

              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.pri} ${s.big} ${s.pix}`} onClick={() => void begin(false)}>{training ? "TREINAR" : "LUTAR"}</button>
                {gesture && <button type="button" className={`${s.btn} ${learnt.length < 2 ? s.hot : ""}`} onClick={() => void begin(false, firstLesson)}>{learnt.length < 2 ? "Aprender os comandos" : "Rever os golpes"}</button>}
                {gesture && learnt.length >= 2 && <button type="button" className={s.btn} onClick={() => void begin(false, "def")}>Rever as defesas</button>}
                <button type="button" className={s.btn} onClick={() => void begin(true)} aria-label="Lutar em ecrã inteiro" title="Lutar em ecrã inteiro">⛶</button>
                <button type="button" className={s.btn} onClick={() => setShowHelp((v) => !v)} aria-expanded={showHelp} aria-label="Lista de golpes e defesas" title="Lista de golpes e defesas">?</button>
                <button type="button" className={s.btn} onClick={goBack}>Voltar</button>
              </div>
              <p className={s.note}>{opponentNote}</p>
            </div>
          </div>
        )}

        {screen === "end" && result && st && (
          <div className={s.screen}>
            <div className={s.panel}>
              <h2 className={s.pix} style={{ color: result.won ? "#fde047" : "#f87171" }}>{result.won ? "VITÓRIA!" : "DERROTA"}</h2>
              <p>{result.roundsWon}–{result.roundsLost} contra {opponent.name}</p>
              {vector && !result.won && opponent.fight && <p className={s.tip}><b>Pista:</b> {opponent.fight.weak?.tip ?? NO_WEAKNESS_TIP}</p>}
              <div className={s.reward}>
                {saved == null ? "A gravar…" : saved.error ? saved.error : `+${saved.points} PONTOS DE ARENA`}
              </div>
              {saved?.note && <p>{saved.note}</p>}
              {koVideo && (
                <div className={s.row} style={{ marginBottom: "1.2cqw" }}>
                  <button type="button" className={`${s.btn} ${s.pri}`} disabled={koVideo === "busy"} onClick={() => { if (koVideo !== "busy") void shareKo(koVideo); }}>
                    {koVideo === "busy" ? "🎬 A preparar o vídeo do KO…" : "🎬 Partilhar o KO"}
                  </button>
                </div>
              )}
              <div className={s.stats}>
                {[[`${acc}%`, "golpes certeiros"], [st.bestCombo, "maior combo"], [st.blocked, "golpes defendidos"], [Math.round(st.dmg), "dano causado"]].map(([b, label]) => (
                  <div key={String(label)} className={s.stat}><b>{b}</b><span>{label}</span></div>
                ))}
              </div>
              <div className={s.tip} dangerouslySetInnerHTML={{ __html: `<b>Dica do coach:</b> ${coachTip(st)}` }} />
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.pri}`} onClick={() => void begin(false)}>Revanche</button>
                {result.won && nextHref && saved?.nextOpen && <Link href={nextHref} className={s.btn}>{nextLabel ?? "Seguinte"}</Link>}
                <button type="button" className={s.btn} onClick={goBack}>Voltar à Arena</button>
              </div>
            </div>
          </div>
        )}
      </div>}
      {asking && onSaveSize && <SizeDialog look={fighter.look} onSave={onSaveSize} onDone={sizeDone} />}

      {touch && !gesture && screen === "play" && (
        <div className={s.touch} aria-hidden="true">
          <div
            ref={padRef}
            className={s.pad}
            onPointerDown={(e) => { e.preventDefault(); padId.current = e.pointerId; try { padRef.current?.setPointerCapture(e.pointerId); } catch { /* opcional */ } padAt(e); }}
            onPointerMove={(e) => { if (e.pointerId === padId.current) padAt(e); }}
            onPointerUp={(e) => { if (e.pointerId === padId.current) { padId.current = null; setDir(null); } }}
            onPointerCancel={() => { padId.current = null; setDir(null); }}
          >
            <span>◀</span><span>▶</span>
          </div>
          <div className={`${s.tb} ${s.def}`} {...btn("block")}><i>🛡</i>DEF</div>
          {ui.jump && <div className={`${s.tb} ${s.jumpBtn}`} {...btn("jump")}><i>▲</i>SALTO</div>}
          {ui.sweep && <div className={`${s.tb} ${s.sweepBtn} ${lockedKey("sweep") ? s.off : ""}`} {...btn("sweep")}><i>{lockedKey("sweep") ? "🔒" : "🤼"}</i>{ui.sweep}</div>}
          <div className={`${s.tb} ${s.punch} ${s.tJab}`} {...btn("jab")}><i>{moveset === "bjj" ? "✋" : "👊"}</i>{ui.jab}</div>
          <div className={`${s.tb} ${s.punch} ${s.tCross}`} {...btn("cross")}><i>{moveset === "bjj" ? "✋" : "👊"}</i>{ui.cross}</div>
          <div className={`${s.tb} ${s.kick} ${s.tKF}`} {...btn("kickF")}><i>{moveset === "muaythai" ? "🦵" : moveset === "boxe" ? "👊" : "🤼"}</i>{ui.kickF}</div>
          <div className={`${s.tb} ${s.kick} ${s.tKR} ${lockedKey("kickR") ? s.off : ""}`} {...btn("kickR")}><i>{lockedKey("kickR") ? "🔒" : moveset === "muaythai" ? "🦵" : moveset === "boxe" ? "👊" : "🤼"}</i>{ui.kickR}</div>
          <div className={`${s.tb} ${s.tSp}`} {...btn("special")}><i>⚡</i>{special.label.slice(0, 8)}</div>
        </div>
      )}
      {leaving && (
        <div className={s.leaving} role="status" aria-live="polite">
          <div className={`${s.leavingBox} ${s.pix}`}><span className={s.spinner} aria-hidden="true" />A VOLTAR À ARENA…</div>
        </div>
      )}
    </div>
  );
  // Em ecrãs de toque o jogo cobre o ecrã inteiro: no Safari, dentro da página, o menu da app ficava por cima.
  return touch && portalReady ? createPortal(content, document.body) : content;
}
