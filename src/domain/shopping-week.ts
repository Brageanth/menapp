import { startOfWeek, toDateKey, weekDates } from './date';
import { roundAmount } from './quantity';
import type { ShoppingListItem } from './shopping-list';

/** El sábado es día de mercado: desde ahí la lista es la de la semana que empieza el domingo. */
function shoppingSunday(now: Date): Date {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return startOfWeek(tomorrow);
}

export function shoppingWeekStart(now: Date): string {
  return toDateKey(shoppingSunday(now));
}

export function shoppingWeekDates(now: Date): string[] {
  return weekDates(shoppingSunday(now));
}

/** Marca y "tengo" valen solo para su semana; no se reescribe nada al cambiar de semana. */
export function itemsForWeek(items: ShoppingListItem[], week: string): ShoppingListItem[] {
  return items.map((item) => (item.weekStart === week ? item : { ...item, weekStart: week, purchased: false, haveQuantity: null }));
}

export function missingQuantity(item: ShoppingListItem): number {
  return Math.max(0, roundAmount(item.quantity - (item.haveQuantity ?? 0)));
}

/** `purchased` es solo la marca manual; lo cubierto por el "tengo" se calcula, nunca se guarda. */
export function isDone(item: ShoppingListItem): boolean {
  return item.purchased || missingQuantity(item) === 0;
}

export function togglePurchased(item: ShoppingListItem, week: string, updatedAt: string): ShoppingListItem {
  const [current] = itemsForWeek([item], week);
  if (!isDone(current)) return { ...current, purchased: true, updatedAt };
  const haveQuantity = missingQuantity(current) === 0 ? null : (current.haveQuantity ?? null);
  return { ...current, purchased: false, haveQuantity, updatedAt };
}

export function setHaveQuantity(item: ShoppingListItem, have: number | null, week: string, updatedAt: string): ShoppingListItem {
  if (have && have > 0) return { ...item, weekStart: week, purchased: false, haveQuantity: roundAmount(have), updatedAt };
  if (!item.haveQuantity) return item;
  return { ...item, weekStart: week, haveQuantity: null, updatedAt };
}

/** Lo escrito en "Tengo", llevado a la unidad del ítem con `factor` (ej. kg → g = 1000). */
export function parseHave(text: string, factor: number): number | null {
  const typed = text.trim();
  // En es-CO "1.300" g son mil trescientos; en kg o L el punto se toma como decimal.
  const clean = factor === 1 && /^\d{1,3}(\.\d{3})+$/.test(typed) ? typed.replaceAll('.', '') : typed.replace(',', '.');
  if (!clean) return null;
  const value = Number(clean);
  return Number.isFinite(value) && value >= 0 ? roundAmount(value * factor) : null;
}

/** Fecha cuyos campos locales son la hora de pared en `timeZone` (el servidor corre en UTC). */
export function wallClockIn(timeZone: string, now: Date): Date {
  return new Date(now.toLocaleString('en-US', { timeZone }));
}
