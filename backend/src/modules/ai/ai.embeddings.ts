import { env } from '../../config/env.js';
import { estimateTokenCount } from './ai.chunking.js';

export const EMBEDDING_DIM = 384;

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'but',
  'is',
  'are',
  'was',
  'were',
  'to',
  'of',
  'in',
  'on',
  'for',
  'with',
  'as',
  'by',
  'at',
  'from',
  'that',
  'this',
  'it',
  'be',
  'been',
  'can',
  'will',
  'how',
  'what',
  'when',
  'where',
  'who',
  'why',
  'which',
  'tell',
  'about',
  'me',
  'you',
  'your',
  'do',
  'does',
  'did',
  'has',
  'have',
  'had',
]);

function fnv1a32(input: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function normalizeToken(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.length > 4 && lower.endsWith('ing')) return lower.slice(0, -3);
  if (lower.length > 4 && lower.endsWith('ed')) return lower.slice(0, -2);
  if (lower.length > 3 && lower.endsWith('s')) return lower.slice(0, -1);
  return lower;
}

export function tokenizeForEmbedding(text: string): string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return matches
    .filter((tok) => tok.length > 1 && !STOP_WORDS.has(tok))
    .map(normalizeToken);
}

/**
 * Generates an L2-normalized 384-dimensional semantic vector using signed unigram,
 * bigram, and character-trigram feature hashing so cosine similarity works cleanly offline.
 */
export function computeDeterministicEmbedding(text: string): number[] {
  const vector = new Float64Array(EMBEDDING_DIM);
  const tokens = tokenizeForEmbedding(text);

  if (tokens.length === 0) {
    vector[0] = 1;
    return Array.from(vector);
  }

  const addFeature = (feature: string, weight: number) => {
    const idx = fnv1a32(feature, 0x811c9dc5) % EMBEDDING_DIM;
    const sign = (fnv1a32(feature, 0x9e3779b1) & 1) === 0 ? 1 : -1;
    vector[idx] = (vector[idx] ?? 0) + sign * weight;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    addFeature(`u:${token}`, 1.0);

    if (token.length >= 4) {
      for (let c = 0; c <= token.length - 3; c += 1) {
        addFeature(`c:${token.slice(c, c + 3)}`, 0.35);
      }
    }

    if (i + 1 < tokens.length) {
      addFeature(`b:${token}_${tokens[i + 1]!}`, 0.7);
    }
  }

  let normSq = 0;
  for (let i = 0; i < EMBEDDING_DIM; i += 1) {
    const val = vector[i] ?? 0;
    normSq += val * val;
  }

  if (normSq === 0) {
    vector[0] = 1;
    return Array.from(vector);
  }

  const invNorm = 1 / Math.sqrt(normSq);
  const normalized = new Array<number>(EMBEDDING_DIM);
  for (let i = 0; i < EMBEDDING_DIM; i += 1) {
    normalized[i] = Number(((vector[i] ?? 0) * invNorm).toFixed(6));
  }
  return normalized;
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function formatPgVectorLiteral(vector: readonly number[]): string {
  return `[${vector.map((v) => (Number.isFinite(v) ? v.toFixed(6) : '0')).join(',')}]`;
}

export async function generateEmbeddings(texts: string[]): Promise<{
  vectors: number[][];
  tokensUsed: number;
  provider: string;
  model: string;
}> {
  if (texts.length === 0) {
    return {
      vectors: [],
      tokensUsed: 0,
      provider: 'deterministic',
      model: 'local-hash-384',
    };
  }

  const shouldUseRemote =
    (env.AI_PROVIDER === 'openai' || (env.AI_PROVIDER === 'auto' && Boolean(env.AI_API_KEY))) &&
    Boolean(env.AI_API_KEY);

  if (shouldUseRemote && env.AI_API_KEY) {
    const baseUrl = (env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
    try {
      const response = await fetch(`${baseUrl}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.AI_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.AI_EMBEDDING_MODEL,
          input: texts,
          dimensions: EMBEDDING_DIM,
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (response.ok) {
        const json = (await response.json()) as {
          data?: Array<{ embedding: number[] }>;
          usage?: { total_tokens?: number };
        };
        if (json.data && json.data.length === texts.length) {
          return {
            vectors: json.data.map((d) => d.embedding.slice(0, EMBEDDING_DIM)),
            tokensUsed:
              json.usage?.total_tokens ?? texts.reduce((acc, t) => acc + estimateTokenCount(t), 0),
            provider: 'openai',
            model: env.AI_EMBEDDING_MODEL,
          };
        }
      }
    } catch {
      // Fall back gracefully to deterministic local embeddings if remote API is unreachable
    }
  }

  return {
    vectors: texts.map((text) => computeDeterministicEmbedding(text)),
    tokensUsed: texts.reduce((acc, text) => acc + estimateTokenCount(text), 0),
    provider: 'deterministic',
    model: 'local-hash-384',
  };
}
