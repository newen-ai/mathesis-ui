import { describe, expect, it } from "vitest";
import {
  GROUP_DESCRIPTION_MAX_LENGTH,
  GROUP_ERROR_MESSAGES,
  GROUP_NAME_MAX_LENGTH,
  firstInvalidGroupField,
  mapBackendGroupIssues,
  validateGroup
} from "./group-validation";

describe("validateGroup", () => {
  it("accepts a valid group", () => {
    expect(validateGroup({ name: "Lógica", description: "Un grupo" })).toEqual({});
  });

  it("rejects names shorter than 3 characters after trimming", () => {
    expect(validateGroup({ name: "ab", description: "x" }).name).toBe(GROUP_ERROR_MESSAGES.nameLength);
    expect(validateGroup({ name: "  ab  ", description: "x" }).name).toBe(GROUP_ERROR_MESSAGES.nameLength);
    expect(validateGroup({ name: "", description: "x" }).name).toBe(GROUP_ERROR_MESSAGES.nameLength);
  });

  it("accepts names at the limits", () => {
    expect(validateGroup({ name: "abc", description: "x" }).name).toBeUndefined();
    expect(validateGroup({ name: "a".repeat(GROUP_NAME_MAX_LENGTH), description: "x" }).name).toBeUndefined();
  });

  it("rejects names longer than the backend maximum", () => {
    expect(validateGroup({ name: "a".repeat(GROUP_NAME_MAX_LENGTH + 1), description: "x" }).name).toBe(
      GROUP_ERROR_MESSAGES.nameLength
    );
  });

  it("requires a description and caps its length", () => {
    expect(validateGroup({ name: "abc", description: "   " }).description).toBe(GROUP_ERROR_MESSAGES.descriptionRequired);
    expect(validateGroup({ name: "abc", description: "a".repeat(GROUP_DESCRIPTION_MAX_LENGTH) }).description).toBeUndefined();
    expect(validateGroup({ name: "abc", description: "a".repeat(GROUP_DESCRIPTION_MAX_LENGTH + 1) }).description).toBe(
      GROUP_ERROR_MESSAGES.descriptionTooLong
    );
  });

  it("uses the backend limits in the messages", () => {
    expect(GROUP_ERROR_MESSAGES.nameLength).toBe("El nombre debe tener entre 3 y 120 caracteres.");
    expect(GROUP_ERROR_MESSAGES.descriptionTooLong).toBe("La descripción puede tener hasta 1000 caracteres.");
  });
});

describe("firstInvalidGroupField", () => {
  it("follows the form order", () => {
    expect(firstInvalidGroupField({ description: "x", name: "y" })).toBe("name");
    expect(firstInvalidGroupField({ description: "x" })).toBe("description");
    expect(firstInvalidGroupField({})).toBeUndefined();
  });
});

describe("mapBackendGroupIssues", () => {
  it("maps body issues to field errors", () => {
    const details = [
      { code: "too_small", path: ["body", "name"], minimum: 3 },
      { code: "too_big", path: ["body", "description"], maximum: 1000 }
    ];
    expect(mapBackendGroupIssues(details)).toEqual({
      name: GROUP_ERROR_MESSAGES.nameLength,
      description: GROUP_ERROR_MESSAGES.descriptionTooLong
    });
  });

  it("ignores issues that are not about a form field", () => {
    const details = [
      { code: "too_big", path: ["body", "rules"] },
      { code: "invalid_type", path: ["params", "groupId"] },
      null,
      "oops"
    ];
    expect(mapBackendGroupIssues(details)).toEqual({});
  });

  it("returns nothing when details is not a list", () => {
    expect(mapBackendGroupIssues(undefined)).toEqual({});
    expect(mapBackendGroupIssues({ code: "FORBIDDEN" })).toEqual({});
  });
});
