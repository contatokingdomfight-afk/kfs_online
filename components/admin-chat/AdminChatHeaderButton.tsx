"use client";

import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { ADMIN_CHAT_TOGGLE_EVENT, adminChatHiddenOn } from "./admin-chat-visibility";

/** Telemóvel/tablet: o assistente abre no cabeçalho, em vez de um botão flutuante por cima do conteúdo. */
export function AdminChatHeaderButton() {
  const pathname = usePathname() ?? "";
  if (adminChatHiddenOn(pathname)) return null;
  return (
    <button
      type="button"
      className="admin-chat-header-btn"
      aria-label="Abrir assistente do admin"
      onClick={() => window.dispatchEvent(new Event(ADMIN_CHAT_TOGGLE_EVENT))}
    >
      <MessageCircle size={22} aria-hidden />
    </button>
  );
}
