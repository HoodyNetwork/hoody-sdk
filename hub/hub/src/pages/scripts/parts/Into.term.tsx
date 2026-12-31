// The terminal has one place to draw: where it stands.
import type { ReactNode } from 'react';

export function Into({ children }: { place: unknown; children: ReactNode }) {
  return <>{children}</>;
}
