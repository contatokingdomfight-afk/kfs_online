/** Rotas onde o assistente cede o lugar a outro atalho (ex.: guardar rascunho). */
const HIDDEN_ON = [/^\/admin\/alunos\/[^/]+\/avaliacao-fisica(\/|$)/];

export const adminChatHiddenOn = (pathname: string) => HIDDEN_ON.some((re) => re.test(pathname));

/** Pedido do botão do cabeçalho ao assistente para abrir/fechar. */
export const ADMIN_CHAT_TOGGLE_EVENT = "admin-chat:toggle";
