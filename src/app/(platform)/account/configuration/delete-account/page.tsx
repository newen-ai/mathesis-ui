"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BRAND_LOGO_SRC } from "@/lib/assets";
import { deleteAccount } from "@/lib/api/auth";
import { extractAuthErrorCode, getRateLimitMessage } from "@/lib/i18n/auth-errors";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { TopBar } from "../../../_components/TopBar";
import { navItems } from "../../../_lib/constants";

// The backend only accepts this exact word (POST /auth/delete-account), in every language.
const CONFIRMATION_WORD = "ELIMINAR";

type ValidationErrors = {
  password?: string;
  confirmation?: string;
};

export default function DeleteAccountPage() {
  const { t } = useTranslation("settings");
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});

  const goBack = () => router.push("/account/configuration");

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors: ValidationErrors = {};
    if (!password) {
      nextErrors.password = t("deleteAccount.errors.passwordRequired");
    }
    if (confirmation.trim() !== CONFIRMATION_WORD) {
      nextErrors.confirmation = t("deleteAccount.errors.confirmMismatch", { word: CONFIRMATION_WORD });
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    const result = await deleteAccount({ password, confirmation: CONFIRMATION_WORD });

    if (result.success) {
      router.replace("/account-deleted");
      router.refresh();
      return;
    }

    setIsSubmitting(false);
    // Errors tied to a field are shown under it; anything else goes to a toast.
    const code = extractAuthErrorCode(result.details);
    if (code === "INVALID_PASSWORD") {
      setErrors({ password: t("deleteAccount.errors.passwordInvalid") });
      return;
    }
    const message =
      getRateLimitMessage(result.details) ??
      (code === "ADMIN_ACCOUNT_DELETION_BLOCKED" ? t("deleteAccount.errors.adminBlocked") : t("deleteAccount.errors.generic"));
    toast.error(message, { duration: 6000 });
  };

  const inputClass =
    "w-full rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--surface)] px-5 py-3.5 text-base text-[var(--text-primary)] outline-none placeholder:text-[var(--text-soft)] transition focus:border-[var(--brand-500)] lg:rounded-xl lg:px-4 lg:py-3 lg:text-[0.97rem]";
  const labelClass = "block text-[0.97rem] font-bold text-[var(--text-primary)] lg:text-[0.88rem]";
  const lose = t("deleteAccount.lose", { returnObjects: true }) as string[];
  const keep = t("deleteAccount.keep", { returnObjects: true }) as string[];

  const content = (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl border border-[var(--danger-line)] bg-[var(--danger-soft)] p-5">
        <p className="text-[0.97rem] font-bold text-[var(--danger-500)]">{t("deleteAccount.intro")}</p>
        <p className="mt-4 text-[0.82rem] font-bold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          {t("deleteAccount.loseTitle")}
        </p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[0.95rem] leading-relaxed text-[var(--text-primary)]">
          {lose.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="mt-4 text-[0.82rem] font-bold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          {t("deleteAccount.keepTitle")}
        </p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[0.95rem] leading-relaxed text-[var(--text-primary)]">
          {keep.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="mt-4 text-[0.9rem] leading-relaxed text-[var(--text-secondary)]">{t("deleteAccount.contentHint")}</p>
      </div>

      <form className="flex flex-col gap-6" onSubmit={onSubmit} noValidate>
        <div className="flex flex-col gap-2">
          <label htmlFor="password" className={labelClass}>
            {t("deleteAccount.passwordLabel")}
          </label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "password-error" : undefined}
            className={inputClass}
          />
          {errors.password ? (
            <p id="password-error" className="text-sm font-medium text-[var(--danger-500)]">
              {errors.password}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="confirmation" className={labelClass}>
            {t("deleteAccount.confirmLabel", { word: CONFIRMATION_WORD })}
          </label>
          <input
            id="confirmation"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder={CONFIRMATION_WORD}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            aria-invalid={Boolean(errors.confirmation)}
            aria-describedby={errors.confirmation ? "confirmation-error" : undefined}
            className={inputClass}
          />
          {errors.confirmation ? (
            <p id="confirmation-error" className="text-sm font-medium text-[var(--danger-500)]">
              {errors.confirmation}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-full bg-[var(--danger-500)] px-6 py-4 text-[1.05rem] font-bold text-[var(--on-danger)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-70 lg:py-3.5"
          >
            {isSubmitting ? t("deleteAccount.submitting") : t("deleteAccount.submit")}
          </button>
          <button
            type="button"
            onClick={goBack}
            className="w-full rounded-full border border-[var(--line)] px-6 py-3.5 text-[1rem] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-2)]"
          >
            {t("deleteAccount.cancel")}
          </button>
        </div>
      </form>
    </div>
  );

  return (
    <div className="sophium-shell flex min-h-screen flex-col bg-[var(--background)]">
      <TopBar navItems={navItems} />

      {/* Mobile header */}
      <div className="flex items-center gap-3 border-b border-[var(--line)] bg-[var(--surface)] px-5 py-4 lg:hidden">
        <button
          type="button"
          onClick={goBack}
          aria-label={t("deleteAccount.cancel")}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--navy-900)] transition hover:bg-[var(--surface-2)]"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="m14.5 5.5-7 6.5 7 6.5" />
          </svg>
        </button>
        <h1 className="font-display text-scale-5 font-semibold leading-none text-[var(--navy-900)]">{t("deleteAccount.title")}</h1>
      </div>

      {/* Mobile content */}
      <div className="flex flex-1 flex-col px-5 pb-6 pt-6 lg:hidden">{content}</div>

      {/* Desktop: two-column layout, like change password */}
      <div className="hidden flex-1 lg:flex">
        <div
          className="relative flex w-[38%] shrink-0 flex-col justify-between overflow-hidden px-12 py-14"
          style={{ backgroundColor: "var(--brand-500)" }}
        >
          <span
            className="pointer-events-none absolute right-[-88px] top-[-50px] h-56 w-56 rounded-full border"
            style={{ borderColor: "color-mix(in srgb, var(--navy-900) 16%, transparent)" }}
          />
          <span
            className="pointer-events-none absolute bottom-[-90px] left-[55%] h-56 w-56 rounded-full border"
            style={{ borderColor: "color-mix(in srgb, var(--navy-900) 14%, transparent)" }}
          />

          <div className="relative z-10 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={BRAND_LOGO_SRC}
              alt="Logo Sophium"
              width={36}
              height={36}
              loading="eager"
              decoding="async"
              className="h-9 w-9 object-contain"
            />
            <p className="font-display text-xl font-bold tracking-[0.06em] text-[var(--navy-900)]">Sophium</p>
          </div>

          <div className="relative z-10">
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-[var(--navy-800)]">{t("deleteAccount.eyebrow")}</p>
            <h2 className="mt-3 font-display text-[2rem] font-bold leading-tight text-[var(--navy-900)]">{t("deleteAccount.panelTitle")}</h2>
          </div>

          <p className="relative z-10 text-[0.66rem] text-[var(--navy-700)]">sophium.social</p>
        </div>

        <div className="flex flex-1 flex-col justify-center bg-[var(--surface)] px-14 py-14">
          <div className="mx-auto w-full max-w-[560px]">
            <h1 className="font-display text-scale-5 font-semibold leading-none text-[var(--navy-900)]">{t("deleteAccount.title")}</h1>
            <div className="mt-7">{content}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
