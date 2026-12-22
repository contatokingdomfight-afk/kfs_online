// Gera DOCS/mockup-golpes.html com todos os golpes do boneco da Arena (npx tsx scripts/gerar-galeria-golpes.ts).
import { writeFileSync } from "node:fs";
import { drawSkeletonFighter, POSES, SK_W, SK_H } from "../lib/fighter/arena/skeleton";
import { cpuLook, modalityLook } from "../lib/fighter/arena/config";
import { STORY, storyFoeAsTier } from "../lib/fighter/arena/story";
import type { FighterLook } from "../lib/fighter/pixel-fighter";
import type { PoseName } from "../lib/fighter/arena/engine";

const YOU: FighterLook = { skin: "#d8a06a", hairStyle: "curto", hairColor: "#3f2a14", gloves: "#dc2626", shorts: "#1e3a8a", shortsTrim: "#fbbf24", headgear: null, aura: null, bandColors: ["#2563eb"], morph: { legs: false, arms: false, shoulders: false, height: 0 }, limbs: [] };
const groups: { title: string; look: FighterLook; moves: [string, PoseName[]][] }[] = [
  { title: "Muay Thai", look: YOU, moves: [
    ["Guarda", ["idle"]], ["Andar", ["walk"]], ["Defender", ["block"]], ["Jab", ["jabW", "jab"]], ["Direto", ["crossW", "cross"]],
    ["Chute de frente", ["kickFW", "kickF"]], ["Chute de trás", ["kickChamber", "kickMid"]], ["Cotovelada de perto", ["elbowW", "elbow"]],
    ["Agarrar: clinch", ["grip", "knee"]], ["Agarrar: queda", ["sweepW", "sweep"]], ["Salto", ["jump"]], ["Cotovelada voadora", ["jumpElbow"]],
    ["Joelhada voadora", ["jumpKnee"]], ["Chute voador", ["jumpKick"]],
    ["Especial: teep", ["teepW", "teep"]], ["Especial: low kick", ["kickChamber", "kickLow"]], ["Especial: high kick", ["kickChamber", "kickHigh"]],
    ["Especial: joelhada", ["kneeW", "knee"]], ["Levar um golpe", ["hit"]], ["Vitória", ["victory"]],
  ] },
  { title: "Boxe", look: modalityLook(YOU, "boxe"), moves: [
    ["Guarda", ["idle"]], ["Defender", ["block"]], ["Jab", ["jabW", "jab"]], ["Direto", ["crossW", "cross"]], ["Gancho", ["hookW", "hook"]], ["Uppercut", ["upperW", "upper"]],
    ["Levar um golpe", ["hit"]], ["Vitória", ["victory"]],
  ] },
  { title: "Jiu-Jitsu", look: modalityLook(YOU, "bjj"), moves: [
    ["Guarda", ["idle"]], ["Pegada", ["jabW", "grip"]], ["Empurrão", ["crossW", "cross"]], ["Queda", ["shootW", "shoot"]], ["Raspagem", ["sweepW", "sweep"]],
    ["Projeção", ["throwW", "throw"]], ["Finalização: chave", ["submit", "submitLeg"]], ["Finalização: estrangulamento", ["submitChoke"]], ["Levar um golpe", ["hit"]], ["Vitória", ["victory"]],
  ] },
];
const masters = STORY.map((ch) => { const f = ch.foes.find((x) => x.boss)!; let look: FighterLook = { ...cpuLook(storyFoeAsTier(f)), ...f.look }; if (ch.modality === "boxe") look = modalityLook(look, "boxe"); return { name: ch.master, look }; });

const palette: string[] = []; const idx = new Map<string, number>();
const enc = (look: FighterLook, pose: PoseName) => {
  const g = drawSkeletonFighter(look, POSES[pose]); let s = "";
  for (const row of g) for (const c of row) { if (!c) { s += "."; continue; } let i = idx.get(c); if (i == null) { i = palette.length; palette.push(c); idx.set(c, i); } s += String.fromCharCode(48 + i); }
  return s;
};
const data = {
  groups: groups.map((g) => ({ title: g.title, moves: g.moves.map(([label, ps]) => ({ label, frames: ps.map((p) => ({ pose: p, d: enc(g.look, p) })) })) })),
  masters: masters.map((m) => ({ name: m.name, frames: (["idle", "jab", "kickMid", "hit"] as PoseName[]).map((p) => ({ pose: p, d: enc(m.look, p) })) })),
  palette, W: SK_W, H: SK_H,
};
const html = `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Golpes · boneco novo</title>
<style>body{margin:0;background:#06080c;color:#f1f5f9;font:14px/1.45 system-ui,sans-serif;padding:24px 16px 60px}h1{font-size:22px;margin:0 0 4px}p.l{color:#94a3b8;margin:0 0 18px;max-width:960px}h2{font-size:17px;color:#eab308;margin:26px 0 10px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr));gap:10px;max-width:1400px}.cell{background:#141925;border:1px solid #2a3142;border-radius:12px;padding:8px;display:flex;flex-direction:column;align-items:center;gap:4px}
.cell span{font:700 10px ui-monospace,monospace;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;text-align:center}.fr{display:flex;flex-wrap:wrap;justify-content:center;gap:2px;background:linear-gradient(#1e1b4b,#0f172a);border-radius:8px}canvas{image-rendering:pixelated;display:block}
.anim{outline:1px dashed #334155;border-radius:8px}</style></head><body>
<h1>Os golpes do boneco novo</h1><p class="l">Cada golpe com a preparação e o golpe (à esquerda) e a animação a correr (à direita). Gerado a partir do mesmo código que o jogo usa. No fim, os mestres da história com os seus acessórios.</p>
<div id="out"></div>
<script>const D=${JSON.stringify(data)};
function cv(d,s){const c=document.createElement("canvas");c.width=D.W*s;c.height=D.H*s;const x=c.getContext("2d");for(let i=0;i<d.length;i++){const ch=d[i];if(ch===".")continue;x.fillStyle=D.palette[ch.charCodeAt(0)-48];x.fillRect((i%D.W)*s,Math.floor(i/D.W)*s,s,s);}return c;}
const out=document.getElementById("out");
for(const g of D.groups){const h=document.createElement("h2");h.textContent=g.title;out.appendChild(h);const grid=document.createElement("div");grid.className="grid";out.appendChild(grid);
 for(const m of g.moves){const cell=document.createElement("div");cell.className="cell";const fr=document.createElement("div");fr.className="fr";
  const imgs=m.frames.map(f=>cv(f.d,2));imgs.forEach(c=>fr.appendChild(c));
  if(m.frames.length>1){const a=document.createElement("canvas");a.width=D.W*2;a.height=D.H*2;a.className="anim";const ax=a.getContext("2d");const big=m.frames.map(f=>cv(f.d,2));let k=0;setInterval(()=>{ax.clearRect(0,0,a.width,a.height);ax.drawImage(big[k%big.length],0,0);k++;},450);fr.appendChild(a);}
  cell.appendChild(fr);const s=document.createElement("span");s.textContent=m.label;cell.appendChild(s);grid.appendChild(cell);}}
const h=document.createElement("h2");h.textContent="Mestres do Modo História";out.appendChild(h);const grid=document.createElement("div");grid.className="grid";out.appendChild(grid);
for(const m of D.masters){const cell=document.createElement("div");cell.className="cell";const fr=document.createElement("div");fr.className="fr";m.frames.forEach(f=>fr.appendChild(cv(f.d,1)));cell.appendChild(fr);const s=document.createElement("span");s.textContent=m.name;cell.appendChild(s);grid.appendChild(cell);}
</script></body></html>`;
writeFileSync("DOCS/mockup-golpes.html", html);
console.log("ok", palette.length, "cores");
