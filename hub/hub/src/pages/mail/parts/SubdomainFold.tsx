// The subdomain card on Addresses. The web shows it open above the list (its settings where they are seen); a short
// terminal folds it (SubdomainFold.term.tsx), so the addresses keep the screen.
import type { ReactNode } from 'react';

export function SubdomainFold({ children }: { title: string; domain: string; children: ReactNode }) {
  return <>{children}</>;
}
