export function parseFlag(value: string | undefined): boolean {
  return value === 'true' || value === '1';
}

/** Referencias estáticas a process.env.NEXT_PUBLIC_*: Next solo las inlinea en el cliente así. */
export const FEATURES = {
  pantry: parseFlag(process.env.NEXT_PUBLIC_FEATURE_PANTRY),
} as const;
