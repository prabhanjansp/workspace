import { env } from '../../config/env.js';
import { estimateTokenCount } from './ai.chunking.js';
import { computeDeterministicEmbedding, cosineSimilarity, tokenizeForEmbedding } from './ai.embeddings.js';
import type {
  AiCitationDto,
  AiSummaryMode,
  AiTone,
  AiWriteMode,
  ExtractedTaskDto,
} from './ai.types.js';

export interface ProviderGenerationResult<T> {
  data: T;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  provider: string;
  model: string;
}

export interface SummarizePromptInput {
  title: string;
  content: string;
  mode: AiSummaryMode;
  maxPoints: number;
}

export interface SummarizeOutput {
  summary: string;
  keyPoints: string[];
  decisions: string[];
  openQuestions: string[];
}

export interface WriteAssistPromptInput {
  title: string;
  content: string;
  mode: AiWriteMode;
  tone: AiTone;
  instruction?: string;
  selectedText?: string;
}

export interface WriteAssistOutput {
  generatedText: string;
  paragraphs: string[];
}

export interface OrganizeCandidate {
  id: string;
  title: string;
  plainText: string;
}

export interface OrganizePromptInput {
  pageId: string;
  title: string;
  content: string;
  candidates: OrganizeCandidate[];
  maxSuggestions: number;
}

export interface OrganizeOutput {
  suggestedParentId: string | null;
  suggestedParentTitle: string | null;
  suggestedTags: string[];
  synopsis: string;
  confidence: number;
  rationale: string;
  candidateParents: Array<{ id: string; title: string; similarity: number }>;
}

export interface AiProvider {
  readonly name: string;
  readonly model: string;
  summarize(input: SummarizePromptInput): Promise<ProviderGenerationResult<SummarizeOutput>>;
  extractTasks(input: {
    title: string;
    content: string;
    maxTasks: number;
  }): Promise<ProviderGenerationResult<ExtractedTaskDto[]>>;
  writeAssist(input: WriteAssistPromptInput): Promise<ProviderGenerationResult<WriteAssistOutput>>;
  answerRag(input: {
    query: string;
    citations: AiCitationDto[];
  }): Promise<ProviderGenerationResult<string>>;
  organizePage(input: OrganizePromptInput): Promise<ProviderGenerationResult<OrganizeOutput>>;
}

export function estimateCostUsd(model: string, promptTokens: number, completionTokens: number): number {
  if (model.startsWith('local-')) {
    return 0;
  }
  // Standard API estimate (~$0.15/1M input, ~$0.60/1M output tokens for mini-tier models)
  const cost = (promptTokens * 0.00000015) + (completionTokens * 0.0000006);
  return Number(cost.toFixed(6));
}

/**
 * Evaluates how well a synthesized RAG answer reflects cited workspace sources (0.0 to 1.0).
 */
export function evaluateRagGrounding(answer: string, citations: AiCitationDto[]): number {
  if (citations.length === 0) {
    return 0;
  }

  const citationHits = citations.filter((c) => answer.includes(`[${c.index}]`)).length;
  const citationCoverage = citationHits / citations.length;

  const answerTokens = new Set(tokenizeForEmbedding(answer));
  const sourceTokens = new Set(
    citations.flatMap((c) => tokenizeForEmbedding(`${c.pageTitle} ${c.excerpt}`)),
  );
  let overlapCount = 0;
  for (const tok of answerTokens) {
    if (sourceTokens.has(tok)) {
      overlapCount += 1;
    }
  }
  const lexicalSupport = answerTokens.size > 0 ? Math.min(1, overlapCount / Math.min(answerTokens.size, 18)) : 0;
  const avgVectorSim =
    citations.reduce((acc, c) => acc + Math.max(0, Math.min(1, c.similarity)), 0) / citations.length;

  const score = 0.45 * citationCoverage + 0.35 * lexicalSupport + 0.2 * avgVectorSim;
  return Number(Math.max(0, Math.min(1, score)).toFixed(2));
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[-*•]\s*/, '').trim())
    .filter((s) => s.length >= 8);
}

function buildTokenFrequencies(sentences: string[]): Map<string, number> {
  const freq = new Map<string, number>();
  for (const s of sentences) {
    for (const token of tokenizeForEmbedding(s)) {
      freq.set(token, (freq.get(token) ?? 0) + 1);
    }
  }
  return freq;
}

function scoreSentence(
  sentence: string,
  idx: number,
  total: number,
  freq: Map<string, number>,
  titleTokens: Set<string>,
): number {
  const tokens = tokenizeForEmbedding(sentence);
  if (tokens.length === 0) return 0;

  let score = 0;
  for (const token of tokens) {
    score += freq.get(token) ?? 0;
    if (titleTokens.has(token)) score += 1.5;
  }
  const normalized = score / Math.sqrt(tokens.length + 1);
  const positionBoost = idx === 0 ? 1.35 : idx === total - 1 ? 1.1 : 1.0;
  return normalized * positionBoost;
}

const ACTION_VERBS = new Set([
  'implement',
  'create',
  'build',
  'update',
  'fix',
  'review',
  'deploy',
  'test',
  'verify',
  'audit',
  'schedule',
  'contact',
  'migrate',
  'document',
  'publish',
  'prepare',
  'configure',
  'complete',
  'finalize',
  'investigate',
]);

function inferPriority(line: string): 'High' | 'Medium' | 'Low' {
  const lower = line.toLowerCase();
  if (/\b(urgent|blocker|critical|asap|p0|high priority|immediately)\b/.test(lower)) {
    return 'High';
  }
  if (/\b(optional|nice to have|backlog|low priority|later|someday)\b/.test(lower)) {
    return 'Low';
  }
  return 'Medium';
}

function extractAssigneeHint(line: string): string | null {
  const mentionMatch = line.match(/@([a-zA-Z0-9._-]{2,32})/);
  if (mentionMatch?.[1]) return mentionMatch[1];
  const ownerMatch = line.match(/\b(?:owner|assignee)\s*:\s*([a-zA-Z0-9._ -]{2,32})/i);
  return ownerMatch?.[1]?.trim() ?? null;
}

function extractDueHint(line: string): string | null {
  const match = line.match(
    /\b(?:by|before|due)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|eod|eow|next week|\d{4}-\d{2}-\d{2})/i,
  );
  return match?.[1] ?? null;
}

export class DeterministicAiProvider implements AiProvider {
  readonly name = 'deterministic';
  readonly model = 'local-extractive-v1';

  async summarize(
    input: SummarizePromptInput,
  ): Promise<ProviderGenerationResult<SummarizeOutput>> {
    const cleanBody = input.content.trim();
    const sentences = splitSentences(cleanBody);
    const titleTokens = new Set(tokenizeForEmbedding(input.title));
    const freq = buildTokenFrequencies(sentences);

    const ranked = sentences
      .map((s, idx) => ({
        sentence: s,
        idx,
        score: scoreSentence(s, idx, sentences.length, freq, titleTokens),
      }))
      .sort((a, b) => b.score - a.score);

    const selected = ranked
      .slice(0, input.maxPoints)
      .sort((a, b) => a.idx - b.idx)
      .map((r) => r.sentence);

    const decisions = sentences.filter((s) =>
      /\b(decided|decision|approved|agreed|chosen|confirmed|ship|launch)\b/i.test(s),
    );
    const openQuestions = sentences.filter(
      (s) => s.includes('?') || /\b(open question|tbd|pending|clarify|blocker)\b/i.test(s),
    );

    let summary: string;
    if (selected.length === 0) {
      summary = `${input.title} contains brief notes without extended prose yet.`;
    } else if (input.mode === 'meeting_notes') {
      summary = `Meeting Notes for "${input.title}": ${selected.slice(0, 2).join(' ')}`;
    } else {
      summary = selected.slice(0, 2).join(' ');
    }

    const result: SummarizeOutput = {
      summary,
      keyPoints: selected,
      decisions: decisions.slice(0, 5),
      openQuestions: openQuestions.slice(0, 5),
    };

    const promptTokens = estimateTokenCount(`${input.title}\n${cleanBody}`);
    const completionTokens = estimateTokenCount(JSON.stringify(result));
    return {
      data: result,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      provider: this.name,
      model: this.model,
    };
  }

  async extractTasks(input: {
    title: string;
    content: string;
    maxTasks: number;
  }): Promise<ProviderGenerationResult<ExtractedTaskDto[]>> {
    const lines = input.content
      .replace(/\r\n/g, '\n')
      .split('\n')
      .flatMap((line) =>
        line
          .split(
            /(?=(?:^|\s)(?:-\s*\[ ?\]|\*\s*\[ ?\]|TODO:|ACTION(?:\s+ITEM)?:|NEXT STEP:))|(?<=[.!?])\s+(?=[A-Z*•-])/g,
          )
          .map((segment) => segment.trim()),
      )
      .filter(Boolean);

    const tasks: ExtractedTaskDto[] = [];
    const seenTitles = new Set<string>();

    for (const rawLine of lines) {
      if (tasks.length >= input.maxTasks) break;

      const isExplicitTodo =
        /^(?:[-*]\s*\[ ?\]|todo:|action(?:\s+item)?:|next step:)/i.test(rawLine);
      const cleaned = rawLine
        .replace(/^(?:[-*•]\s*\[[ xX]?\]|[-*•]|TODO:|ACTION(?:\s+ITEM)?:|NEXT STEP:)\s*/i, '')
        .trim();

      if (cleaned.length < 6) continue;

      const normalizedForVerb = cleaned.replace(
        /^(?:urgent|critical|blocker|optional|high priority|low priority)\s*:\s*/i,
        '',
      );
      const firstWord =
        normalizedForVerb.split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, '') ?? '';
      const hasActionSignal =
        isExplicitTodo ||
        ACTION_VERBS.has(firstWord) ||
        /\b(?:need to|must|should|action|follow up|todo)\b/i.test(cleaned);

      if (!hasActionSignal) continue;

      const dedupKey = cleaned.toLowerCase();
      if (seenTitles.has(dedupKey)) continue;
      seenTitles.add(dedupKey);

      const cleanTitle = cleaned
        .replace(/@[a-zA-Z0-9._-]{2,32}/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140);

      tasks.push({
        title: cleanTitle || cleaned.slice(0, 140),
        priority: inferPriority(rawLine),
        assigneeHint: extractAssigneeHint(rawLine),
        dueHint: extractDueHint(rawLine),
        sourceExcerpt: rawLine.slice(0, 180),
      });
    }

    const promptTokens = estimateTokenCount(`${input.title}\n${input.content}`);
    const completionTokens = estimateTokenCount(JSON.stringify(tasks));
    return {
      data: tasks,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      provider: this.name,
      model: this.model,
    };
  }

  async writeAssist(
    input: WriteAssistPromptInput,
  ): Promise<ProviderGenerationResult<WriteAssistOutput>> {
    const sourceText = (input.selectedText?.trim() || input.content.trim() || input.title).trim();
    const sentences = splitSentences(sourceText);
    const topicHint = input.instruction?.trim() || input.title;
    let paragraphs: string[] = [];

    switch (input.mode) {
      case 'shorten': {
        const concise = sentences.slice(0, Math.max(1, Math.ceil(sentences.length / 2))).join(' ');
        paragraphs = [concise || sourceText.slice(0, 220)];
        break;
      }
      case 'expand': {
        const base = sentences.slice(0, 3).join(' ') || sourceText;
        paragraphs = [
          base,
          `Implementation details for ${topicHint} should define clear owners, verifiable milestones, and edge-case failure checks before rollout.`,
          'Next milestones can be tracked sequentially using a structured table view alongside team review comments.',
        ];
        break;
      }
      case 'fix_grammar': {
        const normalized = sourceText
          .split(/\n+/)
          .map((line) => {
            const trimmed = line.replace(/\s+/g, ' ').trim();
            if (!trimmed) return '';
            const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
            return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
          })
          .filter(Boolean);
        paragraphs = normalized.length > 0 ? normalized : [sourceText];
        break;
      }
      case 'change_tone': {
        const tonePrefix: Record<AiTone, string> = {
          professional: 'Executive Summary:',
          concise: 'Key Takeaways:',
          technical: 'Engineering Specification:',
          friendly: 'Team Update:',
        };
        const core = sentences.slice(0, 3).join(' ') || sourceText;
        paragraphs = [`${tonePrefix[input.tone]} ${core}`];
        break;
      }
      case 'rewrite': {
        const core = sentences.slice(0, 4).join(' ') || sourceText;
        paragraphs = [
          `${input.title}: ${core}`,
          ...(input.instruction
            ? [`Aligned with focus: ${input.instruction.trim()}.`]
            : []),
        ];
        break;
      }
      case 'continue':
      default: {
        const focus = input.instruction?.trim() || input.title;
        paragraphs = [
          `Continuing "${focus}": prioritize verifiable acceptance criteria, document trade-offs concisely, and link supporting pages for team visibility.`,
          'Recommended follow-up: review open questions in the comments panel and assign explicit target owners.',
        ];
        break;
      }
    }

    const generatedText = paragraphs.join('\n\n');
    const promptTokens = estimateTokenCount(`${input.title}\n${sourceText}\n${input.instruction ?? ''}`);
    const completionTokens = estimateTokenCount(generatedText);
    return {
      data: { generatedText, paragraphs },
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      provider: this.name,
      model: this.model,
    };
  }

  async answerRag(input: {
    query: string;
    citations: AiCitationDto[];
  }): Promise<ProviderGenerationResult<string>> {
    const promptTokens = estimateTokenCount(
      `${input.query}\n${input.citations.map((c) => c.excerpt).join('\n')}`,
    );

    if (input.citations.length === 0) {
      const fallback =
        'No matching authorized pages were found in this workspace for your question.';
      return {
        data: fallback,
        promptTokens,
        completionTokens: estimateTokenCount(fallback),
        totalTokens: promptTokens + estimateTokenCount(fallback),
        provider: this.name,
        model: this.model,
      };
    }

    const lead = input.citations[0]!;
    const lines = [
      `Based on your workspace notes (primarily "${lead.pageTitle}" [${lead.index}]), here is the grounded answer to "${input.query}":`,
      ...input.citations.map(
        (c) => `- **${c.pageTitle}** [${c.index}]: ${c.excerpt}`,
      ),
    ];
    const answer = lines.join('\n');
    const completionTokens = estimateTokenCount(answer);

    return {
      data: answer,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      provider: this.name,
      model: this.model,
    };
  }

  async organizePage(
    input: OrganizePromptInput,
  ): Promise<ProviderGenerationResult<OrganizeOutput>> {
    const pageVector = computeDeterministicEmbedding(`${input.title}\n${input.content}`);
    const pageTokens = tokenizeForEmbedding(`${input.title} ${input.content}`);

    const scoredCandidates = input.candidates
      .filter((c) => c.id !== input.pageId)
      .map((candidate) => {
        const candVec = computeDeterministicEmbedding(`${candidate.title}\n${candidate.plainText}`);
        const sim = cosineSimilarity(pageVector, candVec);
        return {
          id: candidate.id,
          title: candidate.title,
          similarity: Number(sim.toFixed(3)),
        };
      })
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, input.maxSuggestions);

    const best = scoredCandidates[0];
    const suggestedParentId = best && best.similarity >= 0.14 ? best.id : null;
    const suggestedParentTitle = suggestedParentId && best ? best.title : null;

    const counts = new Map<string, number>();
    for (const tok of pageTokens) {
      counts.set(tok, (counts.get(tok) ?? 0) + 1);
    }
    const suggestedTags = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([tag]) => tag);

    const sentences = splitSentences(input.content);
    const synopsis =
      sentences[0] ?? `${input.title} workspace note ready for categorization.`;

    const output: OrganizeOutput = {
      suggestedParentId,
      suggestedParentTitle,
      suggestedTags,
      synopsis,
      confidence: best ? Math.min(0.95, Math.max(0.25, best.similarity)) : 0.4,
      rationale: suggestedParentTitle
        ? `Shares topic terminology and semantic similarity (${best?.similarity ?? 0}) with "${suggestedParentTitle}".`
        : 'Best kept as a top-level workspace root page based on distinct topic terminology.',
      candidateParents: scoredCandidates,
    };

    const promptTokens = estimateTokenCount(`${input.title}\n${input.content}`);
    const completionTokens = estimateTokenCount(JSON.stringify(output));
    return {
      data: output,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      provider: this.name,
      model: this.model,
    };
  }
}

export class OpenAiCompatibleProvider implements AiProvider {
  readonly name = 'openai';
  readonly model = env.AI_CHAT_MODEL;
  private readonly fallback = new DeterministicAiProvider();

  private async completeChat(
    systemPrompt: string,
    userPrompt: string,
    temperature = 0.2,
  ): Promise<{ text: string; promptTokens: number; completionTokens: number } | null> {
    if (!env.AI_API_KEY) return null;
    const baseUrl = (env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');

    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.AI_API_KEY}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) return null;

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const text = json.choices?.[0]?.message?.content?.trim();
      if (!text) return null;

      return {
        text,
        promptTokens: json.usage?.prompt_tokens ?? estimateTokenCount(systemPrompt + userPrompt),
        completionTokens: json.usage?.completion_tokens ?? estimateTokenCount(text),
      };
    } catch {
      return null;
    }
  }

  async summarize(
    input: SummarizePromptInput,
  ): Promise<ProviderGenerationResult<SummarizeOutput>> {
    const prompt = `Summarize the following ${input.mode === 'meeting_notes' ? 'meeting notes' : 'document'} titled "${input.title}". Return strict JSON: {"summary":"...","keyPoints":["..."],"decisions":["..."],"openQuestions":["..."]} with up to ${input.maxPoints} keyPoints.\n\nContent:\n${input.content.slice(0, 12000)}`;
    const completion = await this.completeChat(
      'You are WorkSpace AI. Output strict valid JSON only without markdown fences.',
      prompt,
    );
    if (completion) {
      try {
        const parsed = JSON.parse(completion.text) as Partial<SummarizeOutput>;
        if (parsed.summary && Array.isArray(parsed.keyPoints)) {
          return {
            data: {
              summary: parsed.summary,
              keyPoints: parsed.keyPoints.slice(0, input.maxPoints),
              decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
              openQuestions: Array.isArray(parsed.openQuestions) ? parsed.openQuestions : [],
            },
            promptTokens: completion.promptTokens,
            completionTokens: completion.completionTokens,
            totalTokens: completion.promptTokens + completion.completionTokens,
            provider: this.name,
            model: this.model,
          };
        }
      } catch {
        // Fall through cleanly
      }
    }
    return this.fallback.summarize(input);
  }

  async extractTasks(input: {
    title: string;
    content: string;
    maxTasks: number;
  }): Promise<ProviderGenerationResult<ExtractedTaskDto[]>> {
    const prompt = `Extract up to ${input.maxTasks} concrete action items from "${input.title}". Return strict JSON array of objects: [{"title":"...","priority":"High|Medium|Low","assigneeHint":string|null,"dueHint":string|null,"sourceExcerpt":"..."}].\n\nContent:\n${input.content.slice(0, 12000)}`;
    const completion = await this.completeChat(
      'You are WorkSpace Task Extractor. Output strict valid JSON array only.',
      prompt,
    );
    if (completion) {
      try {
        const parsed = JSON.parse(completion.text) as ExtractedTaskDto[];
        if (Array.isArray(parsed)) {
          return {
            data: parsed.slice(0, input.maxTasks),
            promptTokens: completion.promptTokens,
            completionTokens: completion.completionTokens,
            totalTokens: completion.promptTokens + completion.completionTokens,
            provider: this.name,
            model: this.model,
          };
        }
      } catch {
        // Fall through cleanly
      }
    }
    return this.fallback.extractTasks(input);
  }

  async writeAssist(
    input: WriteAssistPromptInput,
  ): Promise<ProviderGenerationResult<WriteAssistOutput>> {
    const prompt = `Mode: ${input.mode}, Tone: ${input.tone}. Title: "${input.title}".${input.instruction ? ` Instruction: ${input.instruction}.` : ''}\n\nText:\n${(input.selectedText || input.content).slice(0, 8000)}`;
    const completion = await this.completeChat(
      'You are an editorial writing assistant inside WorkSpace. Return clean Markdown-free prose paragraphs.',
      prompt,
      0.4,
    );
    if (completion) {
      const paragraphs = completion.text
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean);
      return {
        data: { generatedText: completion.text, paragraphs },
        promptTokens: completion.promptTokens,
        completionTokens: completion.completionTokens,
        totalTokens: completion.promptTokens + completion.completionTokens,
        provider: this.name,
        model: this.model,
      };
    }
    return this.fallback.writeAssist(input);
  }

  async answerRag(input: {
    query: string;
    citations: AiCitationDto[];
  }): Promise<ProviderGenerationResult<string>> {
    if (input.citations.length === 0) {
      return this.fallback.answerRag(input);
    }
    const context = input.citations
      .map((c) => `[${c.index}] Page "${c.pageTitle}": ${c.excerpt}`)
      .join('\n\n');
    const completion = await this.completeChat(
      'Answer strictly using only the numbered WorkSpace sources provided. Cite relevant facts inline like [1]. If unsure, say so.',
      `Question: ${input.query}\n\nAuthorized Context:\n${context}`,
      0.1,
    );
    if (completion) {
      return {
        data: completion.text,
        promptTokens: completion.promptTokens,
        completionTokens: completion.completionTokens,
        totalTokens: completion.promptTokens + completion.completionTokens,
        provider: this.name,
        model: this.model,
      };
    }
    return this.fallback.answerRag(input);
  }

  async organizePage(
    input: OrganizePromptInput,
  ): Promise<ProviderGenerationResult<OrganizeOutput>> {
    return this.fallback.organizePage(input);
  }
}

export function resolveAiProvider(): AiProvider {
  if (
    env.AI_PROVIDER === 'deterministic' ||
    ((env.AI_PROVIDER === 'auto' || env.AI_PROVIDER === 'openai') && !env.AI_API_KEY)
  ) {
    return new DeterministicAiProvider();
  }
  return new OpenAiCompatibleProvider();
}
