/**
 * Árvore de comandos do assistente do admin (sem LLM).
 * Cada nó ou é um submenu (tem `children`) ou uma ação final (tem `action`).
 * `aliases` alimenta o matcher em lib/admin-chat/match.ts — quanto mais variações
 * de como um admin real diria isso, melhor o reconhecimento.
 */

import type { ChatInsightKind } from "./insight-types";

export type AdminChatAction =
  | { kind: "navigate"; href: string }
  | { kind: "insight"; insight: ChatInsightKind }
  | { kind: "navigate-with-student"; hrefTemplate: string; studentPrompt: string }
  | { kind: "guided"; flow: "cadastro-presencial" }
  | { kind: "avaliar-performance" }
  | { kind: "matricula" };

export type AdminChatNode = {
  id: string;
  label: string;
  aliases: string[];
  hint?: string;
  children?: AdminChatNode[];
  action?: AdminChatAction;
};

export const ADMIN_CHAT_TREE: AdminChatNode[] = [
  {
    id: "cadastro",
    label: "👤 Alunos e cadastro",
    aliases: ["cadastro", "cadastrar", "registar", "registo", "criar conta", "novo cadastro", "alunos e cadastro"],
    hint: "Convite, presencial, família",
    children: [
      {
        id: "cadastro-alunos",
        label: "Alunos",
        aliases: ["aluno", "alunos", "estudante", "estudantes"],
        hint: "Convite por email ou cadastro presencial",
        children: [
          {
            id: "cadastro-alunos-convite",
            label: "Enviar convite por email",
            aliases: ["convite", "enviar convite", "convite por email", "convidar aluno"],
            hint: "O aluno recebe email para definir a senha",
            action: { kind: "navigate", href: "/admin/alunos/novo" },
          },
          {
            id: "cadastro-alunos-presencial",
            label: "Cadastro presencial",
            aliases: [
              "presencial",
              "cadastro presencial",
              "cadastrar presencial",
              "cadastro na secretaria",
              "sem email",
              "menor de idade",
              "cadastrar menor",
              "cadastrar crianca",
            ],
            hint: "Secretaria cria a conta com senha inicial (adulto ou menor)",
            action: { kind: "guided", flow: "cadastro-presencial" },
          },
        ],
      },
      {
        id: "cadastro-planos-adesao",
        label: "Planos e adesão",
        aliases: ["plano", "planos", "adesao", "planos e adesao", "criar plano", "novo plano"],
        hint: "Criar ou editar planos do catálogo",
        action: { kind: "navigate", href: "/admin/planos" },
      },
      {
        id: "cadastro-plano-familiar",
        label: "Plano familiar",
        aliases: ["plano familiar", "familia", "grupo familiar", "plano de familia"],
        hint: "Criar grupo familiar, adicionar/remover membros",
        action: { kind: "navigate", href: "/admin/familias/novo" },
      },
      {
        id: "cadastro-seguro",
        label: "Seguro",
        aliases: ["seguro", "seguro do aluno", "apolice", "cobertura"],
        hint: "Renovar, marcar sem cobertura ou registar pagamento (por aluno)",
        action: {
          kind: "navigate-with-student",
          hrefTemplate: "/admin/alunos/{studentId}/plano-seguro",
          studentPrompt: "De qual aluno é o seguro?",
        },
      },
      {
        id: "cadastro-matricula",
        label: "Matrícula",
        aliases: ["matricula", "taxa de matricula", "inscricao"],
        hint: "Valor global ou lançar pagamento de matrícula de um aluno",
        action: { kind: "matricula" },
      },
      {
        id: "cadastro-professores",
        label: "Professores",
        aliases: ["professor", "professores", "coach", "coaches", "treinador", "treinadores"],
        hint: "Criar novo coach",
        action: { kind: "navigate", href: "/admin/coaches/novo" },
      },
      {
        id: "cadastro-experimentais",
        label: "Aulas experimentais",
        aliases: ["experimental", "experimentais", "aula experimental", "aula gratis", "marcar experimental"],
        action: { kind: "navigate", href: "/admin/experimentais" },
      },
      {
        id: "cadastro-leads",
        label: "Leads (interessados)",
        aliases: ["lead", "leads", "interessados", "contactos", "potenciais alunos"],
        action: { kind: "navigate", href: "/admin/leads" },
      },
      {
        id: "cadastro-lista-alunos",
        label: "Lista de alunos",
        aliases: ["lista de alunos", "todos os alunos", "ver alunos"],
        action: { kind: "navigate", href: "/admin/alunos" },
      },
    ],
  },
  {
    id: "financeiro",
    label: "💶 Financeiro",
    aliases: ["financeiro", "financas", "pagamento", "pagamentos", "dinheiro", "caixa"],
    hint: "Pagamentos, despesas",
    children: [
      {
        id: "financeiro-receita-mes",
        label: "Quanto entrou este mês?",
        aliases: ["quanto entrou", "quanto entrou este mes", "receita do mes", "falta receber", "quanto falta receber", "faturacao do mes", "recebido este mes", "quanto recebemos"],
        action: { kind: "insight", insight: "revenue" },
      },
      {
        id: "financeiro-registar-pagamento",
        label: "Registar pagamento",
        aliases: ["registar pagamento", "lancar pagamento", "novo pagamento", "receber pagamento"],
        action: {
          kind: "navigate-with-student",
          hrefTemplate: "/admin/financeiro/novo?studentId={studentId}",
          studentPrompt: "Para qual aluno é o pagamento?",
        },
      },
      {
        id: "financeiro-editar-pagamento",
        label: "Editar ou apagar pagamento",
        aliases: ["editar pagamento", "apagar pagamento", "remover pagamento", "corrigir pagamento"],
        action: { kind: "navigate", href: "/admin/financeiro" },
      },
      {
        id: "financeiro-primeiro-pagamento",
        label: "Primeiro pagamento",
        aliases: ["primeiro pagamento", "pagamento inicial", "matricula do aluno", "adesao do aluno"],
        hint: "Mensalidade + matrícula opcional + seguro opcional",
        action: {
          kind: "navigate-with-student",
          hrefTemplate: "/admin/financeiro/primeiro-pagamento?studentId={studentId}",
          studentPrompt: "Primeiro pagamento de qual aluno?",
        },
      },
      {
        id: "financeiro-pagamento-antecipado",
        label: "Pagamento antecipado",
        aliases: ["pagamento antecipado", "adiantar mensalidades", "pagar varios meses"],
        action: {
          kind: "navigate-with-student",
          hrefTemplate: "/admin/financeiro/antecipado?studentId={studentId}",
          studentPrompt: "Pagamento antecipado de qual aluno?",
        },
      },
      {
        id: "financeiro-despesa",
        label: "Despesa",
        aliases: ["despesa", "despesas", "gasto", "custo", "nova despesa"],
        action: { kind: "navigate", href: "/admin/financeiro/despesas" },
      },
      {
        id: "financeiro-receita-manual",
        label: "Receita manual",
        aliases: ["receita manual", "receita", "lancar receita"],
        action: { kind: "navigate", href: "/admin/financeiro" },
      },
      {
        id: "financeiro-deposito",
        label: "Depósito de espécie",
        aliases: ["deposito", "deposito de especie", "deposito bancario"],
        action: { kind: "navigate", href: "/admin/financeiro" },
      },
      {
        id: "financeiro-relatorio",
        label: "Relatório consolidado",
        aliases: ["relatorio", "relatorio financeiro", "resumo financeiro", "relatorio mensal"],
        action: { kind: "navigate", href: "/admin/financeiro/relatorio" },
      },
      {
        id: "financeiro-compras",
        label: "Compras e inscrições",
        aliases: ["compras", "inscricoes", "compras e inscricoes", "cursos comprados", "eventos inscritos"],
        action: { kind: "navigate", href: "/admin/financeiro/compras" },
      },
      {
        id: "financeiro-pagamentos-coaches",
        label: "Pagamentos a coaches",
        aliases: ["pagamentos a coaches", "pagar coach", "pagar professores", "comissao coach"],
        action: { kind: "navigate", href: "/admin/financeiro/coaches" },
      },
      {
        id: "financeiro-movimentos",
        label: "Movimentos",
        aliases: ["movimentos", "extrato", "entradas e saidas", "historico financeiro"],
        action: { kind: "navigate", href: "/admin/financeiro/movimentos" },
      },
    ],
  },
  {
    id: "mensalidades",
    label: "🔁 Mensalidades",
    aliases: ["mensalidade", "mensalidades", "propinas", "cobrancas"],
    hint: "Atrasos, pausa, link Revolut",
    children: [
      {
        id: "mensalidades-atraso",
        label: "Quem está em atraso?",
        aliases: ["em atraso", "atrasados", "quem esta em atraso", "quem nao pagou", "devedores", "dividas", "atrasos", "quem deve"],
        action: { kind: "insight", insight: "late" },
      },
      {
        id: "mensalidades-gerar",
        label: "Mensalidades do mês",
        aliases: ["gerar mensalidades", "mensalidades do mes", "gerar cobrancas"],
        action: { kind: "navigate", href: "/admin/financeiro/mensalidades" },
      },
      {
        id: "mensalidades-link",
        label: "Enviar link de pagamento",
        aliases: ["link de pagamento", "link revolut", "enviar link", "pagar online", "pagar atrasos"],
        hint: "Na ficha do aluno, secção «Em atraso»",
        action: {
          kind: "navigate-with-student",
          hrefTemplate: "/admin/alunos/{studentId}#em-atraso",
          studentPrompt: "Link de pagamento para qual aluno?",
        },
      },
      {
        id: "mensalidades-pausa",
        label: "Pausar mensalidade (atestado)",
        aliases: ["pausar", "pausa", "pausar mensalidade", "atestado", "atestado medico", "lesionado", "tirar mensalidade", "suspender mensalidade"],
        action: {
          kind: "navigate-with-student",
          hrefTemplate: "/admin/alunos/{studentId}#mensalidade",
          studentPrompt: "Pausar a mensalidade de qual aluno?",
        },
      },
      {
        id: "mensalidades-dia",
        label: "Mudar dia de pagamento",
        aliases: ["dia de pagamento", "mudar dia", "data de pagamento", "dia da mensalidade"],
        action: {
          kind: "navigate-with-student",
          hrefTemplate: "/admin/alunos/{studentId}#mensalidade",
          studentPrompt: "Mudar o dia de pagamento de qual aluno?",
        },
      },
      {
        id: "mensalidades-autopay-resumo",
        label: "Pagamentos automáticos",
        aliases: ["pagamentos automaticos", "autopay", "falhas de cobranca", "cobrancas automaticas", "resumo pagamento automatico"],
        hint: "Falhas e próximas cobranças",
        action: { kind: "insight", insight: "autopay" },
      },
      {
        id: "mensalidades-autopay",
        label: "Pagamento automático de um aluno",
        aliases: ["pagamento automatico", "debito automatico", "subscricao", "subscricoes"],
        hint: "Na ficha do aluno",
        action: {
          kind: "navigate-with-student",
          hrefTemplate: "/admin/alunos/{studentId}#pagamento-automatico",
          studentPrompt: "Pagamento automático de qual aluno?",
        },
      },
    ],
  },
  {
    id: "graduacao",
    label: "🥋 Graduação",
    aliases: ["graduacao", "graduacoes", "grau", "graus", "faixa", "exame", "exames"],
    hint: "Exames, aptos, certificados",
    children: [
      {
        id: "graduacao-marcar-exame",
        label: "Criar exame",
        aliases: ["marcar exame", "criar exame", "novo exame", "agendar exame", "convocar exame"],
        action: { kind: "navigate", href: "/coach/graduacao/novo" },
      },
      {
        id: "graduacao-exames",
        label: "Exames esta semana",
        aliases: ["exames marcados", "proximos exames", "lista de exames", "horarios de exame", "agenda de exames", "exames esta semana", "exames da semana"],
        action: { kind: "insight", insight: "exams" },
      },
      {
        id: "graduacao-aptos",
        label: "Quem está apto?",
        aliases: ["aptos", "alunos aptos", "quem esta apto", "prontos para exame", "quem pode fazer exame"],
        action: { kind: "insight", insight: "aptos" },
      },
      {
        id: "graduacao-aprovados",
        label: "Aprovados",
        aliases: ["aprovados", "quem passou", "quem passou no exame", "resultados do exame"],
        action: { kind: "navigate", href: "/coach/graduacao?tab=aprovados" },
      },
      {
        id: "graduacao-certificados",
        label: "Certificados",
        aliases: ["certificado", "certificados", "diploma"],
        action: { kind: "navigate", href: "/coach/graduacao?tab=certificados" },
      },
      {
        id: "graduacao-graus",
        label: "Editar graus das modalidades",
        aliases: ["editar graus", "cores dos graus", "requisitos de grau", "programa de graduacao"],
        action: { kind: "navigate", href: "/admin/graduacao" },
      },
    ],
  },
  {
    id: "cupoes-loja",
    label: "🏷️ Cupões e loja",
    aliases: ["loja", "cupoes e loja"],
    hint: "Cupões, encomendas",
    children: [
      {
        id: "cupoes-criar",
        label: "Criar cupão",
        aliases: ["cupao", "cupoes", "criar cupao", "fazer cupao", "novo cupao", "desconto", "codigo de desconto", "promocao"],
        action: { kind: "navigate", href: "/admin/financeiro/cupoes" },
      },
      {
        id: "loja-encomendas",
        label: "Encomendas",
        aliases: ["encomenda", "encomendas", "pre encomenda", "pedidos da loja"],
        action: { kind: "navigate", href: "/admin/loja/encomendas" },
      },
      {
        id: "loja-venda",
        label: "Registar venda",
        aliases: ["venda", "vender", "registar venda", "nova venda"],
        action: { kind: "navigate", href: "/admin/loja/vendas/novo" },
      },
      {
        id: "loja-produtos",
        label: "Produtos e stock",
        aliases: ["produto", "produtos", "stock", "inventario"],
        action: { kind: "navigate", href: "/admin/loja/stock" },
      },
    ],
  },
  {
    id: "eventos",
    label: "📅 Eventos e agenda",
    aliases: ["eventos", "evento", "agenda"],
    hint: "Eventos, presenças, horário",
    children: [
      {
        id: "eventos-novo",
        label: "Criar evento",
        aliases: ["criar evento", "novo evento", "seminario", "torneio", "workshop"],
        action: { kind: "navigate", href: "/admin/eventos/novo" },
      },
      {
        id: "eventos-lista",
        label: "Ver eventos",
        aliases: ["ver eventos", "lista de eventos", "inscritos no evento"],
        action: { kind: "navigate", href: "/admin/eventos" },
      },
      {
        id: "eventos-ingresso",
        label: "Validar ingressos",
        aliases: ["validar ingresso", "ingresso", "ingressos", "check in", "bilhete"],
        action: { kind: "navigate", href: "/admin/eventos/ingresso" },
      },
      {
        id: "agenda-horario",
        label: "Horário das aulas",
        aliases: ["horario", "horario das aulas", "turmas", "aulas da semana"],
        action: { kind: "navigate", href: "/admin/turmas" },
      },
      {
        id: "agenda-presencas",
        label: "Presenças",
        aliases: ["presenca", "presencas", "faltas", "quem veio"],
        action: { kind: "navigate", href: "/admin/presenca" },
      },
    ],
  },
  {
    id: "escolas-equipa",
    label: "🏫 Escolas e equipa",
    aliases: ["escola", "escolas", "equipa", "escolas e equipa"],
    hint: "Diretores, professores, remuneração",
    children: [
      {
        id: "escolas-lista",
        label: "Escolas e diretores",
        aliases: ["diretor", "diretores", "nova escola", "dados da escola", "iban da escola"],
        action: { kind: "navigate", href: "/admin/escolas" },
      },
      {
        id: "equipa-professores",
        label: "Professores",
        aliases: ["lista de professores", "ver professores", "modalidades do professor"],
        action: { kind: "navigate", href: "/admin/coaches" },
      },
      {
        id: "equipa-remuneracao",
        label: "Remuneração dos professores",
        aliases: ["remuneracao", "remuneracao professores", "salario professor", "quanto ganha o professor", "pagamentos a coaches", "pagar coach", "pagar professores", "comissao coach"],
        action: { kind: "navigate", href: "/admin/financeiro/coaches" },
      },
      {
        id: "equipa-permissoes",
        label: "Permissões",
        aliases: ["permissao", "permissoes", "acessos", "dar acesso"],
        action: { kind: "navigate", href: "/admin/permissoes" },
      },
    ],
  },
  {
    id: "performance",
    label: "📈 Performance",
    aliases: ["performance e metas"],
    hint: "Hoje, avaliar, metas",
    children: [
      {
        id: "resumo-hoje",
        label: "Resumo de hoje",
        aliases: ["hoje", "resumo", "resumo de hoje", "a tratar", "o que ha para tratar", "pendentes", "pendencias"],
        action: { kind: "insight", insight: "today" },
      },
      {
        id: "avaliar-performance",
        label: "Avaliar performance",
        aliases: ["avaliar performance", "avaliar", "avaliacao", "performance", "avaliar aluno", "avaliar desempenho"],
        hint: "Diz o nome do aluno para abrir a avaliação",
        action: { kind: "avaliar-performance" },
      },
      {
        id: "financeiro-metas",
        label: "Metas de negócio",
        aliases: ["metas", "meta", "metas de negocio", "objetivo de faturamento"],
        action: { kind: "navigate", href: "/admin/metas" },
      },
      {
        id: "performance-modalidades",
        label: "Desempenho por modalidade",
        aliases: ["desempenho por modalidade", "desempenho modalidades", "estatisticas modalidade"],
        action: { kind: "navigate", href: "/admin/desempenho-modalidades" },
      },
    ],
  },
];

/** Atalhos mostrados por baixo das áreas, ao abrir o assistente. */
export const ADMIN_CHAT_QUICK_IDS = ["mensalidades-atraso", "financeiro-receita-mes", "graduacao-aptos", "mensalidades-autopay-resumo"] as const;

export function flattenAdminChatTree(
  nodes: AdminChatNode[] = ADMIN_CHAT_TREE,
  path: AdminChatNode[] = []
): { node: AdminChatNode; path: AdminChatNode[] }[] {
  const out: { node: AdminChatNode; path: AdminChatNode[] }[] = [];
  for (const node of nodes) {
    const currentPath = [...path, node];
    out.push({ node, path: currentPath });
    if (node.children) {
      out.push(...flattenAdminChatTree(node.children, currentPath));
    }
  }
  return out;
}

export function findNodeById(id: string, nodes: AdminChatNode[] = ADMIN_CHAT_TREE): AdminChatNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const found = findNodeById(id, node.children);
      if (found) return found;
    }
  }
  return null;
}
