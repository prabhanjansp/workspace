import type { SnippetPart } from './search.api';

export function HighlightedSnippet({ parts }: { parts: SnippetPart[] }) {
  if (parts.length === 0) return null;

  return (
    <span className="text-xs text-ink-secondary">
      {parts.map((part, idx) =>
        part.highlighted ? (
          <mark
            key={idx}
            className="rounded bg-accent-soft px-0.5 font-semibold text-accent"
          >
            {part.text}
          </mark>
        ) : (
          <span key={idx}>{part.text}</span>
        ),
      )}
    </span>
  );
}
