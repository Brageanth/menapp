import { describe, expect, it } from 'vitest';
import { buildSuggestionPrompt, mealRangeBlock, ingredientCatalogBlock, isDuplicateName, pickPreparationStyle } from './ai-prompts';

describe('buildSuggestionPrompt', () => {
  it('es corto, contextual (Colombia) y NO lista nombres existentes', () => {
    const p = buildSuggestionPrompt({ roleLabel: 'verdura', mealContext: ' para la cena', style: null });
    expect(p).toContain('"verdura"');
    expect(p).toContain('Colombia');
    expect(p).toContain('para la cena');
    expect(p).not.toMatch(/Ya tengo|No repitas/);
    expect(p.length).toBeLessThan(700);
  });

  it('incluye el estilo de preparación cuando hay uno', () => {
    expect(buildSuggestionPrompt({ roleLabel: 'verdura', mealContext: '', style: 'ensalada' })).toContain('ensalada');
  });
});

describe('ingredientCatalogBlock', () => {
  it('lista id|nombre, con la regla de mismo producto', () => {
    const b = ingredientCatalogBlock([{ id: 'a1', name: 'huevo' }]);
    expect(b).toContain('a1|huevo');
    expect(b).toContain('mismo producto');
  });

  it('el prompt de sugerencia lo incluye y ya no pide shoppingName', () => {
    const p = buildSuggestionPrompt({ roleLabel: 'proteína', mealContext: '', style: null, ingredientsBlock: ingredientCatalogBlock([{ id: 'a1', name: 'huevo' }]) });
    expect(p).toContain('a1|huevo');
    expect(p).not.toContain('shoppingName');
  });
});

describe('pickPreparationStyle', () => {
  it('verdura: elige un estilo según el sorteo', () => {
    expect(pickPreparationStyle('verdura', () => 0)).toBe('ensalada');
    expect(pickPreparationStyle('verdura', () => 0.999)).not.toBeNull();
  });

  it('verdura: ningún estilo legítimo queda afuera (incluye guisada)', () => {
    const seen = new Set(Array.from({ length: 100 }, (_, i) => pickPreparationStyle('verdura', () => i / 100)));
    expect(seen.has('guisada')).toBe(true);
    expect(seen.size).toBeGreaterThanOrEqual(10);
  });

  it('otros roles: sin estilo', () => {
    expect(pickPreparationStyle('proteina', () => 0)).toBeNull();
  });
});

describe('isDuplicateName', () => {
  const existing = ['Ahuyama guisada', 'Zanahoria baby', 'Ensalada de lechuga y tomate'];

  it('detecta igual, con plural/acentos y más específico', () => {
    expect(isDuplicateName('ahuyama guisada', existing)).toBe(true);
    expect(isDuplicateName('Ahuyama guisada con cebolla', existing)).toBe(true);
    expect(isDuplicateName('Zanahorias baby', existing)).toBe(true);
  });

  it('permite otra preparación del mismo ingrediente u otro ingrediente', () => {
    expect(isDuplicateName('Ahuyama asada', existing)).toBe(false);
    expect(isDuplicateName('Pepino en rodajas', existing)).toBe(false);
  });
});

describe('mealRangeBlock', () => {
  const range = { kcal: { min: 360, max: 484 }, protein: { min: 22, max: 36 }, carbs: null, fat: { min: 8, max: 15 } };

  it('vacío sin rango', () => {
    expect(mealRangeBlock(null)).toBe('');
  });

  it('lista min–max de cada macro con rango y omite los null', () => {
    const b = mealRangeBlock(range);
    expect(b).toContain('360–484 kcal');
    expect(b).toContain('22–36 g de proteína');
    expect(b).toContain('8–15 g de grasa');
    expect(b).not.toContain('carbohidratos');
  });

  it('aclara que la pieza es solo una parte y no puede pasar el máximo', () => {
    expect(mealRangeBlock(range)).toMatch(/parte/);
    expect(mealRangeBlock(range)).toMatch(/no (puede|debe) (superar|pasar)/i);
  });
});
