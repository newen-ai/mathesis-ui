export type PasswordStrength = "weak" | "normal" | "strong";

export type PasswordStrengthResult = {
  hasMinLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  meetsPolicy: boolean;
  strength: PasswordStrength;
};

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const hasMinLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  const meetsPolicy = hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial;

  let strength: PasswordStrength;

  if (!hasMinLength || !hasUpper || !hasLower || (!hasNumber && !hasSpecial)) {
    strength = "weak";
  } else if (hasNumber && hasSpecial) {
    strength = "strong";
  } else {
    strength = "normal";
  }

  return {
    hasMinLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    meetsPolicy,
    strength,
  };
}

export type PasswordRequirement = "minLength" | "upper" | "lower" | "number" | "special";

// Requirements of the backend password policy that the password does not meet yet, in display order.
export function getMissingPasswordRequirements(password: string): PasswordRequirement[] {
  const result = evaluatePasswordStrength(password);
  const checks: [PasswordRequirement, boolean][] = [
    ["minLength", result.hasMinLength],
    ["upper", result.hasUpper],
    ["lower", result.hasLower],
    ["number", result.hasNumber],
    ["special", result.hasSpecial],
  ];
  return checks.filter(([, met]) => !met).map(([requirement]) => requirement);
}

// Mismatch shown when leaving either password field: only once both fields have text, so an
// empty field is left for the submit validation.
export function isConfirmPasswordMismatch(password: string, confirmation: string): boolean {
  return password.length > 0 && confirmation.length > 0 && password !== confirmation;
}

// Editing the new password clears the mismatch as soon as both fields hold the same text.
export function passwordsMatch(password: string, confirmation: string): boolean {
  return confirmation.length > 0 && password === confirmation;
}
