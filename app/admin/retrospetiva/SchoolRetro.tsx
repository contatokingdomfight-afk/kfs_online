import Link from "next/link";
import { anton } from "@/components/retrospective/font";
import { SchoolStoryButton } from "@/components/retrospective/SchoolStory";
import { weekdayLabelMon1 } from "@/lib/lesson-utils";
import { RETRO_FOR_STUDENTS } from "@/lib/retrospective/config";
import type { RetroSchool } from "@/lib/retrospective/types";
import { CountUp } from "./CountUp";
import css from "./Retrospetiva.module.css";

const n = (v: number) => v.toLocaleString("pt-PT", { useGrouping: "always" } as Intl.NumberFormatOptions);
const month = (m: number) => new Date(Date.UTC(2026, m - 1, 15)).toLocaleDateString("pt-PT", { month: "short", timeZone: "UTC" }).replace(".", "");
const plural = (v: number, um: string, varios: string) => `${n(v)} ${v === 1 ? um : varios}`;

/** O ano da escola em números e, por baixo, a lista de alunos. */
export function SchoolRetro({ d, school, seesMoney }: { d: RetroSchool; school: string; seesMoney: boolean }) {
  const max = Math.max(1, ...d.months.map((m) => m.count));

  return (
    <div className={`${css.page} ${anton.variable}`}>
      <header className={css.top}>
        <h1>Retrospetiva {d.year}</h1>
        {d.attendances > 0 && (
          <SchoolStoryButton d={{ ...d, people: [] }} school={school} image={{
            title: `${d.year}`, subtitle: school, fileName: `${d.year}-escola.png`,
            stats: [{ value: n(d.attendances), label: "treinos" }, { value: `${n(d.hours)} h`, label: "no tatame" }, { value: n(d.students), label: "alunos a treinar" }, d.grades > 0 ? { value: n(d.grades), label: "graus conquistados" } : { value: n(d.lessons), label: "aulas" }],
          }} />
        )}
      </header>
      {d.attendances === 0 ? <p className={css.tile}>Ainda não há presenças confirmadas em {d.year} nesta escola.</p> : (
        <>
          <div className={css.grid}>
            <section className={`${css.tile} ${css.hero} ${css.wide}`}>
              <h2>{school} em {d.year}</h2><p className={css.big}><CountUp value={d.attendances} /></p><small>presenças confirmadas, de {plural(d.students, "aluno", "alunos")}</small>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/retrospetiva/logo.webp" alt="" />
            </section>
            <section className={css.tile}><h2>Horas no tatame</h2><p className={css.big}><CountUp value={d.hours} /></p><small>somadas pelo horário de cada aula</small></section>
            <section className={css.tile}><h2>Aulas dadas</h2><p className={css.big}><CountUp value={d.lessons} /></p><small>{(d.attendances / d.lessons).toLocaleString("pt-PT", { maximumFractionDigits: 1 })} alunos por aula, em média</small></section>

            <section className={`${css.tile} ${css.wide}`}>
              <h2>Presenças por mês</h2>
              <div className={css.bars}>{d.months.map((m, i) => <div key={m.month} className={`${css.bar} ${m.count === max ? css.best : ""}`}><b>{n(m.count)}</b><i style={{ height: `${(m.count / max) * 72}%`, animationDelay: `${i * 110}ms` }} />{month(m.month)}</div>)}</div>
            </section>
            <section className={`${css.tile} ${css.wide}`}><h2>Presenças por modalidade</h2><List rows={d.modalities.map((m) => [m.name, n(m.count)])} /></section>
            <section className={`${css.tile} ${css.wide}`}><h2>Horários com mais presenças</h2><List rows={d.slots.map((s) => [`${weekdayLabelMon1(s.weekday)}, ${s.time}`, n(s.count)])} /></section>
            <section className={css.tile}><h2>Evolução</h2><List rows={[["Graus por exame", n(d.grades)], ["Avaliações", n(d.evaluations)], ["Conquistas", n(d.badges)]]} /></section>
            <section className={css.tile}><h2>Cansaço médio</h2>{d.effort ? <><p className={css.big}><CountUp value={d.effort.average} decimals={1} /></p><small>de 0 a 10, em {plural(d.effort.count, "registo", "registos")}</small></> : <small>Ainda sem registos.</small>}</section>

            <section className={`${css.tile} ${css.private} ${css.wide}`}>
              <h2>Só para a administração: {plural(d.status.active + d.status.overdue + d.status.inactive, "aluno registado", "alunos registados")}</h2>
              <List rows={[["Ativos", n(d.status.active)], ...(seesMoney ? [["Com pagamento em atraso", n(d.status.overdue)] as [string, string]] : []), ["Inativos", n(d.status.inactive)]]} />
            </section>
            <section className={`${css.tile} ${css.private} ${css.wide}`}>
              <h2>A reparar em {d.year + 1}</h2>
              <p style={{ margin: 0 }}>{d.withoutEvaluation === 0 ? "Todos os alunos que treinaram têm pelo menos uma avaliação de performance." : `${n(d.withoutEvaluation)} dos ${n(d.students)} alunos que treinaram não têm nenhuma avaliação de performance este ano.`}</p>
            </section>
          </div>

          <section className={css.tile}>
            <h2>A retrospetiva de cada aluno</h2>
            <small>{RETRO_FOR_STUDENTS ? "Os alunos já a podem ver na área deles." : "Só os administradores a veem por agora, também na sua área de aluno. Os outros alunos ainda não têm acesso."} Toca num nome para abrir os cartões.</small>
            <ul className={css.people}>
              {d.people.map((p) => <li key={p.id}><Link href={`/admin/retrospetiva/${p.id}`} prefetch={false}><span>{p.name}</span><span>{plural(p.classes, "aula", "aulas")}</span></Link></li>)}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

function List({ rows }: { rows: [string, string][] }) {
  return <dl className={css.list}>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}
