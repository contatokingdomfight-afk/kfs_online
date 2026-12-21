/** Ecrã imediato ao entrar/voltar à Arena, enquanto os dados (escada, colegas, ranking) carregam. */
export default function ArenaLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
      <div className="flex items-center gap-3 rounded-xl border-2 border-[#f97316] bg-[var(--surface)] px-5 py-4 font-mono text-sm font-bold text-[#fde047]">
        <span className="h-4 w-4 animate-spin rounded-full border-[3px] border-[#f9731640] border-t-[#f97316] motion-reduce:animate-none" aria-hidden />
        A CARREGAR A ARENA…
      </div>
    </div>
  );
}
