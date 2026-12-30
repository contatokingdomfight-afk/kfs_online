/**
 * Batida original da retrospetiva, feita em código (sem ficheiros nem direitos de autor):
 * tambores graves a meio tempo, palmas, um motivo em lá menor e um sino de ringue a abrir.
 * Vai enchendo de cartão para cartão. Só arranca depois de um gesto de quem está a ver.
 */
const BPM = 100;
export const STEP = 60 / BPM / 4;
const LOOKAHEAD = 0.25;

/** Fundamental de cada compasso: lá, lá, fá, sol. */
const ROOTS = [55, 55, 43.65, 49];
const KICK = [0, 6, 10], CLAP = [8], TOM = [0, 3, 12, 14, 15];
/** Motivo em meios-tons acima da fundamental (null = silêncio). */
const MOTIF: (number | null)[] = [24, null, null, 27, null, null, 31, null, 29, null, null, 27, null, null, 24, null];

const semis = (hz: number, n: number) => hz * 2 ** (n / 12);

/** Os instrumentos, sobre qualquer contexto de áudio (também o usado para medir sem altifalantes). */
export class BeatKit {
  readonly out: GainNode;
  private noise: AudioBuffer;

  constructor(readonly ctx: BaseAudioContext) {
    this.out = ctx.createGain();
    this.out.gain.value = 0.8;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -16; glue.ratio.value = 5; glue.attack.value = 0.004; glue.release.value = 0.18;
    const ceiling = ctx.createGain();
    ceiling.gain.value = 0.76;
    this.out.connect(glue).connect(ceiling).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Volume que ataca depressa e cai até ao silêncio. */
  private env(t: number, peak: number, attack: number, length: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    g.connect(this.out);
    return g;
  }

  private tone(type: OscillatorType, from: number, to: number, slide: number, t: number, length: number, dest: AudioNode) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + slide);
    o.connect(dest);
    o.start(t); o.stop(t + length + 0.02);
  }

  private hiss(type: BiquadFilterType, hz: number, q: number, t: number, length: number, dest: AudioNode): BiquadFilterNode {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    s.buffer = this.noise; s.loop = true;
    f.type = type; f.frequency.setValueAtTime(hz, t); f.Q.value = q;
    s.connect(f).connect(dest);
    s.start(t, Math.random() * 0.5); s.stop(t + length + 0.02);
    return f;
  }

  kick(t: number, v = 1) {
    this.tone("sine", 150, 44, 0.09, t, 0.42, this.env(t, 0.95 * v, 0.003, 0.42));
    this.hiss("lowpass", 1800, 0.7, t, 0.03, this.env(t, 0.25 * v, 0.001, 0.03));
  }
  tom(t: number, v = 1) {
    this.tone("sine", 118, 62, 0.16, t, 0.5, this.env(t, 0.5 * v, 0.004, 0.5));
    this.hiss("lowpass", 700, 0.8, t, 0.09, this.env(t, 0.3 * v, 0.002, 0.09));
  }
  clap(t: number, v = 1) {
    for (const d of [0, 0.012, 0.026]) this.hiss("bandpass", 1500, 1.1, t + d, 0.05, this.env(t + d, 0.42 * v, 0.001, 0.05));
    this.hiss("bandpass", 1300, 0.7, t + 0.03, 0.26, this.env(t + 0.03, 0.34 * v, 0.002, 0.26));
  }
  hat(t: number, v = 1) { this.hiss("highpass", 8000, 0.7, t, 0.05, this.env(t, 0.13 * v, 0.001, 0.05)); }
  /** Baixo com um harmónico por cima, para se ouvir nas colunas do telemóvel. */
  bass(t: number, hz: number, length: number) {
    this.tone("sine", hz, hz, 0, t, length, this.env(t, 0.5, 0.015, length));
    this.tone("triangle", hz * 2, hz * 2, 0, t, length, this.env(t, 0.2, 0.015, length));
  }
  pad(t: number, hz: number, length: number, v = 1) {
    const f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = "lowpass"; f.Q.value = 0.8;
    f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(900, t + length / 2); f.frequency.linearRampToValueAtTime(320, t + length);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.075 * v, t + 0.5); g.gain.setValueAtTime(0.075 * v, t + length - 0.4); g.gain.linearRampToValueAtTime(0.0001, t + length);
    f.connect(g).connect(this.out);
    for (const n of [12, 19, 24]) for (const det of [-0.07, 0.07]) this.tone("sawtooth", semis(hz, n + det), semis(hz, n + det), 0, t, length, f);
  }
  pluck(t: number, hz: number, v = 1) {
    this.tone("triangle", hz, hz, 0, t, 0.4, this.env(t, 0.17 * v, 0.004, 0.4));
    this.tone("square", hz, hz, 0, t, 0.14, this.env(t, 0.035 * v, 0.003, 0.14));
    // Eco, uma colcheia com ponto depois.
    this.tone("triangle", hz, hz, 0, t + STEP * 3, 0.32, this.env(t + STEP * 3, 0.06 * v, 0.004, 0.32));
  }
  bell(t: number, v = 1) {
    for (const [r, g, l] of [[1, 0.3, 2.2], [2.76, 0.16, 1.4], [5.4, 0.09, 0.8], [1.51, 0.12, 1.7]]) this.tone("sine", 660 * r, 660 * r, 0, t, l, this.env(t, g * v, 0.002, l));
  }
  /** O «murro» quando o número ou o título aterra. */
  impact(t: number, v = 1) {
    this.tone("sine", 120, 34, 0.3, t, 0.9, this.env(t, 0.85 * v, 0.003, 0.9));
    this.hiss("lowpass", 2600, 0.6, t, 0.22, this.env(t, 0.42 * v, 0.001, 0.22));
  }
  whoosh(t: number) {
    const f = this.hiss("bandpass", 350, 1.4, t, 0.4, this.env(t, 0.24, 0.2, 0.4));
    f.frequency.exponentialRampToValueAtTime(3600, t + 0.3);
  }
  crash(t: number, v = 1) { this.hiss("highpass", 4200, 0.4, t, 1.8, this.env(t, 0.26 * v, 0.003, 1.8)); }

  /** Um passo (semicolcheia) da batida. `level`: 0 = capa … 4 = tudo. */
  step(n: number, t: number, level: number) {
    const s = n % 16, bar = Math.floor(n / 16), root = ROOTS[bar % 4];
    if (s === 0) this.pad(t, root, STEP * 16, level === 0 ? 1.3 : 1);
    if (TOM.includes(s)) this.tom(t, s === 0 ? 1 : 0.65);
    if (level >= 1) {
      if (KICK.includes(s)) { this.kick(t); this.bass(t, root, s === 0 ? STEP * 5 : STEP * 3.5); }
      if (CLAP.includes(s)) this.clap(t);
    }
    if (level >= 2) {
      if (s % 2 === 0) this.hat(t, s % 4 === 0 ? 1 : 0.6);
      if (s === 15 && bar % 2 === 1) { this.hat(t, 0.7); this.hat(t + STEP / 2, 0.8); }
    }
    const note = MOTIF[s];
    if (level >= 3 && note !== null && (level >= 4 || bar % 2 === 0)) this.pluck(t, semis(root, note), level >= 4 ? 1.1 : 0.9);
  }
}

/** A batida a tocar: agenda os passos com antecedência e responde aos cartões. */
export class RetroBeat {
  private ctx: AudioContext;
  private kit: BeatKit;
  private timer: ReturnType<typeof setInterval>;
  private next: number;
  private n = 0;
  private level = 0;
  private closed = false;

  constructor() {
    // iPhone: quem ligou o som quer ouvi-lo mesmo com o interruptor de silêncio (como num vídeo).
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "playback";
    } catch { /* opcional */ }
    this.ctx = new AudioContext();
    this.kit = new BeatKit(this.ctx);
    this.next = this.ctx.currentTime + 0.12;
    this.kit.bell(this.next);
    this.timer = setInterval(() => this.fill(), 60);
    this.fill();
  }

  private fill() {
    if (this.closed || this.ctx.state !== "running") return;
    // Depois de um atraso (separador adormecido) retoma no tempo, sem despejar tudo de uma vez.
    if (this.next < this.ctx.currentTime - 0.05) this.next = this.ctx.currentTime + 0.05;
    while (this.next < this.ctx.currentTime + LOOKAHEAD) { this.kit.step(this.n++, this.next, this.level); this.next += STEP; }
  }

  /** Chegou um cartão: passa o vento, cai o murro com o título e a batida enche. */
  card(index: number, last: number, moved: boolean) {
    this.level = index === last && last > 0 ? 4 : Math.min(3, index);
    if (this.closed || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    if (moved) this.kit.whoosh(t);
    this.kit.impact(t + 0.45, index === last ? 1.1 : 0.8);
    if (index === last && last > 0) { this.kit.crash(t + 0.45); this.kit.bell(t + 0.45, 0.8); }
  }

  play(on: boolean) {
    if (this.closed) return;
    void (on ? this.ctx.resume() : this.ctx.suspend()).catch(() => {});
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    const g = this.kit.out.gain, t = this.ctx.currentTime;
    g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.25);
    setTimeout(() => void this.ctx.close().catch(() => {}), 320);
  }
}
