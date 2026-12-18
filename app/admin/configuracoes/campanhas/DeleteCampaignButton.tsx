"use client";

/** Botão «Apagar» com confirmação (a campanha apagada não volta). */
export function DeleteCampaignButton({ title }: { title: string }) {
  return (
    <button
      type="submit"
      className="btn btn-secondary"
      style={{ padding: "6px 12px", fontSize: 13 }}
      onClick={(e) => {
        if (!window.confirm(`Apagar a campanha «${title}»? Não dá para desfazer.`)) e.preventDefault();
      }}
    >
      Apagar
    </button>
  );
}
