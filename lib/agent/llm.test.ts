import { describe, it, expect, vi, afterEach } from 'vitest';
import { GeminiClient, LlmError } from './llm';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function mockFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const request = {
  system: 'Eres Relay.',
  messages: [
    { role: 'user' as const, text: 'Hola' },
    { role: 'model' as const, text: '¿En qué te ayudo?' },
    { role: 'user' as const, text: '¿Ya pagó Ana?' },
  ],
  tools: [
    {
      name: 'payment_status',
      description: 'Estado del último cobro de una clienta.',
      parameters: {
        type: 'object' as const,
        properties: { client_name: { type: 'string' } },
        required: ['client_name'],
      },
    },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GeminiClient', () => {
  it('sends the system prompt, history and tools to generateContent', async () => {
    const fetchMock = mockFetch(json({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }));

    await new GeminiClient({ apiKey: 'g-key', model: 'gemini-test' }).generate(request);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent'
    );
    expect(init.headers['x-goog-api-key']).toBe('g-key');

    const body = JSON.parse(init.body);
    expect(body.systemInstruction).toEqual({ parts: [{ text: 'Eres Relay.' }] });
    expect(body.contents).toEqual([
      { role: 'user', parts: [{ text: 'Hola' }] },
      { role: 'model', parts: [{ text: '¿En qué te ayudo?' }] },
      { role: 'user', parts: [{ text: '¿Ya pagó Ana?' }] },
    ]);
    expect(body.tools).toEqual([{ functionDeclarations: request.tools }]);
    expect(body.generationConfig.temperature).toBe(0);
  });

  it('returns function calls and token usage', async () => {
    mockFetch(
      json({
        candidates: [
          {
            content: {
              parts: [{ functionCall: { name: 'payment_status', args: { client_name: 'Ana' } } }],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 8, totalTokenCount: 128 },
      })
    );

    const response = await new GeminiClient({ apiKey: 'k', model: 'm' }).generate(request);

    expect(response).toEqual({
      text: null,
      toolCalls: [{ name: 'payment_status', args: { client_name: 'Ana' } }],
      usage: { promptTokens: 120, outputTokens: 8, totalTokens: 128 },
    });
  });

  it('joins text parts', async () => {
    mockFetch(
      json({ candidates: [{ content: { parts: [{ text: '¿Para qué día ' }, { text: 'es?' }] } }] })
    );

    const response = await new GeminiClient({ apiKey: 'k', model: 'm' }).generate(request);

    expect(response.text).toBe('¿Para qué día es?');
    expect(response.toolCalls).toEqual([]);
  });

  it('logs token usage without the conversation text', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    mockFetch(
      json({
        candidates: [{ content: { parts: [{ text: 'ok' }] } }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 },
      })
    );

    await new GeminiClient({ apiKey: 'k', model: 'm' }).generate(request);

    const lines = log.mock.calls.map((call) => String(call[0])).join('\n');
    expect(lines).toContain('"event":"llm.usage"');
    expect(lines).toContain('"totalTokens":12');
    expect(lines).not.toContain('Ya pagó Ana');
  });

  it('throws an LlmError on an HTTP failure', async () => {
    mockFetch(json({ error: { message: 'API key not valid', status: 'INVALID_ARGUMENT' } }, 400));

    await expect(
      new GeminiClient({ apiKey: 'k', model: 'm' }).generate(request)
    ).rejects.toBeInstanceOf(LlmError);
  });

  it('refuses to run without an API key or model', async () => {
    const fetchMock = mockFetch(json({}));

    await expect(new GeminiClient({ apiKey: '', model: 'm' }).generate(request)).rejects.toThrow(
      LlmError
    );
    await expect(new GeminiClient({ apiKey: 'k', model: '' }).generate(request)).rejects.toThrow(
      LlmError
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
