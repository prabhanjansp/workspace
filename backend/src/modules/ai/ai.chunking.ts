import crypto from 'node:crypto';

export interface DocumentChunkDraft {
  chunkIndex: number;
  heading: string | null;
  content: string;
  tokenCount: number;
  contentHash: string;
}

/**
 * Approximates subword token counts consistently across providers (~4 chars/token).
 */
export function estimateTokenCount(text: string): number {
  const normalized = text.trim();
  if (!normalized) {
    return 0;
  }
  return Math.max(1, Math.ceil(normalized.length / 4));
}

export function computeContentHash(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function splitLongSegment(segment: string, maxChars: number, overlapChars: number): string[] {
  if (segment.length <= maxChars) {
    return [segment];
  }

  const pieces: string[] = [];
  let cursor = 0;
  while (cursor < segment.length) {
    const end = Math.min(segment.length, cursor + maxChars);
    let breakAt = end;
    if (end < segment.length) {
      const lastSpace = segment.lastIndexOf(' ', end);
      if (lastSpace > cursor + Math.floor(maxChars * 0.5)) {
        breakAt = lastSpace;
      }
    }
    pieces.push(segment.slice(cursor, breakAt).trim());
    if (breakAt >= segment.length) {
      break;
    }
    cursor = Math.max(breakAt - overlapChars, cursor + 1);
  }
  return pieces.filter(Boolean);
}

/**
 * Splits a WorkSpace page into overlapping retrieval chunks paired with stable SHA-256 hashes.
 */
export function chunkPageContent(
  title: string,
  plainText: string,
  maxChars = 850,
  overlapChars = 120,
): DocumentChunkDraft[] {
  const cleanTitle = title.trim() || 'Untitled';
  const body = plainText.replace(/\r\n/g, '\n').trim();

  if (!body) {
    const content = `Page: ${cleanTitle}`;
    return [
      {
        chunkIndex: 0,
        heading: cleanTitle,
        content,
        tokenCount: estimateTokenCount(content),
        contentHash: computeContentHash(content),
      },
    ];
  }

  const rawBlocks = body
    .split(/\n{1,}/)
    .map((line) => line.trim())
    .filter(Boolean);

  const rawChunks: string[] = [];
  let currentBuffer = `Title: ${cleanTitle}`;

  for (const block of rawBlocks) {
    if (block.length > maxChars) {
      if (currentBuffer.trim()) {
        rawChunks.push(currentBuffer.trim());
        currentBuffer = '';
      }
      const splitPieces = splitLongSegment(block, maxChars, overlapChars);
      for (const piece of splitPieces) {
        rawChunks.push(`${cleanTitle}: ${piece}`);
      }
      continue;
    }

    const candidate = currentBuffer ? `${currentBuffer}\n${block}` : `${cleanTitle}\n${block}`;
    if (candidate.length > maxChars && currentBuffer) {
      rawChunks.push(currentBuffer.trim());
      const tailOverlap = currentBuffer.slice(-Math.min(overlapChars, currentBuffer.length)).trim();
      currentBuffer = tailOverlap ? `${cleanTitle}\n${tailOverlap}\n${block}` : `${cleanTitle}\n${block}`;
    } else {
      currentBuffer = candidate;
    }
  }

  if (currentBuffer.trim()) {
    rawChunks.push(currentBuffer.trim());
  }

  return rawChunks.map((content, chunkIndex) => ({
    chunkIndex,
    heading: cleanTitle,
    content,
    tokenCount: estimateTokenCount(content),
    contentHash: computeContentHash(content),
  }));
}
