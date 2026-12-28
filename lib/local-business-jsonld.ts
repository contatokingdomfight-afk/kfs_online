import { GYM_ENROLLMENT_INFO } from "@/lib/enrollment-form";
import { getHomeContent } from "@/lib/home-content";
import { SCHOOL_GEO, SCHOOL_GOOGLE_MAPS_PLACE_URL } from "@/lib/school-contact";
import { getPublicOrigin } from "@/lib/site-public-url";

/**
 * JSON-LD LocalBusiness com dados reais do projeto — sem inventar horário de
 * funcionamento ou avaliações, que não têm fonte fiável no código.
 */
export function getLocalBusinessJsonLd() {
  const home = getHomeContent("pt");
  const origin = getPublicOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "SportsActivityLocation",
    "@id": `${origin}/#escola`,
    name: "Kingdom Fight School",
    /** Sigla usada na plataforma e nas redes. */
    alternateName: "KFS",
    legalName: GYM_ENROLLMENT_INFO.name,
    url: origin,
    logo: `${origin}/icons/kfs-emblem-512.png`,
    image: `${origin}/opengraph-image`,
    telephone: GYM_ENROLLMENT_INFO.phone,
    email: GYM_ENROLLMENT_INFO.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: "Praceta Laura Alves 8",
      postalCode: "2725-206",
      addressLocality: "Algueirão-Mem Martins",
      addressRegion: "Sintra",
      addressCountry: "PT",
    },
    geo: { "@type": "GeoCoordinates", ...SCHOOL_GEO },
    hasMap: SCHOOL_GOOGLE_MAPS_PLACE_URL,
    sameAs: [home.youtubeUrl, home.instagramUrl].filter(Boolean),
  };
}
