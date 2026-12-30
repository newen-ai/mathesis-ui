// Topic hint for the day's word, shown above the board from the first try. Hidden when the word has none.
export function VerbumTheme({ theme, label }: { theme: string | null | undefined; label: string }) {
  const text = theme?.trim();

  if (!text) {
    return null;
  }

  return (
    <p className="text-center text-scale-2 text-[var(--text-secondary)]">
      {label}: <span className="font-semibold text-[var(--heading-primary)]">{text}</span>
    </p>
  );
}
