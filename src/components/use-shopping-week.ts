import { useEffect, useState } from 'react';
import { shoppingWeekStart } from '@/domain/shopping-week';

/** Semana de compras vigente; se recalcula al volver a la app (puede quedar abierta desde el viernes). */
export function useShoppingWeek(): string {
  const [week, setWeek] = useState(() => shoppingWeekStart(new Date()));
  useEffect(() => {
    const refresh = () => setWeek(shoppingWeekStart(new Date()));
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return week;
}
