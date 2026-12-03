import Link from "next/link";
import type { ArenaModality } from "@/lib/fighter/arena/config";
import type { TournamentMatchView, TournamentView } from "@/lib/fighter/arena/tournament.server";

const TAG: Record<ArenaModality, { t: string; c: string; name: string }> = {
  muaythai: { t: "MT", c: "#f97316", name: "Muay Thai" }, boxe: { t: "BX", c: "#ef4444", name: "Boxe" }, bjj: { t: "BJJ", c: "#38bdf8", name: "Jiu-Jitsu" },
};
/** Etiqueta curta da modalidade com que o lutador entrou. */
function ModTag({ m }: { m: ArenaModality }) {
  const x = TAG[m];
  return <abbr title={x.name} className="mr-1 inline-block rounded px-1 align-[1px] font-mono text-[9px] font-bold no-underline" style={{ color: x.c, border: `1px solid ${x.c}66`, textDecoration: "none" }}>{x.t}</abbr>;
}
const card = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4";

function ScoreBar({ name, score, max, color, me, mod }: { name: string; score: number; max: number; color: string; me?: boolean; mod: ArenaModality }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={`w-28 shrink-0 truncate ${me ? "font-bold text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}><ModTag m={mod} />{name}</span>
      <span className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--bg-secondary)]" aria-hidden>
        <span className="block h-full rounded-full" style={{ width: `${max > 0 ? Math.max(3, (score / max) * 100) : 3}%`, background: color }} />
      </span>
      <span className="w-12 shrink-0 text-right font-mono font-bold tabular-nums text-[var(--text-primary)]">{score}</span>
    </div>
  );
}

/** Cartão do torneio na Arena: o meu confronto em direto, ou o estado do torneio. */
export function TournamentCard({ view }: { view: TournamentView }) {
  const head = `Torneio de ${view.monthLabel}${view.ageGroup === "kids" ? " · KIDS" : ""}${view.myModality ? ` · entras com ${TAG[view.myModality].name}` : ""}`;
  const m = view.myMatch;
  const me = m ? (m.a?.me ? m.a : m.b) : null;
  const op = m ? (m.a?.me ? m.b : m.a) : null;
  const diff = me && op ? me.score - op.score : 0;
  return (
    <section className={card} style={{ borderColor: m ? "#f97316" : undefined, background: m ? "linear-gradient(120deg,#2a1a0e,var(--surface) 60%)" : undefined }} aria-label={head}>
      <div className="flex items-start gap-3">
        <span className="text-2xl" aria-hidden>🏆</span>
        <div className="min-w-0 flex-1">
          <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-wider text-[#f97316]">{head}</p>
          {view.status === "REGISTRATION" ? (
            <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">Inscrições abertas · {view.entries === 0 ? "ainda sem inscritos" : `${view.entries} ${view.entries === 1 ? "inscrito" : "inscritos"}`} · sorteio a {view.drawDay}.</p>
          ) : view.status === "CANCELLED" ? (
            <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">Este mês não houve inscritos suficientes (mínimo 4). As inscrições do próximo abrem no dia 25.</p>
          ) : view.status === "DONE" ? (
            <p className="m-0 mt-1 text-sm text-[var(--text-primary)]">{view.myState === "champion" ? "🏆 És o campeão do mês! +150 pontos." : <>Campeão: <b>{view.championName}</b></>}</p>
          ) : m && me ? (
            <>
              <h3 className="m-0 mt-1 text-base font-bold text-[var(--text-primary)]">{m.label}: tu vs {op?.name ?? "—"}</h3>
              <p className="m-0 text-xs text-[var(--text-secondary)]">{m.daysLeft <= 1 ? "Último dia!" : `Faltam ${m.daysLeft} dias`} · pontos nesta fase (vitórias a dobrar)</p>
            </>
          ) : (
            <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">
              {view.myState === "out" ? "Ficaste pelo caminho este mês. Acompanha a chave e prepara-te para o próximo!" : view.myState === "in" ? "Passaste! A tua próxima fase começa em breve." : `A decorrer com ${view.entries} lutadores.`}
            </p>
          )}
        </div>
      </div>
      {m && me && op && (
        <div className="mt-3 flex flex-col gap-1.5">
          <ScoreBar mod={me.modality} name="Tu" score={me.score} max={Math.max(me.score, op.score)} color="#f97316" me />
          <ScoreBar mod={op.modality} name={op.name} score={op.score} max={Math.max(me.score, op.score)} color="#38bdf8" />
          <p className="m-0 mt-1 text-sm text-[var(--text-secondary)]">
            {diff > 0 ? <>Vais à frente por <b className="text-[#22c55e]">{diff}</b> pontos.</> : diff < 0 ? <>Estás <b className="text-[#f87171]">{-diff} pontos atrás</b>. Uma vitória vale o dobro!</> : "Empatados. Quem fizer o próximo ponto vai à frente."}
          </p>
        </div>
      )}
      {m && me && !op && <p className="m-0 mt-2 text-sm text-[var(--text-secondary)]">Passas sem adversário nesta fase.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {m && op && (
          <Link href={`/dashboard/fighter/arena${!view.myModality || view.myModality === "muaythai" ? "" : `?modalidade=${view.myModality}`}#lutar`} className="rounded-[var(--radius-md)] bg-[#f97316] px-3 py-1.5 text-xs font-bold text-[#111] no-underline">
            Lutar agora
          </Link>
        )}
        <Link href={`/dashboard/fighter/arena/torneio/${view.id}`} className="rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] no-underline hover:border-[#f97316]">
          Ver a chave ›
        </Link>
      </div>
    </section>
  );
}

function MatchBox({ m }: { m: TournamentMatchView }) {
  const row = (s: TournamentMatchView["a"]) => {
    const won = !!s && m.winnerId === s.studentId;
    return (
      <div className={`flex justify-between gap-2 px-2 py-1 ${won ? "font-bold text-[#fde047]" : "text-[var(--text-primary)]"} ${s?.me ? "underline decoration-[#f97316] decoration-2 underline-offset-2" : ""}`}>
        <span className="truncate">{s ? <><ModTag m={s.modality} />{s.name}</> : <span className="text-[var(--text-secondary)]">isento</span>}</span>
        <span className="font-mono tabular-nums">{s && (m.winnerId || m.live) ? s.score : ""}</span>
      </div>
    );
  };
  const mine = m.a?.me || m.b?.me;
  return (
    <div className={`overflow-hidden rounded-[var(--radius-md)] border bg-[var(--bg-secondary)] text-xs ${mine ? "border-[#f97316]" : "border-[var(--border)]"}`}>
      {row(m.a)}
      <div className="border-t border-[var(--border)]">{row(m.b)}</div>
      {m.live && <div className="border-t border-[var(--border)] px-2 py-0.5 text-[10px] text-[#22c55e]">● em direto</div>}
    </div>
  );
}

/** Chave completa: uma coluna por fase (no telemóvel desliza para o lado). */
export function Bracket({ view }: { view: TournamentView }) {
  return (
    <div className="overflow-x-auto pb-2">
      <div className="grid min-w-[640px] gap-3" style={{ gridTemplateColumns: `repeat(${view.rounds.length + 1}, minmax(150px, 1fr))` }}>
        {view.rounds.map((r) => (
          <div key={r.round} className="flex flex-col gap-2">
            <div className={`text-center text-[11px] font-bold uppercase tracking-wider ${view.currentRound === r.round ? "text-[#f97316]" : "text-[var(--text-secondary)]"}`}>
              {r.label}<br /><span className="font-normal normal-case">dias {r.days}</span>
            </div>
            <div className="flex flex-1 flex-col justify-around gap-2">
              {r.matches.length > 0 ? r.matches.map((m) => <MatchBox key={m.id} m={m} />) : <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border)] px-2 py-3 text-center text-xs text-[var(--text-secondary)]">{view.status === "REGISTRATION" ? `sorteio a ${view.drawDay}` : "por definir"}</div>}
            </div>
          </div>
        ))}
        <div className="flex flex-col items-center justify-center gap-1 text-center">
          <span className="text-4xl" aria-hidden>🏆</span>
          <b className="text-sm text-[var(--text-primary)]">{view.championName ?? "?"}</b>
          <span className="text-[11px] text-[var(--text-secondary)]">+150 pontos · troféu no Fighter</span>
        </div>
      </div>
    </div>
  );
}

/** Lista dos inscritos com a modalidade com que entraram. */
export function EntrantList({ entrants }: { entrants: { studentId: string; name: string; modality: ArenaModality; me: boolean }[] }) {
  if (entrants.length === 0) return <p className="m-0 text-sm text-[var(--text-secondary)]">Ainda ninguém se inscreveu.</p>;
  return (
    <ol className="m-0 grid list-none grid-cols-1 gap-x-4 gap-y-1 p-0 text-sm sm:grid-cols-2">
      {entrants.map((e, i) => (
        <li key={e.studentId} className={`flex min-w-0 items-center gap-1 ${e.me ? "font-bold text-[var(--text-primary)]" : "text-[var(--text-primary)]"}`}>
          <span className="w-6 shrink-0 text-right tabular-nums text-[var(--text-secondary)]">{i + 1}.</span>
          <ModTag m={e.modality} />
          <span className="truncate">{e.me ? "Tu" : e.name}</span>
        </li>
      ))}
    </ol>
  );
}
