import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { profileRepo } from '@/data/repositories/profile-repo';
import { dailyTargetFromProfiles } from '@/domain/meal-range';

/** Meta diaria de macros del perfil propio, viva desde Dexie. */
export function useDailyTarget() {
  const profiles = useLiveQuery(() => profileRepo.list(), [], []);
  return useMemo(() => dailyTargetFromProfiles(profiles), [profiles]);
}
