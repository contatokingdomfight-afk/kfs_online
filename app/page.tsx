import type { Metadata } from "next";
import { HomePageView } from "@/components/home/HomePageView";

/**
 * Página inicial (PT). Quem tem o cookie de língua «en» é reescrito para /en pelo middleware.
 * Estática (servida pela CDN, sem CPU por visita). Os dados renovam-se ao guardar planos, horários
 * ou posts da Tribo (revalidatePath) e, no máximo, de hora a hora. O `?code=` do OAuth é tratado no middleware.
 */
export const dynamic = "force-static";
export const revalidate = 3600;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  title: "Muay Thai e Jiu-Jitsu em Mem Martins, Sintra | Kingdom Fight School",
  description:
    "Aulas de Muay Thai, Jiu-Jitsu e Kids em Algueirão-Mem Martins, Sintra. Escola com valores cristãos e treinadores experientes. 1.ª aula experimental gratuita.",
  keywords: [
    "artes marciais Sintra",
    "Muay Thai Sintra",
    "Jiu-Jitsu Sintra",
    "Kingdom Fight School",
    "Algueirão-Mem Martins",
    "escola de luta",
  ],
  openGraph: {
    title: "Muay Thai e Jiu-Jitsu em Mem Martins, Sintra | Kingdom Fight School",
    description:
      "Aulas de Muay Thai, Jiu-Jitsu e Kids em Algueirão-Mem Martins, Sintra. Escola com valores cristãos e treinadores experientes. 1.ª aula experimental gratuita.",
    type: "website",
  },
};

export default function HomePage() {
  return <HomePageView locale="pt" />;
}
