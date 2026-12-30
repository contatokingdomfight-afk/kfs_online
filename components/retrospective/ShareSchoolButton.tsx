"use client";

import { useRef, useState } from "react";
import { Share2 } from "lucide-react";
import { anton } from "./font";
import { shareRetroImage, type ShareImage } from "./share-image";

export function ShareSchoolButton({ image }: { image: ShareImage }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  async function share() {
    setState("busy");
    try {
      await shareRetroImage(image, getComputedStyle(ref.current!).getPropertyValue("--font-retro").trim() || "Impact");
      setState("idle");
    } catch (e) {
      console.error("[retrospetiva] partilhar escola:", e);
      setState("failed");
    }
  }
  return (
    <div ref={ref} className={anton.variable}>
      <button type="button" className="btn btn-primary" onClick={share} disabled={state === "busy"} style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44 }}>
        <Share2 size={18} aria-hidden />{state === "busy" ? "A preparar…" : "Imagem para o Instagram"}
      </button>
      {state === "failed" && <p role="alert" style={{ margin: "8px 0 0", fontSize: 14 }}>Não foi possível criar a imagem. Tenta de novo.</p>}
    </div>
  );
}
