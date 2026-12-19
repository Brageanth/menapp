import { describe, expect, it } from 'vitest';
import { ALL_SLOTS, SLOT_KCAL_WEIGHTS, normalizeTypicalSlots, slotKcalShares } from './meal-slot';

describe('meal-slot (4 comidas)', () => {
  it('define exactamente D, A, O, C', () => {
    expect(ALL_SLOTS).toEqual(['D', 'A', 'O', 'C']);
  });

  it('los pesos suman 1 y son 25/35/15/25', () => {
    expect(SLOT_KCAL_WEIGHTS).toEqual({ D: 0.25, A: 0.35, O: 0.15, C: 0.25 });
    expect(Object.values(SLOT_KCAL_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('slotKcalShares renormaliza sobre las comidas dadas', () => {
    const shares = slotKcalShares(['D', 'A']);
    expect(shares[0]).toBeCloseTo(0.25 / 0.6);
    expect(shares[1]).toBeCloseTo(0.35 / 0.6);
  });

  describe('normalizeTypicalSlots', () => {
    it('mapea la M legacy a D y O sin duplicar', () => {
      expect(normalizeTypicalSlots(['M'])).toEqual(['D', 'O']);
      expect(normalizeTypicalSlots(['D', 'M', 'O'])).toEqual(['D', 'O']);
      expect(normalizeTypicalSlots(['A', 'O', 'C', 'D', 'M'])).toEqual(['A', 'O', 'C', 'D']);
    });
    it('respeta null/undefined (sin restricción)', () => {
      expect(normalizeTypicalSlots(null)).toBeUndefined();
      expect(normalizeTypicalSlots(undefined)).toBeUndefined();
    });
    it('ignora valores desconocidos', () => {
      expect(normalizeTypicalSlots(['A', 'X'])).toEqual(['A']);
    });
  });
});
