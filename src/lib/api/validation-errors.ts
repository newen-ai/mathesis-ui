// Field names rejected by the backend request validation (400 "Validation failed"), whose details are
// the Zod issues, e.g. [{ path: ["body", "password"], message: "..." }]. Empty for any other error.
export function getInvalidFields(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  const fields = details.flatMap((issue) => {
    const path = (issue as { path?: unknown } | null)?.path;
    if (!Array.isArray(path)) return [];
    const field = path[path.length - 1];
    return typeof field === "string" ? [field] : [];
  });
  return [...new Set(fields)];
}
