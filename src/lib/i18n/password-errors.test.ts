import { afterAll, beforeAll, describe, expect, it } from "vitest";
import i18next from "@/lib/i18n";
import { getInvalidFields } from "@/lib/api/validation-errors";
import { getMissingPasswordRequirements, isConfirmPasswordMismatch, passwordsMatch } from "@/lib/utils/password";
import { getChangePasswordError, getPasswordPolicyMessage } from "./password-errors";

describe("password policy errors", () => {
  beforeAll(async () => {
    await i18next.changeLanguage("es");
  });

  it("lists the missing requirements", () => {
    expect(getMissingPasswordRequirements("abcdefgh")).toEqual(["upper", "number", "special"]);
    expect(getMissingPasswordRequirements("Abcdefg1!")).toEqual([]);
  });

  it("describes what the password is missing", () => {
    expect(getPasswordPolicyMessage("abcdefgh")).toBe(
      "A tu contraseña le falta: una mayúscula, un número y un carácter especial (ej: ! @ # $)."
    );
    expect(getPasswordPolicyMessage("Abcdefg1!")).toBeNull();
  });
});

describe("isConfirmPasswordMismatch", () => {
  it("flags different passwords only when both have text", () => {
    expect(isConfirmPasswordMismatch("Abcdefg1!", "Abcdefg2!")).toBe(true);
    expect(isConfirmPasswordMismatch("Abcdefg1!", "Abcdefg1!")).toBe(false);
    expect(isConfirmPasswordMismatch("Abcdefg1!", "")).toBe(false);
    expect(isConfirmPasswordMismatch("", "Abcdefg1!")).toBe(false);
  });
});

describe("passwordsMatch", () => {
  it("is true only when the confirmation has text and equals the password", () => {
    expect(passwordsMatch("Abcdefg1!", "Abcdefg1!")).toBe(true);
    expect(passwordsMatch("Abcdefg1!", "Abcdefg2!")).toBe(false);
    expect(passwordsMatch("", "")).toBe(false);
  });
});

describe("getChangePasswordError", () => {
  afterAll(async () => {
    await i18next.changeLanguage("es");
  });

  it("maps INVALID_CURRENT_PASSWORD to the current password field, in es and en", async () => {
    const details = { code: "INVALID_CURRENT_PASSWORD" };
    expect(getChangePasswordError(details, "Abcdefg1!")).toEqual({
      field: "currentPassword",
      message: "La contraseña actual no es correcta.",
    });

    await i18next.changeLanguage("en");
    expect(getChangePasswordError(details, "Abcdefg1!").message).toBe("Your current password is not correct.");
    await i18next.changeLanguage("es");
  });

  it("puts a rejected new password under its field", () => {
    const details = [{ path: ["body", "newPassword"], message: "Password must include at least one number" }];
    expect(getChangePasswordError(details, "abcdefgh!")).toEqual({
      field: "newPassword",
      message: "A tu contraseña le falta: una mayúscula y un número.",
    });
  });

  it("falls back to a translated form error, never the raw backend message", () => {
    expect(getChangePasswordError(undefined, "Abcdefg1!")).toEqual({
      field: "form",
      message: "No pudimos completar la operación. Probá de nuevo en unos minutos.",
    });
    expect(getChangePasswordError({ code: "RATE_LIMITED", retryAfterSeconds: 120 }, "Abcdefg1!").field).toBe("form");
  });
});

describe("getInvalidFields", () => {
  it("reads field names from the backend validation issues", () => {
    const details = [
      { path: ["body", "password"], message: "Password must include at least one number" },
      { path: ["body", "password"], message: "Password must include at least one special character" },
      { path: ["body", "firstName"], message: "Required" },
    ];
    expect(getInvalidFields(details)).toEqual(["password", "firstName"]);
  });

  it("ignores other error details", () => {
    expect(getInvalidFields({ code: "RATE_LIMITED" })).toEqual([]);
    expect(getInvalidFields(undefined)).toEqual([]);
  });
});
