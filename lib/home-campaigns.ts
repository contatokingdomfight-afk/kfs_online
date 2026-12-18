import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";

/** Linha da tabela HomeCampaign (faixa de campanha da página inicial). */
export type HomeCampaignRow = {
  id: string;
  tag: string;
  title: string;
  text: string;
  textShort: string | null;
  ctaLabel: string;
  ctaHref: string;
  tagEn: string | null;
  titleEn: string | null;
  textEn: string | null;
  textShortEn: string | null;
  ctaLabelEn: string | null;
  startsOn: string;
  endsOn: string;
  active: boolean;
};

/** O que a faixa mostra, já na língua certa. */
export type HomeCampaignView = { tag: string; title: string; text: string; textShort: string; ctaLabel: string; ctaHref: string };

export const HOME_CAMPAIGN_COLUMNS =
  "id, tag, title, text, textShort, ctaLabel, ctaHref, tagEn, titleEn, textEn, textShortEn, ctaLabelEn, startsOn, endsOn, active";

export type HomeCampaignStatus = "LIVE" | "NEXT" | "ENDED" | "OFF";

export function homeCampaignStatus(c: Pick<HomeCampaignRow, "startsOn" | "endsOn" | "active">, today: string): HomeCampaignStatus {
  if (!c.active) return "OFF";
  if (c.endsOn < today) return "ENDED";
  if (c.startsOn > today) return "NEXT";
  return "LIVE";
}

function toView(c: HomeCampaignRow, locale: "pt" | "en"): HomeCampaignView {
  const en = locale === "en";
  const text = (en && c.textEn) || c.text;
  return {
    tag: (en && c.tagEn) || c.tag,
    title: (en && c.titleEn) || c.title,
    text,
    textShort: (en ? c.textShortEn || (c.textEn ? null : c.textShort) : c.textShort) || text,
    ctaLabel: (en && c.ctaLabelEn) || c.ctaLabel,
    ctaHref: c.ctaHref,
  };
}

/**
 * Campanha no ar hoje (Lisboa): ativa, dentro das datas; se houver várias, a que termina primeiro.
 * Tolera a tabela ainda não existir (devolve null).
 */
export async function loadActiveHomeCampaign(locale: "pt" | "en", now: Date = new Date()): Promise<HomeCampaignView | null> {
  const result = getAdminClientOrNull();
  if (!result.client) return null;
  const today = calendarDateLisbon(now);
  const { data, error } = await result.client
    .from("HomeCampaign")
    .select(HOME_CAMPAIGN_COLUMNS)
    .eq("active", true)
    .lte("startsOn", today)
    .gte("endsOn", today)
    .order("endsOn", { ascending: true })
    .limit(1);
  if (error || !data?.length) return null;
  return toView(data[0] as HomeCampaignRow, locale);
}
