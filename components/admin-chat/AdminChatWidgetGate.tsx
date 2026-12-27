"use client";

import { usePathname } from "next/navigation";
import { AdminChatWidget } from "./AdminChatWidget";
import { adminChatHiddenOn } from "./admin-chat-visibility";

/** Esconde o assistente de chat do admin nas páginas que já têm o seu próprio atalho flutuante. */
export function AdminChatWidgetGate() {
  const pathname = usePathname() ?? "";
  if (adminChatHiddenOn(pathname)) return null;
  return <AdminChatWidget />;
}
