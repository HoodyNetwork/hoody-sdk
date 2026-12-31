// Draws a part of the shell the way the app does: the menu reads its lists through the query client, which has to stand around it.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render as draw } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';

export function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return draw(ui, { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
}
