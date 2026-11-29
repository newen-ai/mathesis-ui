import i18next from "@/lib/i18n";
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
