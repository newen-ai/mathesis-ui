"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { toast } from "sonner";
import { firstInvalidGroupField, mapBackendGroupIssues, validateGroup, type GroupErrors } from "../_lib/group-validation";
import { AteneoGroupIcon } from "./AteneoGroupIcon";
import { ateneoBadgeOptions, ateneoIconOptions, ateneoLanguageOptions, ateneoPermissionOptions, type AteneoPermissionMode } from "../_lib/mock-data";

export type GroupFormValues = {
  iconId: string;
  name: string;
  description: string;
  rules: string;
  language: (typeof ateneoLanguageOptions)[number];
  badges: string[];
  isOfficialGroup: boolean;
  createTopicsMode: AteneoPermissionMode;
  commentsMode: AteneoPermissionMode;
};

type AteneoGroupFormProps = {
  title: string;
  submitLabel: string;
  submittingLabel?: string;
  /** Toast for failures that do not belong to a field (network, permissions, unknown). */
  submitErrorMessage?: string;
  backHref: string;
  backLabel: string;
  /** Rendered above the form inside the page shell (the create page shows the top bar here). */
  topBar?: ReactNode;
  initialValues?: Partial<GroupFormValues>;
  onSubmit: (values: GroupFormValues) => Promise<void>;
};

const NAME_LIMIT = 40;
const DESCRIPTION_LIMIT = 300;
const RULES_LIMIT = 500;

function FieldFooter({ id, error, counter }: { id: string; error?: string; counter: string }) {
  return (
    <div className="mt-1 flex justify-between gap-3 text-scale-1 text-[var(--text-secondary)]">
      {error ? (
        <p id={id} role="alert" className="text-scale-2 font-semibold text-[var(--danger-500)]">
          {error}
        </p>
      ) : (
        <span />
      )}
      <span className="shrink-0">{counter}</span>
    </div>
  );
}

export function AteneoGroupForm({
  title,
  submitLabel,
  submittingLabel = "Guardando...",
  submitErrorMessage = "No pudimos guardar el grupo.",
  backHref,
  backLabel,
  topBar,
  initialValues,
  onSubmit
}: AteneoGroupFormProps) {
  const [errors, setErrors] = useState<GroupErrors>({});
  const nameInputRef = useRef<HTMLInputElement>(null);
  const descriptionInputRef = useRef<HTMLTextAreaElement>(null);
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false);
  const [isBadgesPickerOpen, setIsBadgesPickerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState<GroupFormValues>({
    iconId: initialValues?.iconId ?? ateneoIconOptions[0]?.id ?? "cube",
    name: initialValues?.name ?? "",
    description: initialValues?.description ?? "",
    rules: initialValues?.rules ?? "",
    language: initialValues?.language ?? ateneoLanguageOptions[0],
    badges: initialValues?.badges ?? [],
    isOfficialGroup: initialValues?.isOfficialGroup ?? false,
    createTopicsMode: initialValues?.createTopicsMode ?? "free",
    commentsMode: initialValues?.commentsMode ?? "free"
  });

  const selectedIconLabel = useMemo(() => {
    const option = ateneoIconOptions.find((icon) => icon.id === form.iconId);
    return option?.label ?? "Ícono";
  }, [form.iconId]);

  const selectedBadgesLabel = useMemo(() => {
    if (form.badges.length === 0) {
      return "Ninguna (sin restricción)";
    }

    return ateneoBadgeOptions
      .filter((badge) => form.badges.includes(badge.id))
      .map((badge) => badge.label)
      .join(" · ");
  }, [form.badges]);

  const selectedBadges = useMemo(() => {
    return ateneoBadgeOptions.filter((badge) => form.badges.includes(badge.id));
  }, [form.badges]);

  const onFieldChange = <K extends keyof GroupFormValues>(field: K, value: GroupFormValues[K]) => {
    setForm((current) => ({ ...current, [field]: value }));

    if (field === "name" || field === "description") {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  };

  // Field errors are shown only under their field (no toast) and focus moves to the first one.
  const reportFieldErrors = (nextErrors: GroupErrors) => {
    setErrors(nextErrors);
    const firstField = firstInvalidGroupField(nextErrors);
    if (firstField === "name") {
      nameInputRef.current?.focus();
    } else if (firstField === "description") {
      descriptionInputRef.current?.focus();
    }
  };

  const toggleBadge = (badgeId: string) => {
    setForm((current) => {
      const hasBadge = current.badges.includes(badgeId);
      return {
        ...current,
        badges: hasBadge ? current.badges.filter((value) => value !== badgeId) : [...current.badges, badgeId]
      };
    });
  };

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting) return;

    // First line of defence: same rules as the backend, reported without a round trip.
    const clientErrors = validateGroup(form);
    if (firstInvalidGroupField(clientErrors)) {
      reportFieldErrors(clientErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    try {
      await onSubmit(form);
    } catch (error) {
      // Second line of defence: the backend explains invalid fields in `details`.
      const backendErrors = mapBackendGroupIssues((error as { details?: unknown } | null)?.details);
      if (firstInvalidGroupField(backendErrors)) {
        reportFieldErrors(backendErrors);
      } else {
        toast.error(submitErrorMessage);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="sophium-shell min-h-screen bg-[var(--background)]">
      {topBar}
      <div className="mx-auto w-full max-w-[1450px] px-4 py-6 sm:px-6 lg:px-10">
        <form onSubmit={submitForm} className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-6" noValidate>
          <div className="flex items-center gap-3">
            <Link
              href={backHref}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--text-secondary)] transition hover:border-[var(--line-strong)] hover:text-[var(--text-primary)]"
              aria-label={backLabel}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="m14.5 5.5-6 6 6 6" />
              </svg>
            </Link>

            <h1 className="font-display text-scale-5 font-semibold leading-tight text-[var(--heading-primary)]">
              {title}
            </h1>
          </div>

          <div className="mt-5 grid gap-4 sm:gap-5">
            <section>
              <p className="mb-2 text-scale-2 font-semibold text-[var(--heading-primary)]">Ícono del grupo</p>

              <button
                type="button"
                onClick={() => setIsIconPickerOpen((current) => !current)}
                className="flex w-full items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-left transition hover:border-[var(--line-strong)]"
              >
                <span className="flex items-center gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--navy-900)] text-[var(--brand-500)]">
                    <AteneoGroupIcon icon={form.iconId} />
                  </span>
                  <span className="text-scale-3 font-semibold text-[var(--heading-primary)]">Elegir ícono... ({selectedIconLabel})</span>
                </span>
                <svg viewBox="0 0 24 24" className={`h-5 w-5 text-[var(--text-secondary)] transition ${isIconPickerOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {isIconPickerOpen ? (
                <div className="mt-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3">
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {ateneoIconOptions.map((icon) => {
                      const isSelected = form.iconId === icon.id;
                      return (
                        <button
                          key={icon.id}
                          type="button"
                          onClick={() => onFieldChange("iconId", icon.id)}
                          className={`flex h-14 w-full items-center justify-center rounded-2xl border transition ${
                            isSelected
                              ? "border-[var(--brand-500)] bg-[var(--navy-900)] text-[var(--brand-500)]"
                              : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:border-[var(--line-strong)] hover:text-[var(--text-primary)]"
                          }`}
                          title={icon.label}
                        >
                          <AteneoGroupIcon icon={icon.id} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>

            <section>
              <label htmlFor="group-name" className="mb-2 block text-scale-2 font-semibold text-[var(--heading-primary)]">
                Nombre del grupo
              </label>
              <input
                ref={nameInputRef}
                id="group-name"
                type="text"
                value={form.name}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "group-name-error" : undefined}
                onChange={(event) => onFieldChange("name", event.target.value.slice(0, NAME_LIMIT))}
                placeholder="Ej: Ajedrez y Estrategia..."
                className={`w-full rounded-xl border px-4 py-2.5 text-scale-3 text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-soft)] ${
                  errors.name
                    ? "border-[var(--danger-500)] bg-[var(--surface)]"
                    : "border-[var(--line)] bg-[var(--surface)] focus:border-[var(--brand-700)]"
                }`}
              />
              <FieldFooter id="group-name-error" error={errors.name} counter={`${form.name.length}/${NAME_LIMIT}`} />
            </section>

            <section>
              <label htmlFor="group-description" className="mb-2 block text-scale-2 font-semibold text-[var(--heading-primary)]">
                Descripción
              </label>
              <textarea
                ref={descriptionInputRef}
                id="group-description"
                rows={3}
                value={form.description}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? "group-description-error" : undefined}
                onChange={(event) => onFieldChange("description", event.target.value.slice(0, DESCRIPTION_LIMIT))}
                placeholder="De qué se trata este grupo..."
                className={`w-full resize-y rounded-xl border px-4 py-2.5 text-scale-3 text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-soft)] ${
                  errors.description
                    ? "border-[var(--danger-500)] bg-[var(--surface)]"
                    : "border-[var(--line)] bg-[var(--surface)] focus:border-[var(--brand-700)]"
                }`}
              />
              <FieldFooter
                id="group-description-error"
                error={errors.description}
                counter={`${form.description.length}/${DESCRIPTION_LIMIT}`}
              />
            </section>

            <section>
              <label htmlFor="group-rules" className="mb-2 block text-scale-2 font-semibold text-[var(--heading-primary)]">
                Reglas propias (opcional)
              </label>
              <textarea
                id="group-rules"
                rows={3}
                value={form.rules}
                onChange={(event) => onFieldChange("rules", event.target.value.slice(0, RULES_LIMIT))}
                placeholder="Solo suman a las reglas base, nunca las reemplazan..."
                className="w-full resize-y rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-scale-3 text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-soft)] focus:border-[var(--brand-700)]"
              />
              <div className="mt-1 text-right text-scale-1 text-[var(--text-secondary)]">
                {form.rules.length}/{RULES_LIMIT}
              </div>
            </section>

            <section className="grid gap-4">
              <label className="block">
                <span className="mb-2 block text-scale-2 font-semibold text-[var(--heading-primary)]">Idioma</span>
                <select
                  value={form.language}
                  onChange={(event) => onFieldChange("language", event.target.value as GroupFormValues["language"])}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-scale-3 text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-700)]"
                >
                  {ateneoLanguageOptions.map((language) => (
                    <option key={language} value={language}>
                      {language}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-scale-2 font-semibold text-[var(--heading-primary)]">Crear temas</span>
                  <select
                    value={form.createTopicsMode}
                    onChange={(event) => onFieldChange("createTopicsMode", event.target.value as AteneoPermissionMode)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-scale-3 text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-700)]"
                  >
                    {ateneoPermissionOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-2 block text-scale-2 font-semibold text-[var(--heading-primary)]">Comentarios</span>
                  <select
                    value={form.commentsMode}
                    onChange={(event) => onFieldChange("commentsMode", event.target.value as AteneoPermissionMode)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-scale-3 text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-700)]"
                  >
                    {ateneoPermissionOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            <section>
              <p className="mb-2 text-scale-2 font-semibold text-[var(--heading-primary)]">Insignias requeridas</p>
              <button
                type="button"
                onClick={() => setIsBadgesPickerOpen((current) => !current)}
                className="flex w-full items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-left"
                aria-expanded={isBadgesPickerOpen}
                aria-label="Seleccionar insignias"
              >
                {selectedBadges.length > 0 ? (
                  <span className="flex min-w-0 flex-wrap items-center gap-2">
                    {selectedBadges.map((badge) => (
                      <span
                        key={badge.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-scale-2 text-[var(--text-primary)]"
                      >
                        <Image
                          src={badge.logoSrc}
                          alt={badge.logoAlt}
                          width={16}
                          height={16}
                          className="h-4 w-4 object-contain"
                        />
                        <span>{badge.label}</span>
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="text-scale-3 text-[var(--text-primary)]">{selectedBadgesLabel}</span>
                )}
                <svg viewBox="0 0 24 24" className={`h-5 w-5 text-[var(--text-secondary)] transition ${isBadgesPickerOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {isBadgesPickerOpen ? (
                <div className="mt-2 space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                  {ateneoBadgeOptions.map((badge) => {
                    const isChecked = form.badges.includes(badge.id);
                    return (
                      <label
                        key={badge.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-scale-2 text-[var(--text-primary)]"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleBadge(badge.id)}
                          className="h-4 w-4 rounded border-[var(--line-strong)] accent-[var(--brand-500)]"
                        />
                        <span className="inline-flex items-center gap-2">
                          <Image
                            src={badge.logoSrc}
                            alt={badge.logoAlt}
                            width={18}
                            height={18}
                            className="h-[18px] w-[18px] object-contain"
                          />
                          <span>{badge.label}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : null}
            </section>

            <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 opacity-75">
              <div className="flex items-center justify-between gap-3">
                <span>
                  <strong className="block text-scale-4 text-[var(--text-secondary)]">Grupo oficial</strong>
                  <span className="mt-1 block text-scale-2 text-[var(--text-secondary)]">
                    Solo personas autorizadas pueden marcar un grupo como oficial. <span className="font-semibold">Próximamente.</span>
                  </span>
                </span>

                <div className="flex items-center gap-2">
                  <span className="relative inline-flex h-8 w-14 shrink-0 items-center opacity-40">
                    <input type="checkbox" checked={form.isOfficialGroup} disabled className="peer sr-only" />
                    <span className="absolute inset-0 rounded-full bg-[var(--line)] transition peer-checked:bg-[var(--brand-500)]" />
                    <span className="absolute left-1 h-6 w-6 rounded-full bg-white shadow transition peer-checked:translate-x-6" />
                  </span>

                  <span className="group relative inline-flex">
                    <button
                      type="button"
                      aria-label="Información sobre grupo oficial"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                    >
                      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 10.5v5" />
                        <circle cx="12" cy="7.5" r="1" fill="currentColor" stroke="none" />
                      </svg>
                    </button>

                    <span className="pointer-events-none absolute right-0 top-10 z-10 w-max rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-scale-1 font-medium text-[var(--text-secondary)] opacity-0 shadow-sm transition group-hover:opacity-100">
                      Coming soon
                    </span>
                  </span>
                </div>
              </div>
            </section>

            <div className="pt-1 text-center">
              <Link href={backHref} className="text-scale-3 font-semibold sophium-link-accent">
                ← {backLabel}
              </Link>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center rounded-full bg-[var(--brand-500)] px-7 py-2.5 text-scale-3 font-semibold sophium-on-brand transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSubmitting ? submittingLabel : submitLabel}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
