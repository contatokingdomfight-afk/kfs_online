"use client";

import { useState, useTransition, useActionState } from "react";
import { saveStudentProfile, type SaveProfileResult } from "./actions";
import { getTranslations } from "@/lib/i18n";
import { SuccessConfirmModal } from "@/components/SuccessConfirmModalDynamic";
import { LoadingOverlay } from "@/components/LoadingOverlay";
import { ProfileAvatarField } from "@/components/ProfileAvatarField";
import { HeartPulse, Ruler, UserRound } from "lucide-react";

type Props = {
  initial: {
    name: string;
    nickname: string;
    email: string;
    avatarUrl: string;
    phone: string;
    weightKg: string;
    heightCm: string;
    reachCm: string;
    dateOfBirth: string;
    medicalNotes: string;
    emergencyContact: string;
    primaryModalityLabel: string;
  };
  locale: "pt" | "en";
};

export function PerfilForm({ initial, locale }: Props) {
  const t = getTranslations(locale);
  const [userDismissed, setUserDismissed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const wrappedAction = async (prev: SaveProfileResult | null, formData: FormData) => {
    setUserDismissed(false);
    return saveStudentProfile(prev, formData);
  };
  const [state, formAction] = useActionState(wrappedAction, null as SaveProfileResult | null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    startTransition(() => {
      formAction(formData);
    });
  };

  const showSuccess = Boolean(state?.success && !state?.error && !userDismissed);

  return (
    <>
      <LoadingOverlay open={isPending} message={t("savingLabel")} />
      <SuccessConfirmModal
        open={showSuccess}
        onClose={() => setUserDismissed(true)}
        title={t("savedSuccessTitle")}
        message={t("savedSuccessMessage")}
        closeLabel={t("closeConfirm")}
      />
    <form
      onSubmit={handleSubmit}
      className="card"
      style={{
        padding: "clamp(20px, 5vw, 24px)",
        display: "flex",
        flexDirection: "column",
        gap: "clamp(16px, 4vw, 20px)",
      }}
    >
      <p style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 800, color: "var(--text-primary)" }}>
        <UserRound size={18} color="var(--primary-text)" aria-hidden />
        {t("personalDataTitle")}
      </p>
      <ProfileAvatarField initialAvatarUrl={initial.avatarUrl} displayName={initial.name} locale={locale} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))", gap: "clamp(12px, 3vw, 16px)" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
            {t("nameLabel")}
          </span>
          <input
            type="text"
            name="name"
            defaultValue={initial.name}
            className="input"
            placeholder={t("nameLabel")}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
            {t("nicknameLabel")}
          </span>
          <input
            type="text"
            name="nickname"
            defaultValue={initial.nickname}
            className="input"
            placeholder={t("nicknameLabel")}
            maxLength={40}
          />
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{t("nicknameHint")}</span>
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
            {t("emailLabel")}
          </span>
          <input
            type="email"
            name="email"
            defaultValue={initial.email}
            className="input"
            readOnly
            disabled
            style={{ opacity: 0.9, cursor: "not-allowed" }}
          />
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{t("emailReadOnlyNote")}</span>
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
            {t("phoneLabel")}
          </span>
          <input
            type="tel"
            name="phone"
            defaultValue={initial.phone}
            className="input"
            placeholder="+351 912 345 678"
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
            {t("dateOfBirthLabel")}
          </span>
          <input
            type="date"
            name="dateOfBirth"
            defaultValue={initial.dateOfBirth}
            className="input"
            max={new Date().toISOString().slice(0, 10)}
          />
          <span style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.35 }}>
            {t("dateOfBirthProfileHint")}
          </span>
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
            {locale === "en" ? "Registered modality" : "Modalidade registada"}
          </span>
          <input
            type="text"
            value={initial.primaryModalityLabel}
            readOnly
            disabled
            className="input"
            style={{ opacity: 0.9, cursor: "not-allowed" }}
          />
        </label>
      </div>

      <p style={{ margin: "8px 0 0 0", display: "flex", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 800, color: "var(--text-primary)" }}>
        <Ruler size={18} color="var(--primary-text)" aria-hidden />
        {t("profileBodyMeasurementsTitle")}
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 140px), 1fr))", gap: "clamp(12px, 3vw, 16px)" }}>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
          {t("weightLabel")} ({t("weightUnit")})
        </span>
        <input
          type="number"
          name="weightKg"
          defaultValue={initial.weightKg}
          step="0.1"
          min="0"
          className="input"
          placeholder="ex: 70"
        />
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
          {t("heightLabel")} ({t("heightUnit")})
        </span>
        <input
          type="number"
          name="heightCm"
          defaultValue={initial.heightCm}
          min="0"
          className="input"
          placeholder="ex: 175"
        />
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
          {t("reachLabel")} ({t("heightUnit")})
        </span>
        <input
          type="number"
          name="reachCm"
          defaultValue={initial.reachCm}
          min="0"
          step="0.1"
          className="input"
          placeholder="ex: 180"
        />
      </label>
      </div>
      <p style={{ margin: "8px 0 0 0", display: "flex", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 800, color: "var(--text-primary)" }}>
        <HeartPulse size={18} color="var(--primary-text)" aria-hidden />
        {locale === "en" ? "Health and emergency" : "Saúde e emergência"}
      </p>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
          {t("medicalNotesLabel")}
        </span>
        <textarea
          name="medicalNotes"
          defaultValue={initial.medicalNotes}
          className="input"
          rows={3}
          placeholder="Restrições, lesões, condições a ter em conta no treino..."
          style={{ resize: "vertical", minHeight: 80 }}
        />
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 500, color: "var(--text-primary)" }}>
          {t("emergencyContactLabel")}
        </span>
        <input
          type="text"
          name="emergencyContact"
          defaultValue={initial.emergencyContact}
          className="input"
          placeholder="Nome e telefone"
        />
      </label>
      {state?.error && (
        <p style={{ margin: 0, fontSize: "clamp(14px, 3.5vw, 16px)", color: "var(--danger)" }}>
          {state.error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={isPending}>
        {isPending ? t("savingLabel") : t("saveButton")}
      </button>
    </form>
    </>
  );
}
