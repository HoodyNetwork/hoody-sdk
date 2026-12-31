// The current readings of one computer, from the Computers page's own reads (pages/computers/glance.ts). That file is a
// contribution: a load without the Computers page shows no readings, and nothing here waits for it.
import { lazy, Suspense, type ReactNode } from 'react';
import type { GlanceNow } from '../../pages/computers/glance';

interface Reader { useGlance(id: string): GlanceNow | null | undefined }
interface Props { id: string; children: (now: GlanceNow | null | undefined) => ReactNode }

const load = Object.values(import.meta.glob<Reader>('../../pages/computers/glance.ts'))[0];
const Read = load && lazy<(p: Props) => ReactNode>(async () => {
  const reader = await load().catch(() => null);
  if (!reader) return { default: ({ children }: Props) => children(null) };
  const { useGlance } = reader;
  return { default: ({ id, children }: Props) => children(useGlance(id)) };
});

export type { GlanceNow };

/** Draws `children` with the readings: undefined until they are there, null where none will come. */
export function Glance({ id, children }: Props) {
  return Read ? <Suspense fallback={children(undefined)}><Read key={id} id={id}>{children}</Read></Suspense> : children(null);
}
