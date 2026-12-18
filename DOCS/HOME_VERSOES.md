# Versões da página inicial (topo / hero)

Registo das versões do topo da home, para podermos voltar atrás se a marca ou a oferta mudarem.
Os textos vivem em `lib/home-content.ts` (PT e EN) e o layout em `components/home/Hero.tsx`.

---

## v1 — «Treine com Propósito» (até dez/2026)

Marca: PM Team. Commit de referência: `b767c14c` (último antes da v2).

- Título: **Treine com Propósito. / Lute com Disciplina.**
  (EN: *Train with Purpose. / Fight with Discipline.*)
- Texto: «Transforme o seu corpo e mente através das artes marciais. Metodologia Kingdom — onde cada golpe tem significado.»
  (EN: *Transform your body and mind through martial arts. Kingdom methodology — where every strike has meaning.*)
- Botões: **Aula Experimental** (→ /aula-experimental) e **Login** (→ /sign-in).
- Fundo: vídeo de treino (`HeroBackgroundVideo`) com overlay escuro.
- Menu de cima: Modalidades, **Timer**, **Arbitragem**, Entrar.
- Modalidades anunciadas: Muay Thai, Boxe, Kickboxing, Jiu-Jitsu, MMA, Kids; páginas /boxe-sintra, /kickboxing-sintra, /mma-sintra.
- Título no Google: «PM Team | Treine com Propósito. Lute com Disciplina.»

## v2 — «Muay Thai e Jiu-Jitsu em Mem Martins» (desde dez/2026)

Origem: análise do site (dez/2026), versão para quem nunca treinou. Mockup: `DOCS/mockup-site-hero-janeiro.html`.

- Lema pequeno por cima: «Treine com Propósito. Lute com Disciplina.»
- Título: **Muay Thai e Jiu-Jitsu / em Mem Martins, Sintra** (2.ª linha a vermelho).
- Texto: primeira aula experimental gratuita, mesmo para quem nunca treinou; turmas iniciantes/avançados e Kids.
- Botões: **Marcar aula experimental gratuita** e **Ver planos** (→ #plans). Login fica só no menu.
- Prova social: ★★★★★ 5,0 · 38 avaliações no Google (ligação às avaliações).
- Faixa de campanha por baixo (`components/home/CampaignBand.tsx`), configurada em **Admin › Configurações › Campanhas da página inicial** (tabela `HomeCampaign`); uma de cada vez, troca sozinha pela data:
  - até 31/12/2026: **Natal no Jiu-Jitsu** — inscrição grátis; com a compra do kimono, a 1.ª mensalidade também (vagas limitadas) → marcação em Jiu-Jitsu.
  - 01/01–31/01/2027: **Os 10 primeiros ganham luvas de saco** (iniciantes de Muay Thai) → marcação em Muay Thai.
  - depois disso a faixa desaparece; campanhas novas criam-se no admin.
- Botão fixo de WhatsApp (936 832 300) nas páginas públicas.
- Menu de cima sem Timer/Arbitragem (ficam no rodapé). Boxe, Kickboxing e MMA retirados (páginas reencaminham para /modalidades).
- Marca no topo: Kingdom Fight School, por enquanto (transição de marca em curso).
