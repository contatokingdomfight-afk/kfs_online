"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PixelFighter } from "@/components/fighter/PixelFighter";
import type { FighterLook } from "@/lib/fighter/pixel-fighter";

export type ChallengeCard = {
  studentId: string;
  name: string;
  look: FighterLook;
  wins: number;
  losses: number;
  legend: boolean;
  level: number | null;
  gradeName: string | null;
  gradeColors: string[] | null;
};

type Tab = "nivel" | "todos" | "lendas" | "revanche";
const PAGE = 8;
/** «Ao teu nível»: até 3 níveis abaixo ou acima. */
const NEAR = 3;

const card = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)]";
const stage = { background: "repeating-linear-gradient(0deg,#1a1f2b 0 6px,#171b26 6px 12px)" };

function Belt({ colors }: { colors: string[] | null }) {
  if (!colors || colors.length === 0) return null;
  const bg = colors.length > 1 ? `linear-gradient(90deg,${colors[0]} 50%,${colors[1]} 50%)` : colors[0];
  return <span className="inline-block h-2 w-5 rounded-[2px] border border-black/40 align-middle" style={{ background: bg }} aria-hidden />;
}

/** Lista de colegas para desafiar: separadores, grau, pesquisa e «Mostrar mais». */
export function ChallengeBrowser({ opponents, myLevel }: { opponents: ChallengeCard[]; myLevel: number }) {
  const near = (o: ChallengeCard) => o.level != null && Math.abs(o.level - myLevel) <= NEAR && !o.legend;
  const counts = {
    nivel: opponents.filter(near).length,
    todos: opponents.filter((o) => !o.legend).length,
    lendas: opponents.filter((o) => o.legend).length,
    revanche: opponents.filter((o) => o.wins + o.losses > 0).length,
  };
  const [tab, setTab] = useState<Tab>(counts.nivel > 0 ? "nivel" : "todos");
  const [grade, setGrade] = useState("");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);

  const grades = useMemo(() => [...new Set(opponents.map((o) => o.gradeName).filter((g): g is string => !!g))], [opponents]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return opponents
      .filter((o) => (tab === "nivel" ? near(o) : tab === "lendas" ? o.legend : tab === "revanche" ? o.wins + o.losses > 0 : !o.legend))
      .filter((o) => !grade || o.gradeName === grade)
      .filter((o) => !term || o.name.toLowerCase().includes(term))
      .sort((a, b) =>
        tab === "revanche" ? b.wins + b.losses - (a.wins + a.losses)
          : Math.abs((a.level ?? 99) - myLevel) - Math.abs((b.level ?? 99) - myLevel) || a.name.localeCompare(b.name, "pt"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opponents, tab, grade, q, myLevel]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "nivel", label: `Ao teu nível · ${counts.nivel}` },
    { id: "todos", label: `Todos · ${counts.todos}` },
    ...(counts.revanche > 0 ? [{ id: "revanche" as const, label: `Já lutaram · ${counts.revanche}` }] : []),
    ...(counts.lendas > 0 ? [{ id: "lendas" as const, label: `⭐ Lendas · ${counts.lendas}` }] : []),
  ];

  if (opponents.length === 0) {
    return <p className={`${card} p-4 text-sm text-[var(--text-secondary)]`}>Ainda não há colegas da tua escola e do teu escalão para desafiar.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Que colegas mostrar">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => { setTab(t.id); setShown(PAGE); }}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${tab === t.id ? "border-[#f97316] bg-[var(--bg-secondary)] text-[var(--text-primary)]" : "border-[var(--border)] text-[var(--text-secondary)]"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          id="arena-search"
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setShown(PAGE); }}
          placeholder="Procurar colega"
          aria-label="Procurar colega pelo nome"
          className="min-w-0 flex-1 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
        />
        {grades.length > 0 && (
          <select
            id="arena-grade"
            value={grade}
            onChange={(e) => { setGrade(e.target.value); setShown(PAGE); }}
            aria-label="Filtrar por grau"
            className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
          >
            <option value="">Todos os graus</option>
            {grades.map((g) => <option key={g} value={g}>Grau {g}</option>)}
          </select>
        )}
      </div>

      {list.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">
          {tab === "nivel" ? "Ninguém perto do teu nível com estes filtros. Experimenta «Todos»." : "Ninguém com estes filtros."}
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {list.slice(0, shown).map((o) => (
            <Link key={o.studentId} href={`/dashboard/fighter/arena/desafio/${o.studentId}`} className={`${card} p-3 no-underline hover:border-[#f97316]`}>
              <div className="flex justify-center rounded-[var(--radius-md)] pt-1" style={stage}>
                <PixelFighter look={o.look} scale={2.5} title={o.name} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-1">
                <span className="truncate text-sm font-semibold text-[var(--text-primary)]">{o.name}</span>
                {o.level != null && <span className="shrink-0 font-mono text-[10px] font-bold text-[#eab308]">NV {o.level}</span>}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                {o.legend ? <span className="font-mono text-[10px] font-bold text-[#facc15]">⭐ LENDA</span> : <><Belt colors={o.gradeColors} />{o.gradeName ?? "Sem grau"}</>}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">{o.wins + o.losses > 0 ? `Tu: ${o.wins}V ${o.losses}D` : "Ainda não lutaram"}</div>
            </Link>
          ))}
        </div>
      )}

      {list.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className="self-center rounded-[var(--radius-md)] border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)]"
        >
          Mostrar mais ({list.length - shown})
        </button>
      )}
    </div>
  );
}
