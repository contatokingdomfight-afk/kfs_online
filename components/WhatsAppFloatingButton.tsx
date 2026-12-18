import { SCHOOL_PUBLIC_CONTACT } from "@/lib/school-contact";

/** Botão verde fixo no canto (páginas públicas): abre conversa no WhatsApp da escola. No telemóvel só o ícone,
 * acima do botão de tema/língua (que ali ocupa o canto de baixo). */
export function WhatsAppFloatingButton({ label }: { label: string }) {
  const digits = SCHOOL_PUBLIC_CONTACT.phone.replace(/\D/g, "");
  return (
    <a
      href={`https://wa.me/${digits}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="fixed bottom-20 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-[#25d366] p-3.5 font-bold text-white shadow-lg transition-transform hover:scale-105 sm:px-4 sm:py-3 md:bottom-6 md:right-6"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-3.2-.8-2.7-1.1-4.4-3.9-4.5-4-.1-.2-1.1-1.4-1.1-2.7 0-1.3.7-1.9.9-2.2.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.3.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3Z" />
      </svg>
      <span className="hidden text-sm sm:inline">{label}</span>
    </a>
  );
}
