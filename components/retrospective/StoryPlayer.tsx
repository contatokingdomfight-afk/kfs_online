"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { RetroBeat } from "./beat";
import { anton } from "./font";
import { shareRetroImage, type ShareImage } from "./share-image";
import s from "./Retro.module.css";

export type Locale = "pt" | "en";
export type StoryCard = { id: string; body: ReactNode };

/** Premir mais do que isto é «segurar para parar», não avançar. */
const HOLD_MS = 260;
/** Quem ligou o som uma vez volta a tê-lo da próxima. */
const SOUND_KEY = "kfs-retro-som";
const SPARKS = [6, 14, 21, 29, 38, 46, 53, 61, 68, 77, 85, 93];

/** 1048 → «1 048», também nos números de quatro algarismos. */
export const grouped = (v: number) => String(v).replace(/\B(?=(\d{3})+$)/g, "\u00a0");

export const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");
export const vars = (d: number, extra?: CSSProperties) => ({ "--d": d, ...extra }) as CSSProperties;
export const Steel = ({ size, center, plain, count, children }: { size: number; center?: boolean; plain?: boolean; count?: number; children: ReactNode }) => (
  <p className={cx(s.steel, center && s.center, plain ? s.plain : s.slam)} data-fit={size} style={{ fontSize: `${size}cqw` }}>
    {count != null ? <span data-count={count}>{grouped(count)}</span> : children}
  </p>
);
export const Rows = ({ rows }: { rows: ([string, string] | null | false)[] }) => (
  <dl className={cx(s.rows, s.a, s.a3)}>
    {rows.filter((r): r is [string, string] => !!r).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
  </dl>
);
export const Logo = ({ width, top }: { width: number; top: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/retrospetiva/logo.webp" alt="Kingdom Fight School" className={cx(s.logo, s.obj)} style={{ width: `${width}cqw`, left: `${(100 - width) / 2}cqw`, top: `${top}cqw` }} />
);

export function fmt(ymd: string, o: Intl.DateTimeFormatOptions, locale: Locale): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString(locale === "pt" ? "pt-PT" : "en-GB", { ...o, timeZone: "UTC" });
}

/** Cria a imagem do cartão final e abre a partilha do telemóvel. */
export function ShareButton({ image, locale }: { image: ShareImage; locale: Locale }) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const pt = locale === "pt";
  async function share(e: MouseEvent<HTMLButtonElement>) {
    const display = getComputedStyle(e.currentTarget).getPropertyValue("--font-retro").trim() || "Impact";
    setState("busy");
    try {
      await shareRetroImage(image, display);
      setState("idle");
    } catch (err) {
      console.error("[retrospetiva] partilhar:", err);
      setState("failed");
    }
  }
  return (
    <button type="button" className={cx(s.btn, s.a, s.a3)} onClick={share} disabled={state === "busy"}>
      {state === "failed" ? (pt ? "Não deu. Tentar de novo" : "Failed. Try again") : state === "busy" ? (pt ? "A preparar…" : "Preparing…") : pt ? "Partilhar imagem" : "Share image"}
    </button>
  );
}

/** Leitor de cartões, como as histórias: avança sozinho, toca-se para passar e segura-se para parar. */
export function StoryPlayer({ cards, locale, label, onClose }: { cards: StoryCard[]; locale: Locale; label: string; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [mounted, setMounted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [sound, setSound] = useState(false);
  const beat = useRef<RetroBeat | null>(null);
  const shown = useRef(0);
  const pressedAt = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const pt = locale === "pt", last = cards.length - 1;

  const go = useCallback((d: number) => { setDir(d); setIndex((i) => Math.max(0, Math.min(last, i + d))); }, [last]);
  const tap = (d: number) => { if (performance.now() - pressedAt.current < HOLD_MS || pressedAt.current === 0) go(d); pressedAt.current = 0; };

  useEffect(() => {
    setMounted(true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "Escape") onClose(); };
    const release = () => setHeld(false);
    window.addEventListener("keydown", key);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointerup", release); window.removeEventListener("pointercancel", release); };
  }, [go, onClose]);

  useEffect(() => {
    try { setSound(localStorage.getItem(SOUND_KEY) === "1"); } catch { /* sem armazenamento */ }
  }, []);
  function toggleSound() {
    const on = !sound;
    setSound(on);
    try { localStorage.setItem(SOUND_KEY, on ? "1" : "0"); } catch { /* sem armazenamento */ }
  }

  useEffect(() => {
    if (!sound) return;
    let b: RetroBeat;
    try { b = new RetroBeat(); } catch { return; }
    beat.current = b;
    b.play(true);
    b.card(shown.current, last, false);
    return () => { beat.current = null; b.close(); };
  }, [sound, last]);

  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    beat.current?.card(index, last, true);
  }, [index, last]);

  // A batida para com a pausa, ao segurar (não num simples toque) e quando se sai da página.
  useEffect(() => {
    if (!sound) return;
    const sync = () => beat.current?.play(!paused && !held && !document.hidden);
    const timer = setTimeout(sync, held ? HOLD_MS : 0);
    document.addEventListener("visibilitychange", sync);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", sync); };
  }, [sound, paused, held]);

  // Os títulos encolhem até caber (nomes compridos, graus com várias cores).
  useLayoutEffect(() => {
    if (!mounted) return;
    const fit = () => root.current?.querySelectorAll<HTMLElement>("[data-fit]").forEach((e) => {
      let size = Number(e.dataset.fit);
      e.style.fontSize = `${size}cqw`;
      for (let n = 0; n < 4 && e.scrollWidth > e.clientWidth + 1; n++) { size *= (e.clientWidth / e.scrollWidth) * 0.985; e.style.fontSize = `${size}cqw`; }
    });
    fit();
    let alive = true;
    document.fonts?.ready.then(() => { if (alive) fit(); });
    window.addEventListener("resize", fit);
    return () => { alive = false; window.removeEventListener("resize", fit); };
  }, [index, mounted]);

  // Os números grandes contam até ao valor.
  useEffect(() => {
    if (!mounted || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = [...(root.current?.querySelectorAll<HTMLElement>("[data-main] [data-count]") ?? [])];
    if (els.length === 0) return;
    const t0 = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const k = Math.max(0, Math.min(1, (now - t0) / 1100));
      els.forEach((e) => { e.textContent = grouped(Math.round(Number(e.dataset.count) * (1 - (1 - k) ** 3))); });
      if (k < 1) raf = requestAnimationFrame(tick);
    });
    return () => { cancelAnimationFrame(raf); els.forEach((e) => { e.textContent = grouped(Number(e.dataset.count)); }); };
  }, [index, mounted]);

  if (!mounted) return null;
  const side = (i: number) => <div className={cx(s.box, s.side, !cards[i] && s.hide)} aria-hidden ref={(el) => { el?.setAttribute("inert", ""); }}>{cards[i] && <div key={cards[i].id} className={s.card}>{cards[i].body}</div>}</div>;
  const stopped = paused || held;
  return createPortal(
    <div ref={root} className={cx(s.stage, anton.variable)} role="dialog" aria-modal="true" aria-label={label}>
      {side(index - 1)}
      <div className={cx(s.box, s.play, stopped && s.stopped)} data-main onPointerDown={() => { pressedAt.current = performance.now(); setHeld(true); }} onClickCapture={() => { if (!paused) beat.current?.play(true); }} onContextMenu={(e) => e.preventDefault()}>
        {/* A barra a encher é o relógio: quando acaba, passa ao cartão seguinte. */}
        {cards.length > 1 && <div className={s.prog} aria-hidden>{cards.map((c, i) => <span key={c.id}>{i < index ? <i /> : i === index ? <i key={index} className={s.now} onAnimationEnd={() => { if (index < last) go(1); }} /> : null}</span>)}</div>}
        {index > 0 && <button type="button" className={cx(s.tap, s.tapL)} onClick={() => tap(-1)} aria-label={pt ? "Cartão anterior" : "Previous card"} />}
        {index < last && <button type="button" className={cx(s.tap, s.tapR)} onClick={() => tap(1)} aria-label={pt ? "Cartão seguinte" : "Next card"} />}
        <div key={cards[index].id} className={s.card} style={{ "--dir": dir } as CSSProperties} aria-live="polite">{cards[index].body}</div>
        <div className={s.sparks} aria-hidden>{SPARKS.map((x, i) => <i key={x} style={{ left: `${x}%`, animationDelay: `${-((i * 1.7) % 6)}s`, animationDuration: `${4.5 + (i % 4)}s` }} />)}</div>
        {index === 0 && !sound
          ? <button type="button" className={s.soundOn} onClick={toggleSound}><Volume2 size={20} aria-hidden />{pt ? "Ligar som" : "Sound on"}</button>
          : <button type="button" className={cx(s.close, cards.length > 1 ? s.sound : s.pause)} onClick={toggleSound} aria-pressed={sound} aria-label={pt ? "Som" : "Sound"}>{sound ? <Volume2 size={23} aria-hidden /> : <VolumeX size={23} aria-hidden />}</button>}
        {cards.length > 1 && <button type="button" className={cx(s.close, s.pause)} onClick={() => setPaused((p) => !p)} aria-label={paused ? (pt ? "Continuar" : "Play") : pt ? "Parar" : "Pause"}>{paused ? <Play size={22} aria-hidden /> : <Pause size={22} aria-hidden />}</button>}
        <button type="button" className={s.close} onClick={onClose} aria-label={pt ? "Fechar" : "Close"}><X size={26} aria-hidden /></button>
      </div>
      {side(index + 1)}
      {index > 0 && <button type="button" className={cx(s.nav, s.navL)} onClick={() => go(-1)} aria-label={pt ? "Cartão anterior" : "Previous card"}><ChevronLeft size={24} aria-hidden /></button>}
      {index < last && <button type="button" className={cx(s.nav, s.navR)} onClick={() => go(1)} aria-label={pt ? "Cartão seguinte" : "Next card"}><ChevronRight size={24} aria-hidden /></button>}
    </div>,
    document.body
  );
}
