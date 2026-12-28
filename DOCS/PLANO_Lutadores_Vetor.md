# Plano: lutadores em vetor no Fighter e no Modo História

2026-12-28 · **Fases 1 a 5 feitas** (5 em `dev`, por testar e publicar). Os alunos só veem depois de publicado. Base: [mockup H](mockup-bonecos-h-vetor.html).

## Em resumo

- **Mantemos o motor da Arena** (`engine.ts`) e trocamos o **desenho** dos lutadores. O motor já tem distância, salto, clinch, especiais, rounds, sons e ligação aos pontos. O do mockup teria de refazer tudo isso.
- Do mockup trazemos três coisas: o boneco e as animações, os golpes novos e as **defesas no tempo certo**.
- **Começa no Modo História**, que só os admins veem. Os alunos não notam nada até decidires abrir.
- **Não é precisa migração** da base de dados.

## O que fica igual

- Pontos de Arena, limite de 10 combates por dia, torneio, Reinos, escada da CPU e Desafios.
- Combate à melhor de 3 rounds de 45 s. A pontuação 10-9 do mockup **não entra**: o servidor só aceita resultados com 2 rounds ganhos.
- Capítulos, falas, mestres, cenários e desafios na escola.
- Armário, traços do coach, Marca e livro de técnicas: as regras não mudam.

## O que muda no Fighter

### 1. O boneco

O jogo já descreve cada lutador com um «aspeto» (`FighterLook`). O boneco novo lê esse mesmo aspeto, por isso cada aluno mantém o que escolheu.

| Aspeto atual | No boneco novo | Estado no mockup |
|---|---|---|
| Pele, luvas, calções | Cores diretas | Feito |
| Cabelo (6 estilos) | Curto, careca, moicano, rabo-de-cavalo | Faltam **rapado** e **afro** |
| Faixa e mongkol | Desenho na cabeça | **Falta** |
| Braçadeira do grau real | Fita no braço com as cores do grau | **Falta** (só há uma cor) |
| Aura | Brilho à volta do corpo | **Falta** |
| Traços: pernas, braços, ombros, altura | Grossura e tamanho por zona | Parcial (só o corpo todo) |
| Boxe: camisola | Tronco vestido | **Falta** |
| Jiu-Jitsu: kimono e faixa | Roupa completa | **Falta** |

O avatar em `/dashboard/fighter`, no coach, na página inicial e nos cartões da Arena continua em pixel até à fase 5. Depois troca-se num só componente (`PixelFighter`).

### 2. Os golpes, sem encher o ecrã de botões

O mockup tem uma tecla por golpe, o que não cabe no telemóvel. Ficam os **botões atuais**, e o golpe depende da distância e da direção:

| Botão (Muay Thai) | Normal | Colado | Com direção |
|---|---|---|---|
| JAB | Jab | Cotovelada | Para trás: giratório de braço |
| DIRETO | Direto | Cotovelada ascendente | Para trás: cotovelada giratória |
| FRENTE | Teep | Joelhada | Para trás: giratório ao corpo |
| TRÁS | Médio | Low kick | Para a frente: alto · para trás: giratório à cabeça |
| AGARRAR | Clinch | Clinch | Para a frente: rasteira |
| ⚡ | Técnica de assinatura | igual | igual |

- **Atenção:** o AGARRAR hoje sorteia entre clinch e queda. Passa a ser o jogador a escolher.
- No ar mantêm-se a joelhada, a cotovelada e o chute voadores. No mockup só existe a joelhada, faltam as outras duas.
- **Boxe:** jab, direto, gancho e uppercut já têm animação. No mockup chamam-se «Cruzado» (gancho) e «Gancho» (uppercut); ficam os nomes do jogo.
- **Jiu-Jitsu:** só há queda e rasteira. Faltam pegada, raspagem, projeção e finalizações. A História não usa Jiu-Jitsu, por isso fica para a fase 4.

### 3. As defesas

Hoje só há «segurar o bloqueio». Passa a haver:

| Ação | Resultado |
|---|---|
| Segurar DEFENDER | Bloqueio, como hoje |
| Tocar em DEFENDER mesmo antes do golpe | **Defesa perfeita**: sem dano e abre contra-ataque |
| DEFENDER + trás | Esquiva para trás |
| DEFENDER + frente | Esquiva por baixo (socos e chutes altos) |
| Tempo certo contra um low kick | Defesa com a canela, automática |
| AGARRAR no tempo certo contra um chute médio | Agarra a perna e derruba |

O contra-ataque já estava aprovado no `BACKLOG_Arena.md`.

### 4. Atributos e livro de técnicas

- Os atributos mantêm o efeito atual. Só o **Tático** ganha mais um: uma janela um pouco maior para a defesa perfeita.
- Os golpes novos herdam o nível do botão (JAB em prata → cotovelada em prata). Não há cartas novas.
- Se um dia houver, entram **no fim da lista**. O nível é calculado pela ordem das cartas, por isso metê-las a meio tirava níveis a alunos que já os têm.

## O que muda no Modo História

### 1. Cada mestre luta à sua maneira

Os lutadores já têm reação, defesa, agressividade e gosto por chutes. Juntamos **golpes preferidos** e um **ponto fraco**, como os rivais do mockup. O ponto fraco é o que o aluno descobre para ganhar.

| Mestre | Golpes que o marcam | Ponto fraco (proposta) |
|---|---|---|
| O Velho Guarda | Jab, direto, teep | Lento a voltar à guarda |
| Kaito (boxe) | Ganchos, contra o teu jab | Uppercut |
| Raiden (boxe) | Combinações rápidas | Cansa-se depressa |
| Mei Lin | Clinch, joelhadas, cotovelos | Teep: não a deixes colar |
| Somchai | Teep, médio, alto | Agarrar a perna |
| Tetsuo | Espera e responde com gancho | Low kick |
| Xogum Sem Rosto | Todos; giratórios na fúria | Falha depois de um giratório |
| Goro | Joelhos, cotovelos, clinch | Defende mal: contra-ataques |
| Ryu | As oito armas | Nenhum: só defesa perfeita |

Os outros lutadores de cada capítulo usam uma versão mais simples do estilo do mestre.

### 2. Visual dos mestres

Faltam desenhar os acessórios: chapéu, máscara, ombreira, capa, avental, carrapito, cabelo comprido, arco e faixa à cintura. Só a barba existe. Falta também um **corpo feminino** para a Mei Lin e a Irmã Dao.

### 3. O resto

- **Aprender a defender:** no Prólogo, o Velho Guarda ensina a defesa perfeita e o contra-ataque em duas falas curtas.
- **Fúria no segundo round:** mantém-se, com aura e golpes giratórios.
- **Cenários:** os 9 são em pixel e os lutadores passam a ser lisos. Vejo primeiro como fica a mistura, com o fundo mais escuro e desfocado. Redesenhá-los seria outro trabalho.

## Fases

| Fase | O que entra | Quem vê |
|---|---|---|
| **1. Boneco no jogo** ✅ | Desenho vetor ligado ao motor, com as regras de hoje. Cabelos, grau, aura e roupa de boxe | Admins, na História |
| **2. Golpes e defesas** ✅ | Tabela de golpes, defesa perfeita, esquivas, contra-ataque | Admins, na História |
| **3. Mestres** ✅ | Estilos, pontos fracos, acessórios, corpo feminino, lição do Prólogo | Admins, na História |
| **4. Resto da Arena** ✅ | CPU, Desafios, Reinos, treino e Jiu-Jitsu | Admins |
| **5. Abrir** ✅ | Avatar novo no perfil e abertura aos alunos | Todos, quando decidires |

Cada fase acaba com teu teste, `npm run verificar` e o teu OK antes do push.

## Notas técnicas

- **Novos ficheiros:** `lib/fighter/arena/vector/` (esqueleto, poses, desenho). O mockup não se copia tal como está, passa para TypeScript.
- **`ArenaGame.tsx`:** novo tipo de boneco `"vetor"`, ligado só com `newSprites && story`. O desenho atual da História fica guardado até à fase 5, para voltar atrás numa linha.
- **Resolução:** o jogo desenha em 480×270, pouco para vetor. O ecrã passa a 2×, com o cenário ampliado. É preciso acertar também a gravação do vídeo do KO, que copia o ecrã.
- **`engine.ts`:** na fase 1 não muda. Na fase 2, as regras novas ficam atrás de uma opção (como `rage`), para os alunos continuarem com as atuais.
- **Contagem dos Reinos:** cada golpe conta para uma arma pelo nome da pose. Os golpes novos têm de entrar nessa lista, senão não contam.
- **Testes:** não encontrei testes automáticos da Arena. Na fase 2 junto alguns: que defesa trava que golpe, contagem por arma, e combates simulados que acabam sempre.

## Como ficou a fase 1

- Código em `lib/fighter/arena/vector/`: `rig.ts` (poses), `animator.ts` (movimento), `draw.ts` (desenho). O `engine.ts` não mudou.
- Para voltar ao boneco anterior: `STORY_SPRITES = "hd"` no `ArenaGame.tsx`.
- Os bonecos afastam-se um pouco no desenho quando estão muito perto; as distâncias do motor são as mesmas.
- Em aparelhos lentos, o jogo passa sozinho para metade da resolução.
- Já entraram também a barba, o carrapito e o cabelo comprido dos mestres. Os outros acessórios ficam para a fase 3.

## Como ficou a fase 2

- Regras em `lib/fighter/arena/story-moves.ts`; o motor só as usa com a opção `advanced` (Modo História com o boneco novo).
- Golpes, esquivas e agarrar a perna ficaram como nas tabelas acima. No Boxe há defesa perfeita, esquivas e contra-ataque, com os socos de sempre.
- Defesa perfeita: tocar em DEFENDER até 12 quadros (0,2 s) antes do impacto; o Tático alarga. Carregar sem parar não conta.
- Contra-ataque: 0,8 s para responder, +50% de dano.
- A CPU também usa tudo isto, mais nos mestres do que nos aprendizes. Um «!» avisa o golpe e fica azul no tempo da defesa perfeita.
- A tabela de golpes aparece no «?» antes do combate e na pausa.
- Simulação: quem defende bem ganha bastante mais; quem só bloqueia fica perto do que era; quem carrega ao calhas ganha um pouco mais.

## Como ficou a fase 3

- Estilos e pontos fracos em `lib/fighter/arena/story-styles.ts`: um por lutador. São só números, fáceis de afinar.
- Pontos fracos como na tabela acima. Quando se acerta aparece «PONTO FRACO!»; depois de uma derrota aparece uma pista. Os alunos do mestre têm o mesmo ponto fraco, mais leve.
- Fúria do segundo round: aura vermelha e, no Xogum e no Ryu, mais giratórios.
- Acessórios todos desenhados (chapéu, máscara, ombreiras, capa, avental, arco, faixa de monge) e corpo feminino na Mei Lin e na Irmã Dao.
- O Tetsuo tem um gancho só dele, sem botão para o jogador.
- Lição do Prólogo: duas falas do Velho Guarda, antes do combate com ele.

## Como ficou a fase 4

- Os admins veem o boneco e as regras novas em todos os modos: CPU, Desafios, Reinos, treino e História. Os alunos continuam com o boneco e as regras de sempre.
- Para voltar atrás: `NEW_SPRITES` em `ArenaGame.tsx` ("hd" em vez de "vector"). Desliga também as regras novas.
- **Treino:** saco desenhado em vetor. Os golpes com direção já se praticam lá; o clinch continua só em combate.
- **Jiu-Jitsu:** kimono, faixa e mãos descalças; poses próprias para pegada, empurrão, queda, raspagem e projeção. As finalizações são três desenhos para os cinco nomes: chave de braço (armbar e triângulo), por cima (kimura e mata-leão) e chave de pé. Junto à parede, a chave de braço passa a chave de pé.
- Os botões do Jiu-Jitsu e do Boxe não mudaram; ganharam a defesa perfeita, as esquivas e o contra-ataque. As quedas não se bloqueiam, só se esquivam.
- Os avatares antes do combate continuam em píxeis (fase 5).

## Como ficou a fase 5

- **Arena:** todos os alunos têm o boneco e as regras novas. Para voltar aos antigos: `newSprites = false` nos parâmetros de `ArenaGame`.
- **Avatar:** `PixelFighter` manteve o nome, mas desenha o mesmo boneco do combate, em SVG (`vector/svg.ts`). Muda de uma vez no perfil, no armário, no início, no coach, na cerimónia do grau e nos cartões da Arena.
- As técnicas de assinatura continuam marcadas no avatar com riscos amarelos.
- **Modo História:** aberto a todos os alunos a 2026-12-28 (`story-access.server.ts`). Os professores confirmam os desafios em «Desafios da história» ou na página da aula.
- O código dos bonecos antigos fica até a versão nova estar estável no site.

## Riscos

| Risco | O que faço |
|---|---|
| Lento em telemóveis fracos | Medir logo na fase 1, num telemóvel teu. Se falhar, baixo a resolução |
| Direção + botão difícil no ecrã tátil | Testar na fase 2. O golpe normal sai sempre sem direção |
| Jogo demasiado fácil ou difícil | Os números do mockup não servem aqui (motor diferente). Volto a simular |
| Cenário e boneco não combinam | Decidir na fase 1, com imagens lado a lado |

## Decisões tuas

1. **Botões:** manter os atuais com distância e direção, como na tabela? *Recomendo sim.*
2. **AGARRAR:** o jogador escolhe entre clinch e rasteira, em vez de sorteio? *Recomendo sim.*
3. **Pontos fracos dos mestres:** a tabela serve? Podes mudar qualquer um até à fase 3.
4. **Jiu-Jitsu:** fica para a fase 4? *Recomendo sim, a História não o usa.*

Para a fase 1 não preciso de nenhuma destas respostas.
