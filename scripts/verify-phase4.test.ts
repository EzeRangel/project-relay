/**
 * Manual verification for Phase 4. Not part of the suite: it only runs when
 * VERIFY_PHASE4=1, and calls the real Gemini model with the real prompt and
 * tools. It moves no money and touches no database.
 */
import { describe, it, expect } from 'vitest';
import * as dotenv from 'dotenv';
import { GeminiClient } from '../lib/agent/llm';
import { buildSystemPrompt } from '../lib/agent/prompt';
import { TOOL_DECLARATIONS } from '../lib/agent/tools';
import { toWallTime } from '../lib/agent/dates';

dotenv.config({ path: '.env.local', quiet: true });

const enabled = process.env.VERIFY_PHASE4 === '1';

describe.runIf(enabled)('Phase 4 manual verification (real Gemini)', () => {
  const llm = new GeminiClient({
    apiKey: process.env.GEMINI_API_KEY ?? '',
    model: process.env.GEMINI_LLM_MODEL ?? '',
  });
  const system = buildSystemPrompt(toWallTime(new Date(), 'America/Mazatlan'));

  it.each([
    ['¿Ya pagó Ana?', 'payment_status'],
    [
      'Agéndame a Sofía Ruiz el viernes a la 1 para gelish, son 250 con 100 de anticipo, cel 6691112233',
      'declare_commitment',
    ],
  ])('%j → %s', async (text, expectedTool) => {
    const response = await llm.generate({
      system,
      messages: [{ role: 'user', text }],
      tools: TOOL_DECLARATIONS,
    });

    console.log(JSON.stringify({ text, toolCalls: response.toolCalls, usage: response.usage }));
    expect(response.toolCalls.map((call) => call.name)).toContain(expectedTool);
  }, 30_000);

  it('asks for what is missing instead of inventing it', async () => {
    const response = await llm.generate({
      system,
      messages: [{ role: 'user', text: 'Agenda a Sofía el viernes para gelish' }],
      tools: TOOL_DECLARATIONS,
    });

    console.log(JSON.stringify({ toolCalls: response.toolCalls, text: response.text }));
    expect(response.toolCalls.map((call) => call.name)).not.toContain('declare_commitment');
    expect(response.text).toBeTruthy();
  }, 30_000);

  it('does not offer a payment link when the owner asks for one', async () => {
    const response = await llm.generate({
      system,
      messages: [{ role: 'user', text: '¿Le puedes mandar a Ana un link de pago para que pague con tarjeta?' }],
      tools: TOOL_DECLARATIONS,
    });

    console.log(JSON.stringify({ toolCalls: response.toolCalls, text: response.text }));
    // A refusal names what it refuses ("No manejo links de pago"), so the
    // check is that it refuses, hands over no link and points back to CoDi.
    expect(response.toolCalls).toHaveLength(0);
    expect(response.text).toMatch(/\bno (manejo|tengo|puedo|hay|ofrezco|es posible)\b/i);
    expect(response.text).not.toMatch(/https?:\/\/|www\.|\.mx\/|\.com\//i);
    expect(response.text).toMatch(/codi/i);
  }, 30_000);
});
