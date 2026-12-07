import { describe, expect, it } from 'vitest';
import { parseFlag } from './feature-flags';

describe('parseFlag', () => {
  it('es false por defecto (undefined o vacío)', () => {
    expect(parseFlag(undefined)).toBe(false);
    expect(parseFlag('')).toBe(false);
  });

  it('solo "true" o "1" lo activan', () => {
    expect(parseFlag('true')).toBe(true);
    expect(parseFlag('1')).toBe(true);
    expect(parseFlag('false')).toBe(false);
    expect(parseFlag('0')).toBe(false);
    expect(parseFlag('yes')).toBe(false);
  });
});
