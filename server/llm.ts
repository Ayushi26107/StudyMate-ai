import { GoogleGenAI } from '@google/genai';

export class LLMNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LLMNotConfiguredError';
  }
}

export class LLMProviderError extends Error {
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'LLMProviderError';
    this.statusCode = statusCode;
  }
  statusCode: number;
}

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface ChatTurn {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface MultimodalAttachment {
  type: 'image' | 'document';
  mimeType: string;
  dataBase64: string;
  name?: string;
}

export interface JsonResponseFormat {
  type: 'text';
  mime_type: 'application/json';
  schema?: Record<string, unknown>;
}

export interface WebSource {
  url: string;
  title?: string;
}

export interface GenerationOptions {
  model?: string;
  thinkingLevel?: ThinkingLevel;
  responseFormat?: JsonResponseFormat;
  attachments?: MultimodalAttachment[];
  enableWebSearch?: boolean;
  priorSteps?: unknown[];
}

interface ProviderDefaults {
  baseUrl: string;
  model: string;
}

const PROVIDER_DEFAULTS: Record<string, ProviderDefaults> = {
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-3.5-flash-lite',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
  },
  ollama: {
    baseUrl: 'http://localhost:11434/v1',
    model: 'llama3.2',
  },
};

const VALID_GEMINI_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
]);

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey = '';

function getGeminiClient(apiKey: string): GoogleGenAI {
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiKey = apiKey;
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGeminiClient;
}

function looksLikeGeminiKey(key: string): boolean {
  return key.startsWith('AIza') || key.startsWith('AQ.');
}

function resolveConfig(overrideModel?: string) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const llmKey = process.env.LLM_API_KEY?.trim() || '';
  const rawProvider = process.env.LLM_PROVIDER?.trim().toLowerCase() || '';
  const rawModel = (overrideModel || process.env.LLM_MODEL || '').trim();

  // Route to Google Gemini whenever GEMINI_API_KEY is present OR LLM_API_KEY is a Google/Gemini key (AQ. / AIza)
  const isGeminiKey = Boolean(geminiKey) || looksLikeGeminiKey(llmKey);
  let provider = rawProvider || 'gemini';
  if (isGeminiKey || !rawProvider) {
    provider = 'gemini';
  }

  let apiKey = '';
  if (provider === 'gemini') {
    apiKey = geminiKey || llmKey;
  } else {
    apiKey = llmKey;
  }

  const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.gemini;
  let model = rawModel || defaults.model;
  if (provider === 'gemini' && !VALID_GEMINI_MODELS.has(model)) {
    model = 'gemini-3.5-flash-lite';
  }

  const baseUrl = (process.env.LLM_BASE_URL?.trim() || defaults.baseUrl).replace(/\/+$/, '');
  const timeoutMs = Math.max(10000, Number(process.env.LLM_TIMEOUT_SECONDS || 90) * 1000);
  const configured = Boolean(apiKey) || provider === 'ollama';

  return { provider, apiKey, model, baseUrl, timeoutMs, configured };
}

export const AVAILABLE_GEMINI_MODELS = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Flash Lite (Fast)',
    description: 'Near-instant responses for quick notes, chat, and active recall.',
  },
  {
    id: 'gemini-helium',
    label: 'Helium (Deep Reasoning)',
    description: 'Balanced frontier intelligence for dense PDFs, diagrams, and tough STEM proofs.',
  },
];

export function getLLMStatus() {
  const cfg = resolveConfig();
  return {
    configured: cfg.configured,
    provider: cfg.provider,
    model: cfg.model,
    available_models: cfg.provider === 'gemini' ? AVAILABLE_GEMINI_MODELS : [{ id: cfg.model, label: cfg.model, description: 'Configured model' }],
    requires_api_key: cfg.provider !== 'ollama',
    setup_hint: cfg.configured
      ? null
      : 'Connect a Gemini API key in Settings > Secrets to enable live AI responses.',
  };
}

function splitMessages(messages: ChatTurn[]): {
  systemInstruction: string;
  turns: Array<{ role: 'user' | 'assistant'; content: string }>;
} {
  const systemInstruction = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');
  const turns = messages
    .filter((m): m is { role: 'user' | 'assistant'; content: string } => m.role !== 'system');
  return { systemInstruction, turns };
}

type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'document'; mime_type: string; data: string };

function buildInteractionsInput(
  turns: Array<{ role: 'user' | 'assistant'; content: string }>,
  attachments: MultimodalAttachment[] = []
) {
  const validAttachments: ContentBlock[] = attachments
    .filter((a) => Boolean(a.dataBase64 && a.mimeType))
    .map((a) =>
      a.type === 'image'
        ? { type: 'image' as const, mime_type: a.mimeType, data: a.dataBase64 }
        : { type: 'document' as const, mime_type: a.mimeType, data: a.dataBase64 }
    );

  if (turns.length === 1 && turns[0].role === 'user') {
    if (validAttachments.length === 0) {
      return turns[0].content;
    }
    return [
      ...validAttachments,
      { type: 'text' as const, text: turns[0].content },
    ];
  }

  return turns.map((t, idx) => {
    const isLastUser = idx === turns.length - 1 && t.role === 'user';
    if (t.role === 'user') {
      const blocks: ContentBlock[] = isLastUser
        ? [...validAttachments, { type: 'text' as const, text: t.content }]
        : [{ type: 'text' as const, text: t.content }];
      return { type: 'user_input' as const, content: blocks };
    }
    return { type: 'model_output' as const, content: [{ type: 'text' as const, text: t.content }] };
  });
}

function normalizeThinkingLevel(level: string | undefined, model: string): ThinkingLevel {
  const normalized = (level || 'minimal').toLowerCase();
  if (normalized === 'minimal' && model !== 'gemini-helium' && model !== 'gemini-3.5-flash-lite') {
    return 'low';
  }
  if (normalized === 'minimal' || normalized === 'low' || normalized === 'medium' || normalized === 'high') {
    return normalized;
  }
  return 'minimal';
}

function isRecitationError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('recitation') || msg.includes('copyright');
}

function mapGeminiError(err: unknown): LLMProviderError {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || /\b403\b/.test(message)) {
    return new LLMProviderError(
      'Unable to authenticate with Gemini. Please check your API key in Settings > Secrets.',
      403
    );
  }
  if (message.includes('RESOURCE_EXHAUSTED') || /\b429\b/.test(message)) {
    return new LLMProviderError(
      'Gemini quota exceeded for the current key. Try again shortly or select a higher-quota key in Settings > Secrets.',
      429
    );
  }
  if (message.includes('NOT_FOUND') || /\b404\b/.test(message)) {
    return new LLMProviderError(`Configured model not found: ${message.slice(0, 220)}`, 404);
  }
  if (isRecitationError(err)) {
    return new LLMProviderError(
      'That topic triggered a content similarity filter. Please rephrase slightly or ask for a summary with original examples.',
      422
    );
  }
  return new LLMProviderError(`AI request failed: ${message.slice(0, 260)}`, 502);
}

function isTransientError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('fetch failed')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface CompletionResult {
  text: string;
  steps?: unknown[];
  webSources?: WebSource[];
  model: string;
  latencyMs: number;
}

export function extractWebSources(steps: unknown): WebSource[] {
  if (!Array.isArray(steps)) return [];
  const seen = new Set<string>();
  const sources: WebSource[] = [];
  for (const step of steps) {
    const s = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (s?.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 8);
}

const ORIGINALITY_SUFFIX =
  '\n\nIMPORTANT: Write completely original, freshly paraphrased explanations in your own words with original examples. Never quote or recite textbook passages verbatim.';

export async function generateChatCompletionFull(
  messages: ChatTurn[],
  options: GenerationOptions = {},
  attempt = 0
): Promise<CompletionResult> {
  const cfg = resolveConfig(options.model);
  if (!cfg.configured) {
    throw new LLMNotConfiguredError(
      'AI is not configured yet. Add your Gemini API key in Settings > Secrets to enable live responses.'
    );
  }

  if (cfg.provider === 'gemini') {
    const ai = getGeminiClient(cfg.apiKey);
    const { systemInstruction, turns } = splitMessages(messages);
    const thinkingLevel = normalizeThinkingLevel(options.thinkingLevel, cfg.model);

    const effectiveSystem = attempt > 0
      ? `${systemInstruction}${ORIGINALITY_SUFFIX}`
      : systemInstruction;

    const requestBody: Record<string, unknown> = {
      model: cfg.model,
      input: buildInteractionsInput(turns, options.attachments),
      store: false,
      generation_config: {
        thinking_level: thinkingLevel,
      },
    };
    if (effectiveSystem) {
      requestBody.system_instruction = effectiveSystem;
    }
    if (options.responseFormat) {
      requestBody.response_format = options.responseFormat;
    }
    if (options.enableWebSearch) {
      requestBody.tools = [{ type: 'google_search' }];
    }

    const startedAt = Date.now();
    try {
      const interaction = await ai.interactions.create(
        requestBody as unknown as Parameters<typeof ai.interactions.create>[0]
      );
      const typed = interaction as { output_text?: string; steps?: unknown[] };
      const out = typed.output_text?.trim();
      if (!out) {
        throw new LLMProviderError('Gemini returned an empty response.', 502);
      }
      const webSources = options.enableWebSearch ? extractWebSources(typed.steps) : [];
      return {
        text: out,
        steps: typed.steps,
        webSources: webSources.length > 0 ? webSources : undefined,
        model: cfg.model,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      if (attempt === 0 && isRecitationError(err)) {
        return generateChatCompletionFull(messages, options, 1);
      }
      if (attempt < 2 && isTransientError(err)) {
        await sleep(350 * (attempt + 1) + Math.floor(Math.random() * 150));
        return generateChatCompletionFull(messages, options, attempt + 1);
      }
      if (err instanceof LLMProviderError) throw err;
      throw mapGeminiError(err);
    }
  }

  // OpenAI-compatible fallback (openai, groq, openrouter, ollama)
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.model,
        messages,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new LLMProviderError(`LLM provider error (${res.status}): ${text.slice(0, 300)}`, res.status);
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const out = data.choices?.[0]?.message?.content?.trim();
    if (!out) throw new LLMProviderError('LLM provider returned an empty response.', 502);
    return { text: out, model: cfg.model, latencyMs: 0 };
  } catch (err) {
    if (err instanceof LLMProviderError) throw err;
    throw new LLMProviderError(err instanceof Error ? err.message : 'LLM request failed.', 502);
  } finally {
    clearTimeout(timer);
  }
}

export async function generateChatCompletion(
  messages: ChatTurn[],
  options: GenerationOptions = {}
): Promise<string> {
  const result = await generateChatCompletionFull(messages, options);
  return result.text;
}

export async function streamChatCompletion(
  messages: ChatTurn[],
  options: {
    model?: string;
    thinkingLevel?: ThinkingLevel;
    attachments?: MultimodalAttachment[];
    enableWebSearch?: boolean;
    onDelta: (chunk: string) => void;
    signal?: AbortSignal;
  },
  attempt = 0
): Promise<{ text: string; model: string; webSources?: WebSource[]; latencyMs: number }> {
  const cfg = resolveConfig(options.model);
  if (!cfg.configured) {
    throw new LLMNotConfiguredError(
      'AI is not configured yet. Add your Gemini API key in Settings > Secrets to enable live responses.'
    );
  }

  if (cfg.provider === 'gemini') {
    const ai = getGeminiClient(cfg.apiKey);
    const { systemInstruction, turns } = splitMessages(messages);
    const thinkingLevel = normalizeThinkingLevel(options.thinkingLevel, cfg.model);
    const effectiveSystem = attempt > 0
      ? `${systemInstruction}${ORIGINALITY_SUFFIX}`
      : systemInstruction;

    const requestBody: Record<string, unknown> = {
      model: cfg.model,
      input: buildInteractionsInput(turns, options.attachments),
      store: false,
      stream: true,
      generation_config: {
        thinking_level: thinkingLevel,
      },
    };
    if (effectiveSystem) {
      requestBody.system_instruction = effectiveSystem;
    }
    if (options.enableWebSearch) {
      requestBody.tools = [{ type: 'google_search' }];
    }

    const startedAt = Date.now();
    try {
      const stream = (await ai.interactions.create(
        requestBody as unknown as Parameters<typeof ai.interactions.create>[0]
      )) as unknown as AsyncIterable<{
        event_type?: string;
        delta?: { type?: string; text?: string; annotations?: Array<{ type?: string; url?: string; title?: string }> };
        interaction?: { steps?: unknown[] };
        step?: { content?: Array<{ type?: string; annotations?: Array<{ type?: string; url?: string; title?: string }> }> };
      }>;

      let fullText = '';
      const seenUrls = new Set<string>();
      const webSources: WebSource[] = [];
      const addSource = (url?: string, title?: string) => {
        if (url && !seenUrls.has(url)) {
          seenUrls.add(url);
          webSources.push({ url, title });
        }
      };

      for await (const event of stream) {
        if (options.signal?.aborted) break;
        if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
          if (event.delta.text) {
            fullText += event.delta.text;
            options.onDelta(event.delta.text);
          }
          if (Array.isArray(event.delta.annotations)) {
            for (const ann of event.delta.annotations) {
              if (ann.type === 'url_citation') addSource(ann.url, ann.title);
            }
          }
        } else if (event.event_type === 'interaction.completed' && event.interaction?.steps) {
          for (const src of extractWebSources(event.interaction.steps)) {
            addSource(src.url, src.title);
          }
        } else if (event.event_type === 'step.stop' && Array.isArray(event.step?.content)) {
          for (const block of event.step.content) {
            if (Array.isArray(block.annotations)) {
              for (const ann of block.annotations) {
                if (ann.type === 'url_citation') addSource(ann.url, ann.title);
              }
            }
          }
        }
      }
      if (!fullText.trim() && !options.signal?.aborted) {
        throw new LLMProviderError('Gemini returned an empty response.', 502);
      }
      return {
        text: fullText,
        model: cfg.model,
        webSources: webSources.length > 0 ? webSources.slice(0, 8) : undefined,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      if (options.signal?.aborted) {
        return { text: '', model: cfg.model, latencyMs: Date.now() - startedAt };
      }
      if (attempt === 0 && isRecitationError(err)) {
        return streamChatCompletion(messages, options, 1);
      }
      if (attempt < 1 && isTransientError(err)) {
        await sleep(350 + Math.floor(Math.random() * 150));
        return streamChatCompletion(messages, options, attempt + 1);
      }
      if (err instanceof LLMProviderError) throw err;
      throw mapGeminiError(err);
    }
  }

  // Non-Gemini OpenAI-compatible fallback
  const result = await generateChatCompletionFull(messages, { thinkingLevel: options.thinkingLevel });
  options.onDelta(result.text);
  return { text: result.text, model: result.model, latencyMs: result.latencyMs };
}

export function extractJsonFromLLM<T = unknown>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    const firstObj = candidate.indexOf('{');
    const firstArr = candidate.indexOf('[');
    let start = -1;
    let end = -1;
    if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) {
      start = firstArr;
      end = candidate.lastIndexOf(']');
    } else if (firstObj !== -1) {
      start = firstObj;
      end = candidate.lastIndexOf('}');
    }
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as T;
    }
    throw new LLMProviderError('Failed to parse structured JSON from AI response.', 502);
  }
}

export function parseFollowUps(rawText: string): { content: string; followUps: string[] } {
  const openMatch = rawText.match(/<followups>([\s\S]*?)(?:<\/followups>|$)/i);
  if (!openMatch) {
    return { content: rawText.trim(), followUps: [] };
  }
  const content = rawText.replace(openMatch[0], '').trim();
  const inner = openMatch[1].trim();
  try {
    const fenced = inner.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const parsed = JSON.parse(fenced ? fenced[1].trim() : inner);
    if (Array.isArray(parsed)) {
      return {
        content,
        followUps: parsed
          .map((item) => String(item).trim())
          .filter(Boolean)
          .slice(0, 3),
      };
    }
  } catch {
    const lines = inner
      .split('\n')
      .map((l) => l.replace(/^[-*\d.)\s"]+/, '').replace(/[",]+$/, '').trim())
      .filter((l) => l.length > 8 && l.endsWith('?'))
      .slice(0, 3);
    if (lines.length > 0) {
      return { content, followUps: lines };
    }
  }
  return { content, followUps: [] };
}

export function handleLLMError(err: unknown): { status: number; detail: string } {
  if (err instanceof LLMNotConfiguredError) {
    return { status: 503, detail: err.message };
  }
  if (err instanceof LLMProviderError) {
    return { status: err.statusCode || 502, detail: err.message };
  }
  return {
    status: 500,
    detail: err instanceof Error ? err.message : 'Unexpected AI service error.',
  };
}
