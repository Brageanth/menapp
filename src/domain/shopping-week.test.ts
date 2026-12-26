import { describe, expect, it } from 'vitest';
import {
  isDone,
  itemsForWeek,
  missingQuantity,
  parseHave,
  setHaveQuantity,
  shoppingWeekDates,
  shoppingWeekStart,
  togglePurchased,
  wallClockIn,
} from './shopping-week';
import { markPurchasedByIngredients, reconcileShoppingList, type ShoppingListItem } from './shopping-list';
import { buildShoppingListShareText } from './share';
import { buildDailyNotifications, defaultNotificationSettings } from './notification';

const WEEK = '2026-12-27';
const AT = '2026-12-26T15:00:00.000Z';

function item(extra: Partial<ShoppingListItem> = {}): ShoppingListItem {
  return { id: '1', ingredientId: 'papa', name: 'Papa criolla', quantity: 1300, unit: 'g', category: 'verduras', purchased: false, weekStart: WEEK, haveQuantity: null, updatedAt: '', ...extra };
}

describe('shoppingWeekStart', () => {
  it('el viernes todavía es la semana en curso', () => {
    expect(shoppingWeekStart(new Date(2026, 11, 25, 23, 59))).toBe('2026-12-20');
  });

  it('desde el sábado es la semana que empieza el domingo', () => {
    expect(shoppingWeekStart(new Date(2026, 11, 26, 0, 0))).toBe(WEEK);
    expect(shoppingWeekStart(new Date(2026, 11, 27, 12, 0))).toBe(WEEK);
    expect(shoppingWeekStart(new Date(2027, 0, 1, 12, 0))).toBe(WEEK);
  });

  it('las fechas van de domingo a sábado', () => {
    const dates = shoppingWeekDates(new Date(2026, 11, 26));
    expect([dates[0], dates[6]]).toEqual(['2026-12-27', '2027-01-02']);
  });
});

describe('itemsForWeek', () => {
  it('conserva marca y "tengo" dentro de la misma semana', () => {
    const current = item({ purchased: true, haveQuantity: 200 });
    expect(itemsForWeek([current], WEEK)).toEqual([current]);
  });

  it('limpia lo de otra semana y las filas sin semana', () => {
    for (const weekStart of ['2026-12-20', null, undefined]) {
      const [view] = itemsForWeek([item({ weekStart, purchased: true, haveQuantity: 1000 })], WEEK);
      expect([view.purchased, view.haveQuantity]).toEqual([false, null]);
    }
  });
});

describe('lo que falta', () => {
  it('pide 1300 g, tengo 1000 g: faltan 300 g', () => {
    const it300 = item({ haveQuantity: 1000 });
    expect(missingQuantity(it300)).toBe(300);
    expect(isDone(it300)).toBe(false);
  });

  it('si lo que tengo cubre todo, está listo', () => {
    const covered = item({ haveQuantity: 1500 });
    expect(missingQuantity(covered)).toBe(0);
    expect(isDone(covered)).toBe(true);
  });

  it('si el menú sube la cantidad, vuelve a pendiente', () => {
    expect(isDone(item({ haveQuantity: 1300, quantity: 1600 }))).toBe(false);
  });
});

describe('togglePurchased', () => {
  it('marca y sella la semana, sin arrastrar el "tengo" viejo', () => {
    const next = togglePurchased(item({ weekStart: '2026-12-20', purchased: true, haveQuantity: 900 }), WEEK, AT);
    expect(next).toMatchObject({ purchased: true, weekStart: WEEK, haveQuantity: null, updatedAt: AT });
  });

  it('desmarcar un marcado a mano conserva el "tengo" parcial', () => {
    expect(togglePurchased(item({ purchased: true, haveQuantity: 200 }), WEEK, AT)).toMatchObject({ purchased: false, haveQuantity: 200 });
  });

  it('desmarcar un cubierto borra el "tengo"', () => {
    expect(togglePurchased(item({ haveQuantity: 1300 }), WEEK, AT)).toMatchObject({ purchased: false, haveQuantity: null });
  });
});

describe('setHaveQuantity', () => {
  it('guarda sin persistir la cobertura como marca manual', () => {
    expect(setHaveQuantity(item({ purchased: true }), 1500, WEEK, AT)).toMatchObject({ purchased: false, haveQuantity: 1500, weekStart: WEEK, updatedAt: AT });
  });

  it('cero o null borra el dato', () => {
    expect(setHaveQuantity(item({ haveQuantity: 100 }), 0, WEEK, AT).haveQuantity).toBeNull();
    expect(setHaveQuantity(item({ haveQuantity: 100 }), null, WEEK, AT).haveQuantity).toBeNull();
  });
});

describe('parseHave', () => {
  it('acepta coma decimal y aplica el factor de la unidad', () => {
    expect(parseHave('0,3', 1000)).toBe(300);
    expect(parseHave(' 250 ', 1)).toBe(250);
  });

  it('vacío, negativo o texto no es una cantidad', () => {
    for (const text of ['', '  ', '-2', 'abc']) expect(parseHave(text, 1)).toBeNull();
  });
});

describe('wallClockIn', () => {
  it('el servidor en UTC ve el día de Bogotá', () => {
    const now = new Date('2026-12-26T03:00:00.000Z'); // viernes 25, 22:00 en Bogotá
    expect(shoppingWeekStart(wallClockIn('America/Bogota', now))).toBe('2026-12-20');
  });
});

describe('consumidores', () => {
  const covered = item({ id: 'a', name: 'Arroz', haveQuantity: 1300 });
  const partial = item({ id: 'b', haveQuantity: 1000 });

  it('el texto compartido pide solo lo que falta', () => {
    const text = buildShoppingListShareText([covered, partial]);
    expect(text).toContain('Papa criolla (300 g)');
    expect(text).not.toContain('Arroz');
  });

  it('el aviso diario no cuenta lo cubierto', () => {
    const [notice] = buildDailyNotifications(defaultNotificationSettings(), [], [covered, partial], new Date());
    expect(notice.body).toContain('1 ítem pendiente');
  });

  it('confirmar una factura marca con la semana actual', () => {
    const [bought] = markPurchasedByIngredients([item({ weekStart: '2026-12-20', purchased: true, haveQuantity: 100 })], ['papa'], WEEK);
    expect(bought).toMatchObject({ purchased: true, weekStart: WEEK, haveQuantity: null });
  });
});

describe('casos de la revisión', () => {
  it('"1.300" en gramos son mil trescientos; en kilos es 1,3', () => {
    expect(parseHave('1.300', 1)).toBe(1300);
    expect(parseHave('1.300', 1000)).toBe(1300);
  });

  it('guardar vacío sin "tengo" previo no desmarca', () => {
    const marked = item({ purchased: true });
    expect(setHaveQuantity(marked, null, WEEK, AT)).toBe(marked);
  });

  it('borrar el "tengo" conserva la marca manual', () => {
    expect(setHaveQuantity(item({ purchased: true, haveQuantity: 100 }), null, WEEK, AT)).toMatchObject({ purchased: true, haveQuantity: null });
  });

  it('entre duplicadas sobrevive la que tiene marca o "tengo" de esta semana', () => {
    const derived = [{ ingredientId: 'papa', name: 'Papa criolla', quantity: 1300, unit: 'g', category: 'verduras' as const }];
    const empty = item({ id: 'vacia', weekStart: null });
    for (const withState of [item({ id: 'estado', purchased: true }), item({ id: 'estado', haveQuantity: 200 })]) {
      for (const rows of [[empty, withState], [withState, empty]]) {
        expect(reconcileShoppingList(derived, rows, WEEK).toRemove).toEqual(['vacia']);
      }
    }
  });
});
