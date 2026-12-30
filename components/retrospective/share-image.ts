/** Imagem 1080×1920 para as histórias do Instagram ou para o WhatsApp, desenhada no telemóvel (nada vai para o servidor). */
export type ShareImage = { title: string; subtitle: string; stats: { value: string; label: string }[]; fileName: string };

const W = 1080, H = 1920;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, fail) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => fail(new Error("imagem")); im.src = src; });
}

function octagon(c: CanvasRenderingContext2D, inset: number, cut: number) {
  const a = inset, r = W - inset, b = H - inset;
  c.beginPath();
  c.moveTo(a + cut, a); c.lineTo(r - cut, a); c.lineTo(r, a + cut); c.lineTo(r, b - cut); c.lineTo(r - cut, b); c.lineTo(a + cut, b); c.lineTo(a, b - cut); c.lineTo(a, a + cut);
  c.closePath();
}

async function draw(d: ShareImage, display: string): Promise<Blob> {
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d");
  if (!c) throw new Error("canvas");
  const [logo] = await Promise.all([loadImage("/retrospetiva/logo.webp"), document.fonts.load(`100px ${display}`).catch(() => [])]);

  c.fillStyle = "#0a0a0c"; c.fillRect(0, 0, W, H);
  const metal = c.createLinearGradient(0, 0, W, H);
  ([[0, "#ffffff"], [0.22, "#7c8189"], [0.4, "#e8eaec"], [0.62, "#5f646c"], [0.82, "#cfd2d7"], [1, "#767b83"]] as [number, string][]).forEach(([o, s]) => metal.addColorStop(o, s));
  octagon(c, 54, 96); c.fillStyle = metal; c.fill();
  const red = c.createRadialGradient(W / 2, 540, 0, W / 2, 540, 1150);
  red.addColorStop(0, "#c4141f"); red.addColorStop(0.6, "#4d070d"); red.addColorStop(1, "#120506");
  octagon(c, 72, 90); c.fillStyle = red; c.fill();

  c.save(); c.shadowColor = "rgba(0,0,0,.6)"; c.shadowBlur = 60; c.shadowOffsetY = 30;
  c.drawImage(logo, (W - 640) / 2, 150, 640, 640); c.restore();

  c.textAlign = "center"; c.textBaseline = "alphabetic";
  const steel = (text: string, x: number, y: number, size: number, max: number) => {
    const t = text.toUpperCase();
    c.font = `${size}px ${display}`;
    const s = Math.min(size, (size * max) / c.measureText(t).width);
    c.font = `${s}px ${display}`;
    const g = c.createLinearGradient(0, y - s * 0.95, 0, y);
    ([[0, "#ffffff"], [0.3, "#c3c7cd"], [0.5, "#80858d"], [0.57, "#f5f6f7"], [0.8, "#a9adb4"], [1, "#6b7078"]] as [number, string][]).forEach(([o, k]) => g.addColorStop(o, k));
    c.fillStyle = "#6d0a12"; c.fillText(t, x, y + Math.max(4, s * 0.03));
    // Em letras pequenas o metal perde leitura.
    c.fillStyle = s < 80 ? "#ffffff" : g; c.fillText(t, x, y);
  };
  const plain = (text: string, x: number, y: number, size: number) => { c.font = `600 ${size}px Inter, system-ui, sans-serif`; c.fillStyle = "#ffffff"; c.fillText(text, x, y, 440); };

  steel(d.title, W / 2, 1060, 250, 830);
  c.font = "600 48px Inter, system-ui, sans-serif"; c.fillStyle = "#ffffff"; c.fillText(d.subtitle, W / 2, 1150);
  d.stats.slice(0, 4).forEach((s, i) => {
    const x = W / 2 + (i % 2 ? 215 : -215), y = 1390 + Math.floor(i / 2) * 240;
    steel(s.value, x, y, 130, 390);
    plain(s.label, x, y + 58, 40);
  });
  return new Promise((ok, fail) => cv.toBlob((b) => (b ? ok(b) : fail(new Error("png"))), "image/png"));
}

/** Abre a partilha do telemóvel; sem ela, descarrega a imagem. */
export async function shareRetroImage(d: ShareImage, display: string): Promise<void> {
  const blob = await draw(d, display);
  const file = new File([blob], d.fileName, { type: "image/png" });
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e instanceof Error && e.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = d.fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
