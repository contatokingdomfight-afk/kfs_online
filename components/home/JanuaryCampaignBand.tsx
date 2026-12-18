import Link from "next/link";

/** Fim da campanha: 31/01/2027 às 23:59 em Lisboa (UTC+0 no inverno). A home é estática e renova de hora a hora. */
const JANUARY_CAMPAIGN_ENDS_AT = Date.parse("2027-02-01T00:00:00Z");

export function isJanuaryCampaignActive(now: number = Date.now()): boolean {
  return now < JANUARY_CAMPAIGN_ENDS_AT;
}

type Content = { janTag: string; janTitle: string; janText: string; janTextShort: string; janCta: string };

/** Faixa da campanha de janeiro (luvas de saco para os primeiros iniciantes de Muay Thai). Some sozinha no fim. */
export function JanuaryCampaignBand({ content }: { content: Content }) {
  if (!isJanuaryCampaignActive()) return null;
  return (
    <section className="bg-[var(--primary)] text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <span className="w-fit rounded bg-white px-2 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--primary)]">
            {content.janTag}
          </span>
          <div>
            <p className="text-lg font-extrabold sm:text-xl">{content.janTitle}</p>
            <p className="text-sm opacity-90">
              <span className="hidden sm:inline">{content.janText}</span>
              <span className="sm:hidden">{content.janTextShort}</span>
            </p>
          </div>
        </div>
        <Link
          href="/aula-experimental?modalidade=muay-thai"
          className="w-full shrink-0 rounded-lg bg-white px-4 py-2.5 text-center text-sm font-extrabold text-[var(--primary)] transition-transform hover:scale-[1.02] sm:w-auto"
        >
          {content.janCta} →
        </Link>
      </div>
    </section>
  );
}
