"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { ArenaModality } from "@/lib/fighter/arena/config";
import type { TournamentRegistrationState } from "@/lib/fighter/arena/tournament.server";
import { setTournamentEntry } from "./actions";
import { EntrantList } from "./TournamentViews";

/**
 * Inscrições do torneio do próximo mês (dia 25 até ao fim do mês). Um só torneio com todas as
 * modalidades; quem treina mais do que uma escolhe com qual entra (pode mudar até fechar).
 */
export function TournamentRegistration({ state }: { state: TournamentRegistrationState }) {
  const { monthLabel, closesDay, options } = state;
  const [enrolled, setEnrolled] = useState<ArenaModality | null>(state.enrolled);
  const [count, setCount] = useState(state.count);
  const [pick, setPick] = useState<ArenaModality>(state.enrolled ?? options[0]?.id ?? "muaythai");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [, start] = useTransition();
  const nameOf = (id: ArenaModality) => options.find((o) => o.id === id)?.name ?? "";
  const multi = options.length > 1;
  const [showList, setShowList] = useState(state.spectator);
  const mine = state.entrants.find((e) => e.me);
  const entrants = [...state.entrants.filter((e) => !e.me), ...(enrolled ? [{ studentId: mine?.studentId ?? "me", name: "Tu", modality: enrolled, me: true }] : [])];

  const save = (modality: ArenaModality | null) => {
    setBusy(true); setMsg(null);
    start(async () => {
      const res = await setTournamentEntry(modality);
      setBusy(false);
      if (!res.ok) { setMsg({ ok: false, text: res.error ?? "Não foi possível guardar." }); return; }
      setCount((c) => c + (modality && !enrolled ? 1 : !modality && enrolled ? -1 : 0));
      setEnrolled(modality);
      setMsg({
        ok: true,
        text: !modality ? "Saíste do torneio." : enrolled ? `Agora entras com ${nameOf(modality)}.` : `Estás inscrito com ${nameOf(modality)}! O sorteio é no dia ${state.drawDay}.`,
      });
    });
  };

  return (
    <section className="rounded-[var(--radius-lg)] border border-[#eab308] p-4" style={{ background: "linear-gradient(120deg,#2a220a,var(--surface) 60%)" }} aria-labelledby="tour-reg">
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden>🏆</span>
        <div className="min-w-0 flex-1">
          <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-wider text-[#eab308]">{state.spectator ? "Inscrições abertas" : "Inscreve-te"} · até dia {closesDay}</p>
          <h2 id="tour-reg" className="m-0 text-lg font-extrabold text-[var(--text-primary)]">Torneio de {monthLabel}</h2>
          <ul className="m-0 mt-1.5 flex list-none flex-col gap-0.5 p-0 text-sm text-[var(--text-secondary)]">
            <li>🥊 Todas as modalidades na mesma chave</li>
            <li>📈 Em cada fase, passa quem somar mais pontos</li>
            <li>🏆 O campeão leva o troféu e +150 pontos</li>
          </ul>
          <p className="m-0 mt-2 text-xs text-[var(--text-secondary)]">
            <b className="text-[var(--text-primary)]">{count === 0 ? "Ainda sem inscritos" : `${count} ${count === 1 ? "inscrito" : "inscritos"}`}</b> · sorteio a {state.drawDay}
            {state.spectator && <> · <span>as Lendas acompanham de fora</span></>}
          </p>
        </div>
      </div>

      {!state.spectator && multi && (
        <fieldset className="m-0 mt-3 border-0 p-0">
          <legend className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">{enrolled ? "Entras com" : "Com que modalidade queres entrar?"}</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {options.map((o) => {
              const on = (enrolled ?? pick) === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={busy}
                  onClick={() => (enrolled ? enrolled !== o.id && save(o.id) : setPick(o.id))}
                  className={`min-h-[40px] cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-semibold disabled:opacity-60 ${on ? "border-[#eab308] bg-[#eab30822] text-[var(--text-primary)]" : "border-[var(--border)] bg-transparent text-[var(--text-secondary)]"}`}
                >
                  {o.icon} {o.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {!state.spectator && <div className="mt-3 flex flex-wrap items-center gap-2">
        {enrolled ? (
          <>
            <span className="text-sm font-bold text-[#22c55e]">✓ Inscrito{multi ? "" : ` com ${nameOf(enrolled)}`}</span>
            <button type="button" onClick={() => save(null)} disabled={busy} className="min-h-[40px] cursor-pointer rounded-[var(--radius-md)] border border-[var(--border)] bg-transparent px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] disabled:opacity-60">
              {busy ? "…" : "Sair do torneio"}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => save(pick)} disabled={busy} className="min-h-[40px] cursor-pointer rounded-[var(--radius-md)] border-0 bg-[#f97316] px-4 py-2 text-sm font-bold text-[#111] disabled:opacity-60">
            {busy ? "…" : `Inscrever-me${multi ? ` com ${nameOf(pick)}` : ""}`}
          </button>
        )}
      </div>}
      {count > 0 && (
        <div className="mt-3">
          <button type="button" onClick={() => setShowList((v) => !v)} aria-expanded={showList} className="cursor-pointer border-0 bg-transparent p-0 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            {showList ? "▾" : "▸"} Ver inscritos ({count})
          </button>
          {showList && <div className="mt-2"><EntrantList entrants={entrants} /></div>}
        </div>
      )}
      {state.tournamentId && (
        <Link href={`/dashboard/fighter/arena/torneio/${state.tournamentId}`} className="mt-3 inline-block text-sm font-bold text-[#eab308] no-underline hover:underline">
          Ver a chave e as datas ›
        </Link>
      )}
      {msg && <p role="status" className={`m-0 mt-2 text-sm ${msg.ok ? "text-[#22c55e]" : "text-[#f87171]"}`}>{msg.text}</p>}
    </section>
  );
}
