"use client";

import { useState } from "react";
import { PixelFighter } from "@/components/fighter/PixelFighter";
import type { RetroRival } from "@/lib/retrospective/types";
import s from "./Retro.module.css";

/** Foto de perfil do rival; sem foto (ou se ela não carregar), o boneco do jogo. */
export function RivalPortrait({ rival }: { rival: RetroRival }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={s.portrait}>
      <div>
        {rival.photo && !broken
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={rival.photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
          : <PixelFighter look={rival.look} crop="head" relaxed title={rival.name} />}
      </div>
    </div>
  );
}
