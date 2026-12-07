import { describe, expect, it } from 'vitest';
import { ChargeError, isConfirmation, type ChargesPort } from '../charges/service';
import { normalizeName } from '../agent/format';
import { CONSOLE_COMMANDS, ReadOnlyCharges } from './console';

describe('ReadOnlyCharges', () => {
  const charges: ChargesPort = new ReadOnlyCharges();
  const message = { id: 'console-1', from: '526674794283', text: 'SÍ', receivedAt: new Date() };

  it('drafts in memory only, so nothing is left for a later "SÍ"', async () => {
    const draft = await charges.draftCharge({ commitmentId: 7, kind: 'deposit' });

    expect(draft).toMatchObject({ commitmentId: 7, kind: 'deposit', status: 'rejected' });
  });

  it('refuses every operation that could move money', async () => {
    await expect(charges.confirmDraft(1, message)).rejects.toBeInstanceOf(ChargeError);
    await expect(charges.executeCharge(1)).rejects.toBeInstanceOf(ChargeError);
    await expect(charges.createPaymentLink(1)).rejects.toBeInstanceOf(ChargeError);
  });
});

describe('CONSOLE_COMMANDS', () => {
  it('has exactly three canonical commands, none of them a confirmation', () => {
    expect(Object.keys(CONSOLE_COMMANDS)).toEqual(['declare', 'summary', 'cancel']);

    for (const command of Object.values(CONSOLE_COMMANDS)) {
      expect(isConfirmation(command.text)).toBe(false);
      expect(command.label).toBeTruthy();
    }
  });

  it('uses a client name that cannot match the client of the recorded flow', () => {
    for (const command of Object.values(CONSOLE_COMMANDS)) {
      const words = normalizeName(command.text).split(/[^a-z]+/);
      expect(words).not.toContain('ana');
    }
  });
});
