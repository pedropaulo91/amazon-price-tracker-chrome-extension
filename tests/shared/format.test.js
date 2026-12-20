import { describe, expect, it } from 'vitest';
import { formatBRL, formatInterval, formatPercent, timeAgo } from '../../src/shared/format.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatBRL', () => {
  it('usa o formato brasileiro, com espaço não separável depois do símbolo', () => {
    expect(formatBRL(1234.5)).toBe('R$\u00a01.234,50');
  });
});

describe('formatPercent', () => {
  it.each([
    [0.1234, '12,3%'],
    [0.5, '50%'],
    [0.01, '1%'],
    [0.0055, '0,55%'],
    [0.0002, '0,02%'],
    [0.00005, 'menos de 0,01%'],
    [0, '0%'],
  ])('formata %s como "%s"', (ratio, expected) => {
    expect(formatPercent(ratio)).toBe(expected);
  });
});

describe('formatInterval', () => {
  it.each([
    [15, '15 min'],
    [45, '45 min'],
    [60, '1 h'],
  ])('formata %s minutos como "%s"', (minutes, expected) => {
    expect(formatInterval(minutes)).toBe(expected);
  });
});

describe('timeAgo', () => {
  const now = Date.UTC(2026, 0, 10);

  it.each([
    [20_000, 'agora mesmo'],
    [MINUTE, 'há 1 min'],
    [59 * MINUTE, 'há 59 min'],
    [HOUR, 'há 1 h'],
    [23 * HOUR, 'há 23 h'],
    [DAY, 'há 1 d'],
    [3 * DAY, 'há 3 d'],
  ])('descreve %s ms atrás como "%s"', (elapsed, expected) => {
    expect(timeAgo(now - elapsed, now)).toBe(expected);
  });

  it('retorna "nunca" sem horário registrado', () => {
    expect(timeAgo(undefined, now)).toBe('nunca');
  });
});
