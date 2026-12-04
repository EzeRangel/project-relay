import { z } from 'zod';
import { logEvent } from '../log';

/** A JSON-schema subset that both Gemini and the tests understand. */
export interface ToolParameters {
  type: 'object';
  properties?: Record<string, { type: string; description?: string; enum?: string[] }>;
  required?: string[];
}

export interface LlmToolDeclaration {
  name: string;
  description: string;
  parameters: ToolParameters;
}

export interface LlmMessage {
  role: 'user' | 'model';
  text: string;
}

export interface LlmRequest {
  system: string;
  messages: LlmMessage[];
  tools: LlmToolDeclaration[];
}

export interface LlmToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface LlmUsage {
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface LlmResponse {
  text: string | null;
  toolCalls: LlmToolCall[];
  usage: LlmUsage | null;
}

/** The model behind the agent. Interpreting language is its only job. */
export interface LlmClient {
  generate(request: LlmRequest): Promise<LlmResponse>;
}

export class LlmError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'LlmError';
    this.status = status;
  }
}

export interface GeminiClientConfig {
  apiKey: string;
  /** `GEMINI_LLM_MODEL`. */
  model: string;
  baseUrl?: string;
  timeoutMs?: number;
}

const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_TIMEOUT_MS = 12_000;

const responseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(
                z.object({
                  text: z.string().optional(),
                  functionCall: z
                    .object({ name: z.string(), args: z.record(z.string(), z.unknown()).optional() })
                    .optional(),
                })
              )
              .optional(),
          })
          .optional(),
      })
    )
    .optional(),
  usageMetadata: z
    .object({
      promptTokenCount: z.number().optional(),
      candidatesTokenCount: z.number().optional(),
      totalTokenCount: z.number().optional(),
    })
    .optional(),
});

/**
 * Gemini over REST (`generateContent`) with function calling.
 *
 * Temperature is 0: the model chooses a tool and extracts fields, and the
 * same message should produce the same choice. Every call logs its token
 * usage, never the conversation, to keep the ~100 MXN budget visible.
 */
export class GeminiClient implements LlmClient {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: GeminiClientConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async generate(request: LlmRequest): Promise<LlmResponse> {
    if (!this.apiKey || !this.model) {
      throw new LlmError('GEMINI_API_KEY and GEMINI_LLM_MODEL must be configured', 500);
    }

    const startedAt = Date.now();
    const url = `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'x-goog-api-key': this.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: request.system }] },
        contents: request.messages.map((message) => ({
          role: message.role,
          parts: [{ text: message.text }],
        })),
        tools: [{ functionDeclarations: request.tools }],
        toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
        generationConfig: { temperature: 0 },
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    const raw = await response.text();

    if (!response.ok) {
      logEvent('llm.error', { model: this.model, status: response.status, durationMs: Date.now() - startedAt });
      throw new LlmError(extractError(raw, response.status), response.status);
    }

    const parsed = responseSchema.safeParse(safeJson(raw));

    if (!parsed.success) {
      throw new LlmError('Unexpected Gemini response', response.status);
    }

    const parts = parsed.data.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((part) => part.text ?? '').join('').trim();
    const toolCalls = parts
      .filter((part) => part.functionCall)
      .map((part) => ({ name: part.functionCall!.name, args: part.functionCall!.args ?? {} }));

    const metadata = parsed.data.usageMetadata;
    const usage = metadata
      ? {
          promptTokens: metadata.promptTokenCount ?? 0,
          outputTokens: metadata.candidatesTokenCount ?? 0,
          totalTokens: metadata.totalTokenCount ?? 0,
        }
      : null;

    logEvent('llm.usage', {
      model: this.model,
      ...(usage ?? {}),
      toolCalls: toolCalls.map((call) => call.name),
      durationMs: Date.now() - startedAt,
    });

    return { text: text || null, toolCalls, usage };
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function extractError(raw: string, status: number): string {
  const parsed = safeJson(raw) as { error?: { message?: unknown } } | null;
  const message = parsed?.error?.message;
  return typeof message === 'string' && message ? message : `Gemini request failed with status ${status}`;
}
