import { drawFighter, FIGHTER_GRID_W, FIGHTER_VIEW_H, FIGHTER_VIEW_Y, type FighterLook } from "@/lib/fighter/pixel-fighter";
import { decodeEmblem } from "@/lib/fighter/catalog";

type Props = {
  look: FighterLook;
  /** Tamanho de cada pixel em px de ecrã. */
  scale?: number;
  title?: string;
  className?: string;
};

/** Lutador pixel em SVG (sem estado: serve no servidor e no cliente). */
export function PixelFighter({ look, scale = 6, title, className }: Props) {
  const rects = drawFighter(look);
  return (
    <svg
      width={FIGHTER_GRID_W * scale}
      height={FIGHTER_VIEW_H * scale}
      viewBox={`0 ${FIGHTER_VIEW_Y} ${FIGHTER_GRID_W} ${FIGHTER_VIEW_H}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={title ?? "Avatar do lutador"}
      className={className}
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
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
