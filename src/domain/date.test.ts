import { describe, expect, it } from 'vitest';
import { startOfWeek, toDateKey, todayDate, weekDates } from './date';

describe('startOfWeek', () => {
  it('retrocede al domingo de esa semana', () => {
    const wed = new Date('2026-12-30T12:00:00');
    expect(toDateKey(startOfWeek(wed))).toBe('2026-12-27');
  });

  it('un domingo se queda en sí mismo', () => {
    const sun = new Date('2026-12-27T12:00:00');
    expect(toDateKey(startOfWeek(sun))).toBe('2026-12-27');
  });

  it('un sábado retrocede 6 días', () => {
    const sat = new Date('2027-01-02T12:00:00');
    expect(toDateKey(startOfWeek(sat))).toBe('2026-12-27');
  });
});

describe('weekDates', () => {
  it('genera los 7 días de domingo a sábado', () => {
    const sunday = new Date('2026-12-27T00:00:00');
    expect(weekDates(sunday)).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
});

describe('todayDate', () => {
  it('devuelve una fecha con formato YYYY-MM-DD', () => {
    expect(todayDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
