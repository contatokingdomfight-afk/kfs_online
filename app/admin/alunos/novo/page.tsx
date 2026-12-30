import Link from "next/link";
import { Suspense } from "react";
import { NovoAlunoForm } from "./NovoAlunoForm";

export default function AdminAlunosNovoPage() {
  return (
    <div style={{ maxWidth: "min(480px, 100%)" }}>
      <div style={{ marginBottom: "clamp(20px, 5vw, 24px)" }}>
        <Link
          href="/admin/alunos"
          style={{
            color: "var(--text-secondary)",
            fontSize: "clamp(15px, 3.8vw, 17px)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          ← Voltar
        </Link>
      </div>
      <h1 style={{ margin: "0 0 clamp(16px, 4vw, 20px) 0", fontSize: "clamp(20px, 5vw, 24px)", fontWeight: 600, color: "var(--text-primary)" }}>
        Novo aluno
      </h1>
      <p style={{ margin: "0 0 clamp(20px, 5vw, 24px) 0", fontSize: "clamp(14px, 3.5vw, 16px)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
        <strong>Enviar convite</strong> — o aluno recebe email para definir a palavra-passe.{" "}
        <strong>Registo presencial</strong> — a secretaria cria a conta com palavra-passe inicial.{" "}
        <strong>Aula avulsa</strong> — cadastro mínimo (nome, email, NIF, telemóvel) + pagamento de aulas (€10/aula) sem plano mensal.
      </p>
      <NovoAlunoFormWrapper />
    </div>
  );
}

function NovoAlunoFormWrapper() {
  return (
    <Suspense fallback={<p style={{ color: "var(--text-secondary)" }}>A carregar formulário…</p>}>
      <NovoAlunoForm />
    </Suspense>
  );
}
