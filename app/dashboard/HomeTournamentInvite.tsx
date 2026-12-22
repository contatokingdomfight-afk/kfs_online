"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { ArenaModality } from "@/lib/fighter/arena/config";
import { setTournamentEntry } from "./fighter/arena/actions";

type Props = {
  monthLabel: string;
  closesDay: number;
  drawDay: number;
  count: number;
  options: { id: ArenaModality; name: string; icon: string }[];
  tournamentId: string | null;
};

/** Convite no «Hoje» enquanto as inscrições do torneio estão abertas: inscreve com um toque. */
export function HomeTournamentInvite({ monthLabel, closesDay, drawDay, count, options, tournamentId }: Props) {
  const [pick, setPick] = useState<ArenaModality>(options[0]?.id ?? "muaythai");
  const [done, setDone] = useState<ArenaModality | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [, start] = useTransition();
  const nameOf = (id: ArenaModality) => options.find((o) => o.id === id)?.name ?? "";

  const enroll = () => {
    setBusy(true); setErr(null);
    start(async () => {
      const res = await setTournamentEntry(pick);
      setBusy(false);
      if (res.ok) setDone(pick); else setErr(res.error ?? "Não foi possível inscrever.");
    });
  };

  return (
    <section className="rounded-[var(--radius-lg)] border border-[#eab308] p-3.5" style={{ background: "linear-gradient(120deg,#2a220a,var(--surface) 65%)" }} aria-labelledby="home-tour">
      <div className="flex items-start gap-3">
        <span className="text-3xl leading-none" aria-hidden>🏆</span>
        <div className="min-w-0 flex-1">
          <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-wider text-[#eab308]">Inscrições abertas · até dia {closesDay}</p>
          <h2 id="home-tour" className="m-0 text-base font-extrabold text-[var(--text-primary)]">Torneio de {monthLabel} da Arena</h2>
          <p className="m-0 mt-0.5 text-xs text-[var(--text-secondary)]">
            Todas as modalidades na mesma chave · {count === 0 ? "sê o primeiro a entrar" : `${count} ${count === 1 ? "inscrito" : "inscritos"}`} · sorteio a {drawDay}
          </p>
        </div>
      </div>

      {done ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span role="status" className="text-sm font-bold text-[#22c55e]">✓ Estás inscrito com {nameOf(done)}!</span>
          {tournamentId && <Link href={`/dashboard/fighter/arena/torneio/${tournamentId}`} className="text-sm font-semibold text-[#eab308] no-underline hover:underline">Ver a chave ›</Link>}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {options.length > 1 && options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={pick === o.id}
              onClick={() => setPick(o.id)}
              disabled={busy}
              className={`min-h-[40px] cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold disabled:opacity-60 ${pick === o.id ? "border-[#eab308] bg-[#eab30822] text-[var(--text-primary)]" : "border-[var(--border)] bg-transparent text-[var(--text-secondary)]"}`}
            >
              {o.icon} {o.name}
            </button>
          ))}
          <button type="button" onClick={enroll} disabled={busy} className="ml-auto min-h-[40px] cursor-pointer rounded-[var(--radius-md)] border-0 bg-[#f97316] px-4 py-2 text-sm font-bold text-[#111] disabled:opacity-60">
            {busy ? "…" : options.length > 1 ? `Inscrever-me com ${nameOf(pick)}` : "Inscrever-me"}
          </button>
        </div>
      )}
      {err && <p role="alert" className="m-0 mt-2 text-sm text-[#f87171]">{err}</p>}
    </section>
  );
}
