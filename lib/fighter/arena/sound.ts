/**
 * Som da Arena gerado no browser (Web Audio), sem ficheiros: efeitos dos golpes, sino, KO,
 * fanfarra de vitória, música de derrota e uma música chiptune em loop.
 * Só arranca depois de um toque/clique (regra dos browsers para áudio).
 */
import type { SfxName } from "./engine";

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12); // número MIDI → Hz

export class ArenaAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxGain!: GainNode;
  private musicGain!: GainNode;
  private noise!: AudioBuffer;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private nextNoteTime = 0;
  private step = 0;
  muted = false;

  /** Cria o contexto (chamar dentro de um clique/toque). */
  start() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.7; this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.16; this.musicGain.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    void this.ctx.resume().catch(() => {});
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.02);
  }

  dispose() {
    this.stopMusic();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  // ------------------------------------------------------------ blocos de som

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number, out?: AudioNode) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out ?? this.sfxGain); o.start(t); o.stop(t + dur + 0.02);
  }

  private hiss(dur: number, vol: number, filter: BiquadFilterType, freq: number, at = 0, sweepTo?: number, out?: AudioNode) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = filter; f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(out ?? this.sfxGain); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }

  private bell(at = 0) {
    this.tone(1046, 1.4, "sine", 0.35, at); this.tone(1568, 1.0, "sine", 0.18, at); this.tone(2637, 0.5, "sine", 0.08, at);
  }

  /** Efeitos pedidos pelo motor do jogo. */
  sfx(name: SfxName) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case "whoosh": this.hiss(0.12, 0.25, "bandpass", 900, 0, 2600); break;
      case "special": this.hiss(0.22, 0.4, "bandpass", 500, 0, 3500); this.tone(220, 0.25, "sawtooth", 0.12, 0, 880); break;
      case "hit": this.hiss(0.08, 0.6, "lowpass", 1800); this.tone(160, 0.12, "sine", 0.6, 0, 60); break;
      case "heavy": this.hiss(0.14, 0.8, "lowpass", 1200); this.tone(110, 0.22, "sine", 0.9, 0, 40); this.tone(70, 0.25, "triangle", 0.4, 0.02, 35); break;
      case "block": this.tone(1300, 0.05, "square", 0.15); this.hiss(0.05, 0.3, "highpass", 2500); break;
      case "bell": this.bell(); break;
      case "crack": this.tone(2400, 0.03, "square", 0.3); this.hiss(0.05, 0.9, "highpass", 3000); this.tone(1800, 0.04, "square", 0.2, 0.05); this.tone(90, 0.3, "sine", 0.7, 0.02, 40); break;
      case "ko": this.tone(90, 0.5, "sine", 0.9, 0, 30); this.bell(0.15); this.bell(0.5); this.bell(0.85); break;
      case "win": {
        this.stopMusic();
        const notes = [72, 76, 79, 84, 79, 84];
        notes.forEach((n, i) => this.tone(NOTE(n), i === notes.length - 1 ? 0.9 : 0.16, "square", 0.18, i * 0.14));
        [72, 76, 79].forEach((n) => this.tone(NOTE(n), 1.0, "triangle", 0.12, notes.length * 0.14));
        break;
      }
      case "lose": {
        this.stopMusic();
        [67, 66, 65, 64].forEach((n, i) => this.tone(NOTE(n), i === 3 ? 1.1 : 0.4, "triangle", 0.22, i * 0.42, i === 3 ? NOTE(62) : undefined));
        break;
      }
    }
  }

  // ------------------------------------------------------------ música (chiptune em loop)

  /** 16 passos por compasso, 4 compassos: baixo, arpejo e chimbal. */
  private static BASS = [45, 45, 57, 45, 45, 57, 45, 48, 41, 41, 53, 41, 43, 43, 55, 47];
  private static CHORDS = [[57, 60, 64], [57, 60, 64], [53, 57, 60], [55, 59, 62]];

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const spb = 60 / 144 / 2; // colcheias a 144 bpm
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.step = 0;
    this.musicTimer = setInterval(() => {
      const ctx = this.ctx;
      if (!ctx) return;
      while (this.nextNoteTime < ctx.currentTime + 0.2) {
        const at = this.nextNoteTime - ctx.currentTime;
        const bar = Math.floor(this.step / 16) % 4;
        const s = this.step % 16;
        const bass = ArenaAudio.BASS[(bar * 4 + Math.floor(s / 4)) % 16];
        if (s % 2 === 0) this.tone(NOTE(bass - 12), spb * 1.6, "square", 0.32, at, undefined, this.musicGain);
        const chord = ArenaAudio.CHORDS[bar];
        this.tone(NOTE(chord[s % 3] + 12), spb * 0.9, "square", 0.12, at, undefined, this.musicGain);
        if (s % 4 === 2) this.hiss(0.04, 0.25, "highpass", 6000, at, undefined, this.musicGain);
        if (s % 8 === 0) this.tone(120, 0.12, "sine", 0.5, at, 45, this.musicGain);
        this.nextNoteTime += spb;
        this.step++;
      }
    }, 50);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}
