/**
 * Bot de testes: abre um browser real, entra na plataforma e percorre as funcionalidades.
 * Manual completo: DOCS/MANUAL_Testes_Bot.md
 *
 * Uso:
 *   npm run testar:bot                     → tudo, contra o servidor local (npm run dev)
 *   npm run testar:bot -- --ver            → igual, mas vês o browser a mexer-se
 *   npm run testar:bot -- --so aluno       → só uma parte: publico | aluno | professor | admin | cadastro
 *   npm run testar:bot -- --url https://o-teu-site.com   → contra o site no ar (sem o teste de cadastro)
 */
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const PARTES = {
  publico: "e2e/public-smoke.spec.ts",
  aluno: "e2e/bot-aluno-demo.spec.ts",
  professor: "e2e/bot-professor-demo.spec.ts",
  admin: "e2e/bot-admin.spec.ts",
  cadastro: "e2e/signup-onboarding.spec.ts",
};

const url = value("--url") ?? "http://localhost:3000";
const remoto = !/127\.0\.0\.1|localhost/.test(url);
const so = value("--so");
if (so && !PARTES[so]) {
  console.log(`Parte desconhecida «${so}». Opções: ${Object.keys(PARTES).join(", ")}`);
  process.exit(1);
}

// 1) O site responde?
process.stdout.write(`A verificar se ${url} está a responder… `);
try {
  const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(120_000) });
  console.log(`✓ (${res.status})`);
} catch {
  console.log("✗");
  console.log(
    remoto
      ? "\nO site não respondeu. Confirma o endereço."
      : "\nO servidor local não está a correr. Abre outro terminal, corre `npm run dev`, espera por «Ready» e volta a tentar."
  );
  process.exit(1);
}

// 2) Que testes correr
let files = so ? [PARTES[so]] : Object.values(PARTES);
if (remoto && !so) files = files.filter((f) => f !== PARTES.cadastro); // no site no ar não criamos contas
if (remoto && so === "cadastro") {
  console.log("O teste de cadastro cria e apaga uma conta temporária — corre-o só em local.");
  process.exit(1);
}

console.log(`\nA correr: ${files.map((f) => f.replace(/^e2e\/|\.spec\.ts$/g, "")).join(", ")}`);
console.log("Isto pode demorar 5–20 minutos (a 1.ª vez em local é mais lenta: o Next compila cada página).\n");

const cmd = ["npx", "playwright", "test", ...files, ...(flag("--ver") ? ["--headed"] : [])].join(" ");
const res = spawnSync(cmd, {
  shell: true,
  stdio: "inherit",
  env: { ...process.env, PLAYWRIGHT_BASE_URL: url },
});

console.log(
  res.status === 0
    ? "\nResultado: ✓ o bot não encontrou problemas."
    : "\nResultado: ✗ o bot encontrou problemas. Abre o relatório com `npx playwright show-report` (tem fotos e vídeo passo a passo de cada falha) e copia o resumo acima para o Claude."
);
process.exit(res.status ?? 1);
