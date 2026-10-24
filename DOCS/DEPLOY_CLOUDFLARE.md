# Deploy de teste no Cloudflare Workers (workers.dev)

Branch `exp/cloudflare-bundle-test`, pasta `kfs_online-cf`. A Vercel continua a ser a produção.
Este worker de teste usa a **mesma BD de produção** (Supabase) — tratar como produção.

## Estado
- Bundle: **7,45 MiB gzip** (limite do plano Workers Paid: 10 MiB). `npm run cf:size` mede de novo.
- Sentry no servidor desligado no build Cloudflare (stub em `lib/cloudflare/sentry-server-stub.ts`); no browser continua.
- Métricas da Vercel desligadas no Cloudflare.
- Crons em `cloudflare/worker.ts`, mas **desligados** em `wrangler.jsonc` (senão duplicavam lembretes, cobranças e suspensões com a Vercel).

## 1. Conta e plano (tu)
1. Criar conta em dash.cloudflare.com.
2. Workers & Pages → **Workers Paid (5 $/mês)** — o plano grátis tem limite de 3 MiB e 10 ms de CPU.
3. R2 → ativar (grátis até 10 GB) e criar o bucket **`kfs-online-cache`**.

## 2. Login no terminal (tu)
```bash
cd ../kfs_online-cf
npx wrangler login
```

## 3. Variáveis em falta
Há variáveis que só existem no painel da Vercel (VAPID, `NEXT_PUBLIC_SITE_URL`, emails de alerta, Revolut Business…).
Copiar do painel da Vercel (Settings → Environment Variables, Production) para:
- `.env` da pasta `kfs_online-cf` → as `NEXT_PUBLIC_*` (entram no build);
- `.env.cloudflare` → as secretas do servidor (`VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `REVOLUT_*`, `*_ALERT_*`, `STRIPE_DIGITAL_LIBRARY_ADDON_PRICE_ID`, …).

`.env.cloudflare` já foi criado com 15 chaves tiradas do `.env` local (está no `.gitignore`).

## 4. Primeiro deploy
```bash
npm run cf:build
npm run cf:deploy
npm run cf:secrets
```
O deploy mostra o URL: `https://kfs-online.<subdominio>.workers.dev`.
Depois:
- pôr esse URL em `NEXT_PUBLIC_SITE_URL` no `.env` e repetir `cf:build` + `cf:deploy`;
- Supabase → Authentication → URL Configuration → **Redirect URLs**: adicionar `https://kfs-online.<subdominio>.workers.dev/**` (login Google / reset de password).

## 5. O que testar
- Login (email + Google), logout, ficar logado após fechar o browser.
- Dashboard do aluno, check-in QR, Tribo (upload de fotos), loja.
- Admin: financeiro, gravar algo e confirmar que o ecrã atualiza (revalidação via R2).
- Fighter Card: `/t/f/<id>/image`.
- Notificação push (web-push) e "Pagar com Revolut" — os mais arriscados no runtime do Workers.
- Logs: `npx wrangler tail`.

## Passar a produção (mais tarde)
1. Ligar o repositório no Cloudflare (Workers Builds, Linux) com `DEPLOY_TARGET=cloudflare` e build `npm run cf:build`.
2. Domínio próprio no worker; atualizar Supabase Auth, webhooks Stripe/Revolut, Google OAuth, app Capacitor.
3. Ligar `triggers.crons` em `wrangler.jsonc` **e** apagar `vercel.json`/projeto Vercel no mesmo dia.
4. Sentry no servidor: avaliar `@sentry/cloudflare` se o bundle tiver margem.
