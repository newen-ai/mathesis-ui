import { beforeAll, describe, expect, it } from "vitest";
import i18next from "@/lib/i18n";
import { getInvalidFields } from "@/lib/api/validation-errors";
import { getMissingPasswordRequirements } from "@/lib/utils/password";
import { getPasswordPolicyMessage } from "./password-errors";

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
