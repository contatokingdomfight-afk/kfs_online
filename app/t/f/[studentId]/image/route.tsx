import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getFighterCardData } from "@/lib/fighter-card";
import {
  buildFighterCardElement,
  FIGHTER_CARD_WIDTH,
  FIGHTER_CARD_HEIGHT,
  DISPLAY_FONT_FAMILY,
} from "@/lib/fighter-card-image";
import { getPublicOrigin } from "@/lib/site-public-url";

export const revalidate = 3600;

// Lida uma vez por instância de servidor a partir dos estáticos do próprio site (`/fonts/…`).
// Não usa `fs`: no Cloudflare Workers não há sistema de ficheiros. Não é uma Google Font
// remota, por isso não reintroduz a falha silenciosa que o avatar remoto já causava.
let displayFontPromise: Promise<{ name: string; data: ArrayBuffer; weight: 400; style: "normal" }> | null = null;
function loadDisplayFont(requestUrl: string) {
  if (!displayFontPromise) {
    displayFontPromise = fetch(new URL("/fonts/BebasNeue-Regular.ttf", requestUrl))
      .then((res) => {
        if (!res.ok) throw new Error(`font ${res.status}`);
        return res.arrayBuffer();
      })
      .then((data) => ({
        name: DISPLAY_FONT_FAMILY,
        data,
        weight: 400 as const,
        style: "normal" as const,
      }))
      .catch((err) => {
        displayFontPromise = null;
        throw err;
      });
  }
  return displayFontPromise;
}

function hostOnly(origin: string): string {
  return origin.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function fallbackImage() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#0a0a0a",
        color: "#ffffff",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", fontSize: 40, fontWeight: 800, color: "#c1121f", letterSpacing: 3 }}>
        KINGDOM FIGHT SCHOOL
      </div>
      <div style={{ display: "flex", fontSize: 28, color: "#c9c9c9", marginTop: 24 }}>
        Este Fighter Card não está disponível.
      </div>
    </div>
  );
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  const ctaHost = hostOnly(getPublicOrigin());

  const admin = getAdminClientOrNull();
  if (!admin.client) {
    return new ImageResponse(fallbackImage(), { width: FIGHTER_CARD_WIDTH, height: FIGHTER_CARD_HEIGHT });
  }

  const result = await getFighterCardData(admin.client, studentId);
  if (!result.ok) {
    return new ImageResponse(fallbackImage(), { width: FIGHTER_CARD_WIDTH, height: FIGHTER_CARD_HEIGHT });
  }

  const fonts = await loadDisplayFont(request.url)
    .then((font) => [font])
    .catch(() => []);

  try {
    return new ImageResponse(buildFighterCardElement(result.data, ctaHost), {
      width: FIGHTER_CARD_WIDTH,
      height: FIGHTER_CARD_HEIGHT,
      fonts,
    });
  } catch {
    // Fonte comum de falha: avatarUrl (foto do Google/Storage) inacessível ao renderizador
    // do next/og — em vez de deixar a rota rebentar (imagem em falta na partilha), tenta
    // de novo sem foto (cai nas iniciais) antes de desistir de vez.
    try {
      return new ImageResponse(buildFighterCardElement({ ...result.data, avatarUrl: null }, ctaHost), {
        width: FIGHTER_CARD_WIDTH,
        height: FIGHTER_CARD_HEIGHT,
        fonts,
      });
    } catch {
      return new ImageResponse(fallbackImage(), { width: FIGHTER_CARD_WIDTH, height: FIGHTER_CARD_HEIGHT });
    }
  }
}
