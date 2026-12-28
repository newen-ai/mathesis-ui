import i18next from "@/lib/i18n";
import { getInvalidFields } from "@/lib/api/validation-errors";
import { extractAuthErrorCode, getRateLimitMessage } from "@/lib/i18n/auth-errors";
import { getMissingPasswordRequirements } from "@/lib/utils/password";

// Message naming what the password still needs to meet the policy ("A tu contraseña le falta: una
// mayúscula y un número."), or null when it already meets it.
export function getPasswordPolicyMessage(password: string): string | null {
  const missing = getMissingPasswordRequirements(password);
  if (missing.length === 0) return null;

  const items = missing.map((requirement) => i18next.t(`auth:passwordRequirements.${requirement}`));
  const requirements = new Intl.ListFormat(i18next.language || "es", { type: "conjunction" }).format(items);
  return i18next.t("auth:passwordMissing", { requirements });
}

export type ChangePasswordErrorField = "currentPassword" | "newPassword" | "form";

export type ChangePasswordError = {
  field: ChangePasswordErrorField;
  message: string;
};

// Translated error for a failed POST /auth/change-password, decided by the backend error code or the
// validation fields (never by the raw English message), with the field it belongs under.
export function getChangePasswordError(details: unknown, newPassword: string): ChangePasswordError {
  if (extractAuthErrorCode(details) === "INVALID_CURRENT_PASSWORD") {
    return { field: "currentPassword", message: i18next.t("auth:changePassword.errors.invalidCurrentPassword") };
  }

  if (getInvalidFields(details).includes("newPassword")) {
    return { field: "newPassword", message: getPasswordPolicyMessage(newPassword) ?? i18next.t("auth:invalidField") };
  }

  return { field: "form", message: getRateLimitMessage(details) ?? i18next.t("auth:serviceError") };
}
