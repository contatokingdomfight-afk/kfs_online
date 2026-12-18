import Link from "next/link";
import type { HomeCampaignView } from "@/lib/home-campaigns";

/**
 * Faixa de campanha por baixo do topo da home. Vem da tabela HomeCampaign (Admin › Configurações ›
 * Campanhas da página inicial). A home é estática e renova de hora a hora (e ao guardar uma campanha).
 */
export function CampaignBand({ campaign }: { campaign: HomeCampaignView | null }) {
  if (!campaign) return null;
  const external = /^https?:\/\//i.test(campaign.ctaHref);
  return (
    <section className="bg-[var(--primary)] text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          {campaign.tag ? (
            <span className="w-fit rounded bg-white px-2 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--primary)]">
              {campaign.tag}
            </span>
          ) : null}
          <div>
            <p className="text-lg font-extrabold sm:text-xl">{campaign.title}</p>
            <p className="text-sm opacity-90">
              <span className="hidden sm:inline">{campaign.text}</span>
              <span className="sm:hidden">{campaign.textShort}</span>
            </p>
          </div>
        </div>
        <Link
          href={campaign.ctaHref}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="w-full shrink-0 rounded-lg bg-white px-4 py-2.5 text-center text-sm font-extrabold text-[var(--primary)] transition-transform hover:scale-[1.02] sm:w-auto"
        >
          {campaign.ctaLabel} →
        </Link>
      </div>
    </section>
  );
}
