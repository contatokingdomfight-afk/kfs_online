import { Anton } from "next/font/google";

/** Títulos da retrospetiva. Não se pré-carrega: só estas páginas a usam. */
export const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--font-retro", display: "swap", preload: false });
