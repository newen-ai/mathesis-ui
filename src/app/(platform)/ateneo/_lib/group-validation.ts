/**
 * Client-side validation for the create/edit group form. Limits mirror the backend schema
 * (mathesis-backend src/modules/ateneo/ateneo.schemas.ts `createAteneoGroupSchema` and
 * `updateAteneoGroupSchema`), which stays the source of truth.
 */
export const GROUP_NAME_MIN_LENGTH = 3;
export const GROUP_NAME_MAX_LENGTH = 120;
export const GROUP_DESCRIPTION_MAX_LENGTH = 1000;

export type GroupField = "name" | "description";

export type GroupErrors = Partial<Record<GroupField, string>>;

export const GROUP_FIELD_ORDER: GroupField[] = ["name", "description"];

export const GROUP_ERROR_MESSAGES = {
  nameLength: `El nombre debe tener entre ${GROUP_NAME_MIN_LENGTH} y ${GROUP_NAME_MAX_LENGTH} caracteres.`,
  descriptionRequired: "La descripción es obligatoria.",
  descriptionTooLong: `La descripción puede tener hasta ${GROUP_DESCRIPTION_MAX_LENGTH} caracteres.`
} as const;

type GroupInput = {
  name: string;
  description: string;
};

export function validateGroup(input: GroupInput): GroupErrors {
  const errors: GroupErrors = {};

  const nameLength = input.name.trim().length;
  if (nameLength < GROUP_NAME_MIN_LENGTH || nameLength > GROUP_NAME_MAX_LENGTH) {
    errors.name = GROUP_ERROR_MESSAGES.nameLength;
  }

  // The backend accepts an empty description, but the form has always required one.
  const descriptionLength = input.description.trim().length;
  if (descriptionLength === 0) {
    errors.description = GROUP_ERROR_MESSAGES.descriptionRequired;
  } else if (descriptionLength > GROUP_DESCRIPTION_MAX_LENGTH) {
    errors.description = GROUP_ERROR_MESSAGES.descriptionTooLong;
  }

  return errors;
}

export function firstInvalidGroupField(errors: GroupErrors): GroupField | undefined {
  return GROUP_FIELD_ORDER.find((field) => errors[field]);
}

type ValidationIssue = {
  path?: unknown;
};

/**
 * Maps backend validation issues (`details` of a 400 "Validation failed") to field errors,
 * so a rule the client missed still lands next to the right field.
 */
export function mapBackendGroupIssues(details: unknown): GroupErrors {
  if (!Array.isArray(details)) {
    return {};
  }

  const errors: GroupErrors = {};

  for (const raw of details) {
    if (!raw || typeof raw !== "object") continue;
    const issue = raw as ValidationIssue;
    if (!Array.isArray(issue.path) || issue.path[0] !== "body") continue;

    const field: unknown = issue.path[1];
    if (field === "name") {
      errors.name ??= GROUP_ERROR_MESSAGES.nameLength;
    } else if (field === "description") {
      errors.description ??= GROUP_ERROR_MESSAGES.descriptionTooLong;
    }
  }

  return errors;
}
