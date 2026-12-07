import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/feature-flags';

export default function PantryLayout({ children }: { children: React.ReactNode }) {
  if (!FEATURES.pantry) notFound();
  return children;
}
