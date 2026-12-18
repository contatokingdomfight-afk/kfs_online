import Link from "next/link";

/**
 * Faixa de campanha por baixo do topo da home. Uma de cada vez, troca sozinha pela data (Lisboa = UTC no inverno).
 * A home é estática e renova de hora a hora, por isso a troca pode atrasar até 1 h.
 * Histórico das campanhas e versões da home: DOCS/HOME_VERSOES.md
 */
type Content = {
  xmasTag: string;
  xmasTitle: string;
  xmasText: string;
  xmasTextShort: string;
  xmasCta: string;
  janTag: string;
  janTitle: string;
  janText: string;
  janTextShort: string;
  janCta: string;
};

type Campaign = { endsAt: number; tag: string; title: string; text: string; textShort: string; cta: string; href: string };

function campaigns(c: Content): Campaign[] {
  return [
    {
      // Natal: Jiu-Jitsu, inscrição grátis + 1.ª mensalidade grátis na compra do kimono. Até 31/12/2026.
      endsAt: Date.parse("2027-01-01T00:00:00Z"),
      tag: c.xmasTag,
      title: c.xmasTitle,
      text: c.xmasText,
      textShort: c.xmasTextShort,
      cta: c.xmasCta,
      href: "/aula-experimental?modalidade=jiu-jitsu",
    },
    {
      // Janeiro: 10 pares de luvas de saco para os primeiros iniciantes de Muay Thai. Até 31/01/2027.
      endsAt: Date.parse("2027-02-01T00:00:00Z"),
      tag: c.janTag,
      title: c.janTitle,
      text: c.janText,
      textShort: c.janTextShort,
      cta: c.janCta,
      href: "/aula-experimental?modalidade=muay-thai",
    },
  ];
}

export function CampaignBand({ content }: { content: Content }) {
  const now = Date.now();
  const active = campaigns(content).find((x) => now < x.endsAt);
  if (!active) return null;
  return (
    <section className="bg-[var(--primary)] text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <span className="w-fit rounded bg-white px-2 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--primary)]">
            {active.tag}
          </span>
          <div>
            <p className="text-lg font-extrabold sm:text-xl">{active.title}</p>
            <p className="text-sm opacity-90">
              <span className="hidden sm:inline">{active.text}</span>
              <span className="sm:hidden">{active.textShort}</span>
            </p>
          </div>
        </div>
        <Link
          href={active.href}
          className="w-full shrink-0 rounded-lg bg-white px-4 py-2.5 text-center text-sm font-extrabold text-[var(--primary)] transition-transform hover:scale-[1.02] sm:w-auto"
        >
          {active.cta} →
        </Link>
      </div>
    </section>
  );
}
