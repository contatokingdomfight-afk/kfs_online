# Backlog — Validação e observabilidade

Pontos já corrigidos cujo efeito ainda tem de ser confirmado em produção, e coisas a vigiar.

## 1. ✅ Supabase — Cached Egress acima da quota (resolvido)

**Estado em 2026-11-26:** resolvido.

- Plano Free: Cached Egress de **9,53 GB de 5 GB (191 %)** no ciclo de 15/10 a 15/11, com picos de cerca de 1 GB por dia. Período de tolerância até **23/11/2026**. Depois disso, os pedidos podem receber o código 402 (o projeto deixa de responder).
- **Causa:** as fotos da Tribo (cerca de 7 MB no total) eram servidas com cache de só 1 hora. Cada vez que um aluno abria o feed mais de uma hora depois, voltava a descarregar todas as fotos. Os registos de 24 h (10–11/11) só mostram uso normal (iPhone, Windows, Linux), sem robôs nem aparelhos em ciclo.
- **Correção:** em 24/10 (`b78abf4`), os novos uploads passaram a ser comprimidos e guardados com cache de 1 ano. Em 11/11 correu-se `scripts/storage/recomprimir-imagens.mjs --aplicar`, que pôs cache de 1 ano nas 40 imagens públicas antigas. Os originais estão em `scripts/storage/backup-2026-11-11/`.
- Todo o Storage tem cerca de 13 MB. O tamanho das imagens não é o problema; o problema era a cache.

**Resolvido:** o egress ficou dentro da quota no ciclo de 15/11 a 15/12. Não foi preciso passar para o Supabase Pro.

**Dica:** o painel de Logs mostra o projeto escolhido no topo. A organização «aquilainstitutegeral-maker» (`pwettlxz…`) é outro projeto, com uma quota separada.

## 2. Supabase — Log Ingestion (104 %)

- 1,04 GB de 1 GB. Segundo o painel, só começa a ser cobrado no início de 2027. Vigiar.
- ✅ 2026-11-19: o `AuthSessionKeepAlive` só está montado uma vez (`app/layout.tsx`); o que duplicava pedidos era o `getUser()` feito a cada regresso ao ecrã (visibilitychange + pageshow + focus + segundo passe). Removido quando o JWT ainda é válido. Falta confirmar no painel que o Log Ingestion baixa no ciclo seguinte; o resto vem do middleware (um `getUser` por pedido).
- **Apagar logs não resolve:** a quota conta o volume *recebido* pela plataforma (API, auth), não o que fica guardado; esses logs não estão na nossa BD (não há tabela para limpar) e o Supabase expira-os sozinho. A única tabela parecida é `StripeWebhookEvent` (minúscula). O que ajuda é gerar menos logs.
- [ ] No próximo ciclo (a partir de 15/12), ver no painel se o Log Ingestion baixou depois da correção do `KeepAlive` (2026-11-19).
- ✅ 2026-11-19 (a9ecab6): `getCurrentDbUser` (Server Components) usa `getClaims()` (`lib/auth/get-auth-user.ts`), que verifica o JWT localmente em vez de chamar `/auth/v1/user`; o middleware continua a validar a sessão com `getUser()`. **Confirmado no painel (Settings → JWT Keys): a chave atual é ECC (P-256), assimétrica**, por isso a verificação é mesmo local. Resta uma chave «Previous» HS256 (só valida tokens antigos, já expirados). **Não revogar** sem confirmar que as chaves legacy `anon`/`service_role` já foram substituídas pelas novas chaves de API.
- [ ] Confirmar o efeito no painel: Log Ingestion do próximo ciclo (a partir de 15/12) abaixo de 1 GB.
- [ ] Se continuar acima de 1 GB: reduzir pedidos do middleware (um `getUser` por pedido), p. ex. não validar a sessão em rotas públicas/estáticas. Só vale a pena se vier a ser cobrado (a partir de 2027).
- (Hipótese original) Uma fonte possível: o `AuthSessionKeepAlive` chama `/auth/v1/user` a cada minuto e **aos pares** num iPhone. Ver se o componente está montado duas vezes.

## 3. ✅ Vercel — Fluid Active CPU (resolvido)

- Em 24/10 e 11/11 o CPU passou o limite do plano Hobby (a página «/» era a maior parte).
- Correções: `start_url` da app para `/dashboard` (`76b6053`); layout raiz sem leitura de cookies; `/`, `/en` e `/sign-in` estáticas.
- **Desde 2026-11-18 estamos no Vercel Pro.** A migração para a Cloudflare ficou opcional (ver `BACKLOG_Migracao_Cloudflare.md`).
- Se o CPU voltar a subir: ver o separador Middleware e as páginas `force-dynamic`.
