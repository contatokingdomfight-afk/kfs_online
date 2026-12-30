"use client";

import { useCallback, useState } from "react";
import { Play } from "lucide-react";
import type { RetroSchool } from "@/lib/retrospective/types";
import type { ShareImage } from "./share-image";
import { Logo, Rows, ShareButton, Steel, StoryPlayer, cx, fmt, grouped, vars, type StoryCard } from "./StoryPlayer";
import s from "./Retro.module.css";

const hour = (t: string) => t.replace(/^0/, "").replace(":00", "h").replace(":", "h");
const weekday = (d: number) => fmt(`2026-06-0${d}`, { weekday: "long" }, "pt").replace("-feira", "");

/** O ano da escola em cartões. Só números positivos: também serve para mostrar na aula ou partilhar. */
function schoolCards(d: RetroSchool, school: string, image: ShareImage): StoryCard[] {
  const month = (m: number, style: "long" | "short") => fmt(`${d.year}-${String(m).padStart(2, "0")}-15`, { month: style }, "pt").replace(".", "");
  const best = d.months.reduce((a, b) => (b.count > a.count ? b : a));
  const [art, ...arts] = d.modalities, [slot, ...slots] = d.slots;
  const cards: StoryCard[] = [
    { id: "capa", body: <>
      <div className={cx(s.layer, s.halo)} /><div className={cx(s.layer, s.beams)} /><Logo width={88} top={15} />
      <div className={s.sp} />
      <Steel size={29} center>{`O nosso ${d.year}`}</Steel>
      <p className={cx(s.p, s.center, s.a, s.a2)} style={{ marginTop: "3cqw" }}>{school}</p>
    </> },
    { id: "treinos", body: <>
      <div className={cx(s.layer, s.halo)} />
      <p className={cx(s.k, s.center, s.a)}>Este ano treinámos</p>
      <div className={s.sp} />
      <Steel size={62} center count={d.attendances}>{d.attendances}</Steel>
      <p className={cx(s.head, s.center, s.a, s.a2)} style={{ fontSize: "17cqw" }}>vezes</p>
      <div className={s.sp} />
      <Rows rows={[["Alunos no tatame", grouped(d.students)], ["Aulas dadas", grouped(d.lessons)], ["Horas de treino", grouped(d.hours)]]} />
    </> },
  ];
  if (d.months.length > 1) cards.push({ id: "mes", body: <>
    <div className={cx(s.layer, s.low)} />
    <p className={cx(s.k, s.a)}>O nosso mês mais forte</p>
    <Steel size={30}>{month(best.month, "long")}</Steel>
    <p className={cx(s.p, s.a, s.a2)} style={{ marginTop: "2cqw" }}>{best.count} presenças num só mês</p>
    <div className={s.sp} />
    <div className={s.monthBars}>{d.months.map((m, i) => <div key={m.month} className={m === best ? s.bestMonth : undefined}><b>{m.count}</b><i style={vars(i, { height: `${Math.max(2, (m.count / best.count) * 74)}%` })} />{month(m.month, "short")}</div>)}</div>
  </> });
  if (art) cards.push({ id: "arte", body: <>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/retrospetiva/lutador.webp" alt="" className={cx(s.photo, s.obj)} /><div className={cx(s.layer, s.photoTint)} />
    <div className={s.sp} />
    <p className={cx(s.k, s.a)}>A nossa arte em {d.year}</p>
    <Steel size={22}>{art.name}</Steel>
    <p className={cx(s.p, s.a, s.a2)} style={{ margin: "1cqw 0 4cqw" }}>{grouped(art.count)} presenças</p>
    <Rows rows={arts.slice(0, 3).map((a) => [a.name, grouped(a.count)])} />
  </> });
  if (slot) cards.push({ id: "horario", body: <>
    <div className={cx(s.layer, s.ring)} /><div className={cx(s.layer, s.beams)} />
    <p className={cx(s.k, s.center, s.a)}>O horário mais concorrido</p>
    <div className={s.sp} />
    <Steel size={36} center>{weekday(slot.weekday)}</Steel>
    <p className={cx(s.head, s.center, s.a, s.a2)} style={{ fontSize: "24cqw" }}>{hour(slot.time)}</p>
    <p className={cx(s.k, s.center, s.a, s.a2)}>{slot.count} presenças</p>
    <div className={s.sp} />
    <Rows rows={slots.map((x) => [`${weekday(x.weekday)}, ${hour(x.time)}`, grouped(x.count)])} />
  </> });
  const top = d.grades > 0 ? { n: d.grades, label: d.grades === 1 ? "grau" : "graus" } : d.badges > 0 ? { n: d.badges, label: d.badges === 1 ? "conquista" : "conquistas" } : null;
  if (top) cards.push({ id: "evolucao", body: <>
    <div className={cx(s.layer, s.rays)} />
    <p className={cx(s.k, s.center, s.a)}>Subimos de nível: ganhámos</p>
    <div className={s.sp} />
    <Steel size={80} center count={top.n}>{top.n}</Steel>
    <p className={cx(s.head, s.center, s.a, s.a2)} style={{ fontSize: "17cqw" }}>{top.label}</p>
    <div className={s.sp} />
    <Rows rows={[d.grades > 0 && d.badges > 0 && ["Conquistas", grouped(d.badges)], d.evaluations > 0 && ["Avaliações dos professores", grouped(d.evaluations)]]} />
  </> });
  cards.push({ id: "fim", body: <>
    <div className={cx(s.layer, s.beams)} /><div className={s.frame} /><Logo width={54} top={15} />
    <div style={{ height: "58cqw", flex: "none" }} />
    <div style={{ padding: "0 5cqw" }}><Steel size={27} center>{String(d.year)}</Steel></div>
    <p className={cx(s.k, s.center, s.a)} style={{ marginTop: "1cqw", padding: "0 5cqw" }}>{school}</p>
    <div className={s.sp} />
    <div className={cx(s.grid, s.center, s.a, s.a2)}>{image.stats.map((x) => <div key={x.label}><Steel size={11} plain>{x.value}</Steel><p className={s.small}>{x.label}</p></div>)}</div>
    <div className={s.sp} />
    <div style={{ margin: "0 5cqw 4cqw" }}><ShareButton locale="pt" image={image} /></div>
  </> });
  return cards;
}

export function SchoolStoryButton({ d, school, image }: { d: RetroSchool; school: string; image: ShareImage }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)} style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44 }}><Play size={18} aria-hidden />Ver o nosso ano</button>
      {open && <StoryPlayer cards={schoolCards(d, school, image)} locale="pt" label={`O nosso ${d.year}`} onClose={close} />}
    </>
  );
}
