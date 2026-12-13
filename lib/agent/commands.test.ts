import { describe, it, expect } from 'vitest';
import { matchCommand } from './commands';

const MONDAY_10AM = new Date('2026-12-07T10:00:00Z');

describe('matchCommand', () => {
  it('reads the canonical declaration from the demo script', () => {
    const command = matchCommand(
      'Ana Gómez, acrílicas el jueves a las 5, son 450, que deje 150 de anticipo, su cel 6691234567.',
      MONDAY_10AM
    );

    expect(command).toEqual({
      kind: 'declare',
      clientName: 'Ana Gómez',
      service: 'Acrílicas',
      scheduledAt: new Date('2026-12-10T17:00:00Z'),
      totalCents: 45000,
      depositCents: 15000,
      clientPhone: '6691234567',
    });
  });

  it('reads a declaration with no deposit', () => {
    const command = matchCommand(
      'Lucía Pérez, pedicure mañana a las 11, son 300, sin anticipo, cel 669 765 4321',
      MONDAY_10AM
    );

    expect(command).toMatchObject({
      kind: 'declare',
      clientName: 'Lucía Pérez',
      service: 'Pedicure',
      totalCents: 30000,
      depositCents: 0,
      clientPhone: '6697654321',
    });
  });

  it('reads "en la mañana" as the morning, not as tomorrow', () => {
    const command = matchCommand(
      'Ana Gómez, acrílicas el viernes en la mañana a las 10, son 450, sin anticipo, cel 6691234567',
      MONDAY_10AM
    );

    expect(command).toMatchObject({
      kind: 'declare',
      service: 'Acrílicas',
      scheduledAt: new Date('2026-12-11T10:00:00Z'),
    });
  });

  it('leaves an incomplete declaration to the model', () => {
    expect(matchCommand('Ana Gómez, acrílicas el jueves a las 5, son 450', MONDAY_10AM)).toBeNull();
  });

  it.each(['SÍ', 'sí', 'Dale', 'confirmo'])('reads %j as a confirmation', (text) => {
    expect(matchCommand(text, MONDAY_10AM)).toEqual({ kind: 'confirm' });
  });

  it.each(['No', 'no, espera', 'mejor no'])('reads %j as a rejection', (text) => {
    expect(matchCommand(text, MONDAY_10AM)).toEqual({ kind: 'reject' });
  });

  it.each([
    ['Cóbrale el resto a Ana', 'Ana'],
    ['cobrale el saldo a Ana Gómez.', 'Ana Gómez'],
    ['Cóbrale lo que falta a Ana', 'Ana'],
  ])('reads %j as a balance charge', (text, clientName) => {
    expect(matchCommand(text, MONDAY_10AM)).toEqual({ kind: 'charge_balance', clientName });
  });

  it.each(['¿Cómo voy esta semana?', 'como voy', 'Resumen de la semana'])(
    'reads %j as the weekly summary',
    (text) => {
      expect(matchCommand(text, MONDAY_10AM)).toEqual({ kind: 'weekly_summary' });
    }
  );

  it.each([
    ['Ana canceló', 'Ana'],
    ['Ana Gómez cancelo', 'Ana Gómez'],
    ['Cancela la cita de Ana', 'Ana'],
  ])('reads %j as a cancellation', (text, clientName) => {
    expect(matchCommand(text, MONDAY_10AM)).toEqual({ kind: 'cancel', clientName });
  });

  it.each(['Hola', '¿Ya pagó Ana?', 'Agenda a Ana el jueves'])('leaves %j to the model', (text) => {
    expect(matchCommand(text, MONDAY_10AM)).toBeNull();
  });
});
