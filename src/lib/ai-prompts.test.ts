import { describe, expect, it } from 'vitest';
import { buildSuggestionPrompt, isDuplicateName, pickPreparationStyle } from './ai-prompts';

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
