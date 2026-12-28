/** Cores e paths da identidade visual KFS (logotipo 2024+). */
export const BRAND_BG = "#121416";
export const BRAND_PRIMARY = "#9B111E";
export const BRAND_PRIMARY_SHADOW = "#4A060A";

/** PNG com alpha real (gerado por `npm run process:brand-logo`). */
export const BRAND_LOGO = "/brand/kfs-logotipo-transparent.png";

/** Ícone/splash 1024×1024. Nome próprio (cópia de kfs-app-icon.png): as caches guardam 30 dias por URL e kfs-app-icon.png teve o logo PM Team. */
export const BRAND_APP_ICON = "/brand/kingdom-fight-app-icon.png";
export const BRAND_APP_ICON_SIZE = 1024;

/** Fundo dos ícones PWA e splash de arranque (preto puro). */
export const BRAND_ICON_BG = "#000000";

/** Ícone oficial 512×512 (Canva/export); prioridade em `generate:pwa-icons`. */
export const BRAND_EMBLEM_ICON = "/brand/kfs-emblem-icon.png";

/** Emblema quadrado gerado automaticamente (fallback). */
export const BRAND_LOGO_EMBLEM = "/brand/kfs-logotipo-emblem.png";

export const BRAND_LOGO_OFFICIAL = "/brand/kfs-logotipo-oficial.png";
/** Ficheiro fonte; o exportado tem fundo escuro sem transparência. */
export const BRAND_LOGO_SOURCE = "/brand/kfs-logotipo-sem-fundo.png";

export const BRAND_LOGO_WIDTH = 1024;
export const BRAND_LOGO_HEIGHT = 630;

export const BRAND_EMBLEM_WIDTH = 1024;
export const BRAND_EMBLEM_HEIGHT = 1024;

/** Emblema vetorial (coroa + octógono, sem letras), fundo transparente — cabeçalhos da app e do site. */
export const BRAND_EMBLEM_HEADER = "/brand/kfs-emblem.svg";
export const BRAND_EMBLEM_HEADER_WIDTH = 506;
export const BRAND_EMBLEM_HEADER_HEIGHT = 656;

/** Logótipo vetorial completo (emblema + KINGDOM FIGHT SCHOOL), fundo transparente (ecrã de entrada). */
export const BRAND_LOGO_SVG = "/brand/kfs-logo.svg";
