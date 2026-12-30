"use client";

import { useCallback, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { mondayOf, type RetroPhysicalId } from "@/lib/retrospective/compute";
import { RETRO_MIN_CLASSES } from "@/lib/retrospective/config";
import type { RetroStudent } from "@/lib/retrospective/types";
import { RetroFighter } from "./RetroFighter";
import { RivalPortrait } from "./RivalPortrait";
import { Logo, Rows, ShareButton, Steel, StoryPlayer, cx, fmt, vars, type Locale, type StoryCard as Card } from "./StoryPlayer";
import s from "./Retro.module.css";

const AXES = {
  pt: { tecnico: "Técnico", tatico: "Tático", fisico: "Físico", mental: "Mental", teorico: "Teórico" },
  en: { tecnico: "Technical", tatico: "Tactical", fisico: "Physical", mental: "Mental", teorico: "Theory" },
};
const EXERCISES: Record<Locale, Record<RetroPhysicalId, string>> = {
  pt: { flexoes_1min: "Flexões em 1 min", abdominais_1min: "Abdominais em 1 min", agach_2min: "Agachamentos em 2 min", agach_1min: "Agachamentos em 1 min", burpees_3min: "Burpees em 3 min", corda_1min: "Corda em 1 min", prancha: "Prancha" },
  en: { flexoes_1min: "Push-ups in 1 min", abdominais_1min: "Sit-ups in 1 min", agach_2min: "Squats in 2 min", agach_1min: "Squats in 1 min", burpees_3min: "Burpees in 3 min", corda_1min: "Rope in 1 min", prancha: "Plank" },
};

function Calendar({ dates, year, locale }: { dates: string[]; year: number; locale: Locale }) {
  const on = new Set(dates), start = mondayOf(`${dates[0].slice(0, 7)}-01`), end = `${year}-12-31`;
  const cells: string[] = [];
  for (let t = Date.parse(`${start}T12:00:00Z`); ; t += 86_400_000) { const d = new Date(t).toISOString().slice(0, 10); if (d > end) break; cells.push(d); }
  const days = dates.some((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0) ? 7 : 6;
  const weeks = Math.ceil(cells.length / 7);
  const seen = [...on].sort();
  const months: { label: string; at: number }[] = [];
  cells.forEach((d, i) => { if (d.endsWith("-01") && d.startsWith(String(year))) months.push({ label: fmt(d, { month: "short" }, locale).replace(".", ""), at: Math.floor(i / 7) / weeks }); });
  return (
    <div className={cx(s.a, s.a2)} aria-hidden>
      <div className={s.cal} style={{ gridTemplateRows: `repeat(${days},1fr)` }}>
        {cells.filter((_, i) => i % 7 < days).map((d) => <i key={d} className={on.has(d) ? s.on : undefined} style={on.has(d) ? vars(Math.round((seen.indexOf(d) / seen.length) * 900)) : undefined} />)}
      </div>
      <div className={s.months}>{months.map((m, i) => (months.length <= 7 || i % 2 === 0) && <span key={m.label} style={{ left: `${m.at * 100}%` }}>{m.label}</span>)}</div>
    </div>
  );
}

function Radar({ axes, locale }: { axes: NonNullable<RetroStudent["performance"]>["axes"]; locale: Locale }) {
  const n = axes.length;
  const pt = (i: number, v: number, r = 96) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [140 + (Math.cos(a) * r * v) / 10, 122 + (Math.sin(a) * r * v) / 10]; };
  const poly = (v: number[]) => v.map((x, i) => pt(i, x).map((k) => k.toFixed(1)).join()).join(" ");
  const before = axes.every((a) => a.before != null) ? axes.map((a) => a.before!) : null;
  return (
    <svg viewBox="0 0 280 236" role="img" aria-label={axes.map((a) => `${AXES[locale][a.id]} ${num(a.now, locale)}`).join(", ")} style={{ width: "100%", overflow: "visible" }}>
      {[2.5, 5, 7.5, 10].map((v) => <polygon key={v} points={poly(Array(n).fill(v))} fill="none" stroke="#fff" strokeOpacity=".22" />)}
      <g className={s.radar}>
        <polygon points={poly(axes.map((a) => a.now))} fill="#ff2a37" fillOpacity=".5" stroke="#ff4a55" strokeWidth="3" style={{ filter: "drop-shadow(0 0 7px #ff1f2d)" }} />
        {before && <polygon points={poly(before)} fill="none" stroke="#fff" strokeWidth="2.2" strokeDasharray="5 4" />}
        {axes.map((a, i) => { const [x, y] = pt(i, a.now); return <circle key={a.id} cx={x.toFixed(1)} cy={y.toFixed(1)} r="4" fill="#fff" />; })}
      </g>
      {axes.map((a, i) => {
        const [x, y] = pt(i, 10), side = Math.abs(x - 140) < 5 ? 0 : x > 140 ? 1 : -1, up = y < 122;
        return <text key={a.id} x={(side ? x + side * (up ? 40 : 14) : x).toFixed(1)} y={(y + (up ? -9 : 18)).toFixed(1)} fontSize="13" fontWeight="600" fill="#fff" textAnchor={side && up ? (side > 0 ? "end" : "start") : "middle"}>{AXES[locale][a.id]}</text>;
      })}
    </svg>
  );
}

const num = (v: number, locale: Locale) => v.toLocaleString(locale === "pt" ? "pt-PT" : "en-GB", { maximumFractionDigits: 1 });
const unit = (id: RetroPhysicalId, v: number) => (id === "prancha" ? `${v} s` : String(v));

function buildCards(d: RetroStudent, locale: Locale, share: ReactNode, preview: boolean): Card[] {
  const pt = locale === "pt", T = (a: string, b: string) => (pt ? a : b);
  const t = d.training, ax = AXES[locale];
  const day = (ymd: string) => `${Number(ymd.slice(8))} ${fmt(ymd, { month: "short" }, locale).replace(".", "")}`;
  const weekday = fmt(`2026-06-0${t.slot.weekday}`, { weekday: "long" }, locale).replace("-feira", "");
  // Na pré-visualização do admin os botões não saem dali (levariam à área do próprio admin).
  const link = (href: string, label: string) => (preview ? <span className={cx(s.btn, s.a, s.a3)}>{label}</span> : <Link href={href} className={cx(s.btn, s.a, s.a3)}>{label}</Link>);
  const since = fmt(t.dates[0], { month: "long" }, locale);

  if (t.classes < RETRO_MIN_CLASSES) {
    return [{
      id: "curta",
      body: <>
        <div className={cx(s.layer, s.halo)} /><div className={cx(s.layer, s.beams)} /><Logo width={72} top={16} />
        <div className={s.sp} />
        <Steel size={16} center>{T("O teu caminho", "Your journey")}</Steel><Steel size={24} center>{T("começou", "has begun")}</Steel>
        <p className={cx(s.p, s.center, s.a, s.a2)} style={{ margin: "3cqw 0 5cqw" }}>{T(`${d.firstName}, já deste o primeiro passo. ${d.year + 1} é para continuar.`, `${d.firstName}, you took the first step. ${d.year + 1} is for carrying on.`)}</p>
        {link("/dashboard", T("Ver próximas aulas", "See upcoming classes"))}
      </>,
    }];
  }

  const cards: Card[] = [
    { id: "capa", body: <>
      <div className={cx(s.layer, s.halo)} /><div className={cx(s.layer, s.beams)} /><Logo width={88} top={15} />
      <div className={s.sp} />
      <Steel size={31} center>{d.firstName}</Steel>
      <p className={cx(s.head, s.center, s.a, s.a2)} style={{ fontSize: "11cqw" }}>{T("que ano", "what a year")}</p>
      <p className={cx(s.p, s.center, s.a, s.a3)} style={{ marginTop: "3cqw" }}>{T(`O teu ${d.year} na Kingdom, desde a tua primeira aula registada, em ${since}.`, `Your ${d.year} at Kingdom, since your first recorded class in ${since}.`)}</p>
    </> },
    { id: "treinos", body: <>
      <div className={cx(s.layer, s.halo)} />
      <p className={cx(s.k, s.center, s.a)}>{T("Este ano vieste treinar", "This year you trained")}</p>
      <Steel size={78} center count={t.classes}>{t.classes}</Steel>
      <p className={cx(s.head, s.center, s.a, s.a2)} style={{ fontSize: "11cqw" }}>{T("vezes", "times")}</p>
      <div className={s.sp} /><Calendar dates={t.dates} year={d.year} locale={locale} /><div className={s.sp} />
      <p className={cx(s.head, s.center, s.a, s.a3)} style={{ fontSize: "10cqw" }}><span className={s.red}>{t.hours} {T("horas", "hours")}</span> {T("no tatame", "on the mat")}</p>
    </> },
    { id: "estilo", body: <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/retrospetiva/lutador.webp" alt="" className={cx(s.photo, s.obj)} /><div className={cx(s.layer, s.photoTint)} />
      <div className={s.sp} />
      <p className={cx(s.k, s.a)}>{T(`A tua arte em ${d.year}`, `Your art in ${d.year}`)}</p>
      <Steel size={22}>{t.modalityName}</Steel>
      <p className={cx(s.p, s.a, s.a2)} style={{ margin: "1cqw 0 4cqw" }}>{T(`${t.modalityClasses} das tuas ${t.classes} aulas`, `${t.modalityClasses} of your ${t.classes} classes`)}</p>
      <Rows rows={[
        [T("O teu horário", "Your slot"), `${weekday}, ${t.slot.time.replace(/^0/, "").replace(":00", "h").replace(":", "h")}`],
        t.bestStreak >= 2 && [T("Melhor sequência", "Best streak"), T(`${t.bestStreak} semanas`, `${t.bestStreak} weeks`)],
        t.hardest && [T("Aula mais dura", "Toughest class"), `${day(t.hardest.date)}, ${num(t.hardest.rpe, locale)}/10`],
      ]} />
    </> },
  ];

  if (d.rivals.length > 0) {
    const two = d.rivals.length > 1;
    cards.push({ id: "rivais", body: <>
      <div className={cx(s.layer, s.duel)} /><div className={cx(s.layer, s.beams)} />
      <p className={cx(s.k, s.center, s.a)}>{T("Quem mais treinou ao teu lado", "Who trained by your side the most")}</p>
      <p className={cx(s.head, s.center, s.a)} style={{ fontSize: "11.5cqw" }}>{d.kids ? (two ? T("Os teus parceiros de treino", "Your training partners") : T("O teu parceiro de treino", "Your training partner")) : two ? T("Os teus maiores rivais", "Your biggest rivals") : T("O teu maior rival", "Your biggest rival")}</p>
      <div className={s.sp} />
      {d.rivals.map((r, i) => (
        <div key={i} className={cx(s.rival, i > 0 && s.rival2, !two && s.alone)}>
          <RivalPortrait rival={r} />
          <div>
            <Steel size={22}>{r.name}</Steel>
            <p className={s.k}>{T(`${r.shared} treinos juntos`, `${r.shared} classes together`)}</p>
          </div>
        </div>
      ))}
      <div className={s.sp} />
      <p className={cx(s.k, s.center, s.a, s.a3)}>{d.kids ? T(`Em ${d.year + 1} há mais!`, `More to come in ${d.year + 1}!`) : T(`Quem vai a mais treinos em ${d.year + 1}?`, `Who will train more in ${d.year + 1}?`)}</p>
    </> });
  }

  const p = d.performance;
  if (p) cards.push({ id: "performance", body: <>
    <div className={cx(s.layer, s.low)} />
    <p className={cx(s.head, s.a)} style={{ fontSize: "11cqw" }}>{p.improved ? T("O teu professor viu-te crescer", "Your coach saw you grow") : T("O teu ponto forte", "Your strong point")}</p>
    <div style={{ margin: "6cqw -4cqw 0" }}><Radar axes={p.axes} locale={locale} /></div>
    {p.improved && p.firstDate && <p className={cx(s.small, s.center, s.a, s.a2)}>{T("Tracejado", "Dashed")}: {day(p.firstDate)}. {T("Vermelho", "Red")}: {day(p.lastDate)}.</p>}
    <div className={s.sp} />
    {p.improved ? (
      <div className={cx(s.a, s.a3)} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "3cqw" }}>
        <div><p className={s.k}>{T("O que mais subiu", "Biggest rise")}</p><p className={s.head} style={{ fontSize: "13cqw" }}>{ax[p.improved.id]}</p></div>
        <Steel size={21}>+{num(p.improved.diff, locale)}</Steel>
      </div>
    ) : <><Steel size={30}>{ax[p.strongest]}</Steel><p className={cx(s.p, s.a, s.a2)} style={{ marginTop: "2cqw" }}>{T("Na próxima avaliação vês aqui a tua evolução.", "Your next assessment will show your progress here.")}</p></>}
  </> });

  const ph = d.physical;
  if (ph) {
    const gains = ph.gains.slice(0, 3), top = gains[0], best = ph.best[0], others = ph.best.slice(1, 4);
    const lead = top ? `+${unit(top.id, top.to - top.from)}` : unit(best.id, best.value);
    cards.push({ id: "fisico", body: <>
      <div className={cx(s.layer, d.look ? s.low : s.halo)} />{d.look && <><div className={cx(s.layer, s.beams)} /><RetroFighter look={d.look} className={cx(s.fighter, s.obj)} /></>}
      {d.look
        ? <><p className={cx(s.k, s.a)}>{top ? T("Estás", "You are") : `${T("A tua melhor marca", "Your best mark")}: ${EXERCISES[locale][best.id]}`}</p><Steel size={top ? 21 : 30}>{top ? T("Mais forte", "Stronger") : lead}</Steel></>
        : <><p className={cx(s.k, s.center, s.a)}>{top ? T("Estás mais forte", "You are stronger") : T("A tua melhor marca", "Your best mark")}</p><Steel size={62} center>{lead}</Steel><p className={cx(s.head, s.center, s.a, s.a2)} style={{ fontSize: "9cqw" }}>{EXERCISES[locale][(top ?? best).id]}</p></>}
      <div className={s.sp} />
      {(top || others.length > 0) && <div className={cx(s.plate, s.a, s.a2)}>
        {top ? gains.map((g) => (
          <div key={g.id} className={s.gain}>
            <div><span>{EXERCISES[locale][g.id]}</span><b>{g.from} <span className={s.red}>→ {unit(g.id, g.to)}</span></b></div>
            <span className={s.track}><i style={{ width: "88%" }} /><i style={{ width: `${(g.from / g.to) * 88}%` }} /></span>
          </div>
        )) : <Rows rows={others.map((b) => [EXERCISES[locale][b.id], unit(b.id, b.value)])} />}
      </div>}
      {!top && <p className={cx(s.p, s.a, s.a3)} style={{ marginTop: "3cqw" }}>{T(`Volta a testar em ${d.year + 1} e vê quanto subiste.`, `Test again in ${d.year + 1} and see how far you got.`)}</p>}
    </> });
  }

  const rank: [string, string] | null = d.bestRank ? [T("Melhor lugar no ranking", "Best ranking spot"), pt ? `${d.bestRank}.º` : `#${d.bestRank}`] : null;
  if (d.grade) {
    const parts = d.grade.name.split("/");
    cards.push({ id: "grau", body: <>
      <div className={cx(s.layer, s.rays)} />
      <p className={cx(s.k, s.center, s.a)}>{T("Conquistaste o grau", "You earned the grade")}</p>
      <div className={s.sp} />
      {parts.map((x) => <Steel key={x} size={parts.length > 2 ? 21 : 34} center>{x}</Steel>)}
      <div className={cx(s.band, s.a, s.a2)}>{d.grade.colors.map((c, i) => <i key={i} style={{ background: c }} />)}</div>
      <p className={cx(s.head, s.center, s.a, s.a2)} style={{ fontSize: "9cqw", marginTop: "5cqw" }}>{d.grade.modalityName}</p>
      <div className={s.sp} />
      <Rows rows={[[T("Desde", "Since"), day(d.grade.date)], d.badges > 0 && [T("Conquistas", "Achievements"), String(d.badges)], rank]} />
    </> });
  } else if (d.badges > 0) {
    cards.push({ id: "conquistas", body: <>
      <div className={cx(s.layer, s.rays)} />
      <p className={cx(s.k, s.center, s.a)}>{T("O que ganhaste este ano", "What you earned this year")}</p>
      <div className={s.sp} />
      <Steel size={84} center count={d.badges}>{d.badges}</Steel>
      <p className={cx(s.head, s.center, s.a, s.a2)} style={{ fontSize: "16cqw" }}>{d.badges === 1 ? T("conquista", "achievement") : T("conquistas", "achievements")}</p>
      <div className={s.sp} />
      <Rows rows={[rank]} />
    </> });
  }

  const ar = d.arena;
  if (ar) cards.push({ id: "arena", body: <>
    <div className={cx(s.layer, s.ring)} /><div className={cx(s.layer, s.beams)} />
    <p className={cx(s.k, s.center, s.a)}>{T("O teu ano na Arena", "Your year in the Arena")}</p>
    <div className={s.sp} />
    <Steel size={76} center count={ar.wins}>{ar.wins}</Steel>
    <p className={cx(s.head, s.center, s.a, s.a2)} style={{ fontSize: "17cqw" }}>{ar.wins === 1 ? T("vitória", "win") : T("vitórias", "wins")}</p>
    <div className={s.sp} />
    <Rows rows={[[T("Combates", "Fights"), String(ar.fights)], ar.challenges > 0 && [T("Desafios a colegas", "Challenges"), String(ar.challenges)], ar.rivalName ? [T("Rival na Arena", "Arena rival"), ar.rivalName] : null]} />
  </> });

  if (p) cards.push({ id: "foco", body: <>
    <div className={cx(s.layer, s.stairs)} /><div className={s.steps}>{[26, 42, 58, 74, 92].map((h, i) => <i key={h} style={vars(i, { height: `${h}%` })} />)}</div>
    <p className={cx(s.k, s.a)}>{T(`O teu próximo nível em ${d.year + 1}`, `Your next level in ${d.year + 1}`)}</p>
    <div style={{ marginTop: "2cqw" }}><Steel size={29}>{ax[p.focus]}</Steel></div>
    <p className={cx(s.k, s.a, s.a2)} style={{ marginTop: "3cqw", maxWidth: "62cqw" }}>{T("É onde tens mais para ganhar. Pede ao teu professor um objetivo para janeiro.", "It is where you have most to gain. Ask your coach for a January goal.")}</p>
    <div className={s.sp} />{link("/dashboard/performance", T("Ver a minha performance", "See my performance"))}
  </> });

  cards.push({ id: "fim", body: <>
    <div className={cx(s.layer, s.beams)} /><div className={s.frame} /><Logo width={54} top={15} />
    <div style={{ height: "58cqw", flex: "none" }} />
    <div style={{ padding: "0 5cqw" }}><Steel size={23} center>{d.firstName}</Steel></div>
    <p className={cx(s.k, s.center, s.a)} style={{ marginTop: "1cqw" }}>{T(`${d.year} na Kingdom`, `${d.year} at Kingdom`)}</p>
    <div className={s.sp} />
    <div className={cx(s.grid, s.center, s.a, s.a2)}>{summary(d, locale).map((x) => <div key={x.label}>{x.value.length > 8 ? <p className={s.head} data-fit={8} style={{ whiteSpace: "nowrap", lineHeight: "11.9cqw" }}>{x.value}</p> : <Steel size={11} plain>{x.value}</Steel>}<p className={s.small}>{x.label}</p></div>)}</div>
    <div className={s.sp} />
    <div style={{ margin: "0 5cqw 4cqw" }}>{share}</div>
  </> });
  return cards;
}

/** Os quatro números do cartão final: só o que o aluno tem. */
function summary(d: RetroStudent, locale: Locale): { value: string; label: string }[] {
  const T = (a: string, b: string) => (locale === "pt" ? a : b), t = d.training, up = d.performance?.improved;
  return [
    { value: String(t.classes), label: T("treinos", "classes") },
    { value: `${t.hours} h`, label: T("no tatame", "on the mat") },
    d.grade && { value: d.grade.name.split("/").length > 2 ? d.grade.name.split("/")[0] : d.grade.name, label: T("grau", "grade") },
    up && { value: `+${num(up.diff, locale)}`, label: T(`em ${AXES.pt[up.id]}`, `in ${AXES.en[up.id]}`) },
    t.bestStreak >= 2 && { value: String(t.bestStreak), label: T("semanas seguidas", "weeks in a row") },
    d.badges > 0 && { value: String(d.badges), label: d.badges === 1 ? T("conquista", "achievement") : T("conquistas", "achievements") },
    { value: t.modalityName, label: T("a tua arte", "your art") },
  ].filter((x): x is { value: string; label: string } => !!x).slice(0, 4);
}

export function RetroStory({ data, locale, backHref, preview = false }: { data: RetroStudent; locale: Locale; backHref: string; preview?: boolean }) {
  const router = useRouter();
  const pt = locale === "pt";
  const share = data.canShare
    ? <ShareButton locale={locale} image={{ title: data.firstName, subtitle: pt ? `${data.year} na Kingdom` : `${data.year} at Kingdom`, stats: summary(data, locale), fileName: `kingdom-${data.year}.png` }} />
    : null;
  const close = useCallback(() => router.push(backHref), [router, backHref]);
  return <StoryPlayer cards={buildCards(data, locale, share, preview)} locale={locale} label={pt ? `Retrospetiva ${data.year}` : `${data.year} in review`} onClose={close} />;
}
