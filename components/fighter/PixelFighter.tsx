import { useId } from "react";
import { AVATAR_CROPS, fighterDrawing, type AvatarCrop } from "@/lib/fighter/arena/vector/svg";
import { FIGHTER_GRID_W, FIGHTER_VIEW_H, type FighterLook } from "@/lib/fighter/pixel-fighter";
import { decodeEmblem } from "@/lib/fighter/catalog";

type Props = {
  look: FighterLook;
  /** Tamanho: o avatar ocupa 24 × 25 vezes este valor, em px. */
  scale?: number;
  title?: string;
  className?: string;
  /** Braços baixos (armário), para se verem a cara e o peito. */
  relaxed?: boolean;
  /** Só uma parte do corpo (miniaturas do armário). */
  crop?: AvatarCrop;
};

/** Avatar do lutador em SVG, com o mesmo boneco da Arena (sem estado: serve no servidor e no cliente). */
export function PixelFighter({ look, scale = 6, title, className, relaxed = false, crop = "full" }: Props) {
  const { shapes, clips, gradients } = fighterDrawing(look, relaxed);
  const view = AVATAR_CROPS[crop];
  const id = `f${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg
      width={FIGHTER_GRID_W * scale}
      height={FIGHTER_VIEW_H * scale}
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      role="img"
      aria-label={title ?? "Avatar do lutador"}
      className={className}
    >
      {clips.length + gradients.length > 0 && (
        <defs>
          {clips.map((c, i) => <clipPath key={i} id={`${id}c${i}`}><path d={c.d} transform={c.transform} /></clipPath>)}
          {gradients.map((g, i) => (
            <radialGradient key={i} id={`${id}g${i}`} gradientUnits="userSpaceOnUse" cx={g.cx} cy={g.cy} r={g.r}>
              {g.stops.map((s, j) => <stop key={j} offset={s.offset} stopColor={s.color} stopOpacity={s.opacity} />)}
            </radialGradient>
          ))}
        </defs>
      )}
      {shapes.map((s, i) => {
        const path = (
          <path
            key={i}
            d={s.d}
            transform={s.transform}
            opacity={s.opacity}
            fill={s.fill === undefined ? "none" : typeof s.fill === "number" ? `url(#${id}g${s.fill})` : s.fill}
            stroke={s.stroke}
            strokeWidth={s.width}
            strokeLinecap={s.cap}
            strokeLinejoin={s.join}
          />
        );
        return s.clip === undefined ? path : <g key={i} clipPath={`url(#${id}c${s.clip})`}>{path}</g>;
      })}
    </svg>
  );
}

/** Marca única do lutador: emblema 5×5 com o par de cores sorteado. */
export function FighterEmblem({ code, size = 40, className }: { code: number; size?: number; className?: string }) {
  const { grid, fg, bg } = decodeEmblem(code);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 7 7"
      shapeRendering="crispEdges"
      role="img"
      aria-label="Marca do lutador"
      className={className}
    >
      <rect x={0} y={0} width={7} height={7} fill={bg} />
      {grid.flatMap((row, y) =>
        row.map((on, x) => (on ? <rect key={`${x}-${y}`} x={x + 1} y={y + 1} width={1} height={1} fill={fg} /> : null))
      )}
    </svg>
  );
}
