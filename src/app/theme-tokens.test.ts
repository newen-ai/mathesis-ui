import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");

// Custom properties declared anywhere in globals.css (light and dark blocks).
function definedTokens(): Set<string> {
  const css = readFileSync(join(SRC, "app/globals.css"), "utf8");
  return new Set(Array.from(css.matchAll(/(--[\w-]+)\s*:/g), (match) => match[1]));
}

// Tokens read with var(--x) and no fallback: an undefined one leaves the property empty.
function usedTokens(source: string): string[] {
  return Array.from(source.matchAll(/var\((--[\w-]+)\s*\)/g), (match) => match[1]);
}

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

describe("theme tokens", () => {
  it("no component uses the undefined --navy token (it renders a transparent button)", () => {
    const offenders = tsxFiles(SRC).filter((file) => usedTokens(readFileSync(file, "utf8")).includes("--navy"));

    expect(offenders).toEqual([]);
  });

  it.each(["app/registro/enviado/page.tsx", "app/account-deleted/page.tsx"])(
    "%s only uses tokens defined in globals.css",
    (file) => {
      const defined = definedTokens();
      const missing = usedTokens(readFileSync(join(SRC, file), "utf8")).filter((token) => !defined.has(token));

      expect(missing).toEqual([]);
    },
  );
});
