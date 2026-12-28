"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";
import { useHasMounted } from "@/lib/utils/use-has-mounted";

// Shown right after deleting the account (/account/configuration/delete-account). Public: the session is gone.
export default function AccountDeletedPage() {
  const { t } = useTranslation("settings");
  // Text renders after hydration so the server and the client agree on the language.
  const hasMounted = useHasMounted();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--background)] px-6 py-16">
      <section className="w-full max-w-lg rounded-[32px] border border-[color:color-mix(in_srgb,var(--line)_55%,transparent)] bg-[var(--surface)] px-8 py-10 text-center shadow-[0_24px_80px_rgba(10,37,64,0.08)]">
        {hasMounted ? (
          <>
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.24em] text-[var(--text-secondary)]">
              {t("accountDeleted.eyebrow")}
            </p>
            <h1 className="mt-4 font-display text-3xl font-bold leading-tight text-[var(--text-primary)]">
              {t("accountDeleted.title")}
            </h1>
            <p className="mt-4 text-sm leading-6 text-[var(--text-secondary)]">{t("accountDeleted.description")}</p>
            <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">{t("accountDeleted.comeBack")}</p>
            <div className="mt-8 flex items-center justify-center">
              <Link
                href="/login"
                className="inline-flex items-center justify-center sophium-on-brand rounded-full bg-[var(--brand-500)] px-5 py-2.5 text-sm font-semibold transition hover:brightness-95"
              >
                {t("accountDeleted.goHome")}
              </Link>
            </div>
          </>
        ) : (
          <div aria-hidden="true" className="h-48" />
        )}
      </section>
    </main>
  );
}
