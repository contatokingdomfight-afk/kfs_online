/** Repetição do KO: últimos ~3 s do combate (15 imagens/s), guardados numa roda de canvases. */
export const REPLAY_FPS = 15;
export const REPLAY_FRAMES = 45;
/** Boneco em vetor: imagens um pouco maiores (o canvas do jogo tem o dobro da resolução). */
export const REPLAY_VECTOR = 4 / 3;
export type Replay = { frames: HTMLCanvasElement[]; next: number; count: number; frozen: boolean; lastAt: number };
export const newReplay = (): Replay => ({ frames: [], next: 0, count: 0, frozen: false, lastAt: 0 });

/** Guarda mais uma imagem (`paint` desenha-a), se já passou tempo suficiente. */
export function recordFrame(rp: Replay, now: number, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  if (rp.frozen || now - rp.lastAt < 1000 / REPLAY_FPS) return;
  rp.lastAt = now;
  let fr = rp.frames[rp.next];
  if (!fr) { fr = document.createElement("canvas"); fr.width = w; fr.height = h; rp.frames[rp.next] = fr; }
  paint(fr.getContext("2d")!);
  rp.next = (rp.next + 1) % REPLAY_FRAMES; rp.count++;
}
