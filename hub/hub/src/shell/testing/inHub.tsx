// For tests that draw a part of the shell alone: the router it always has around it in the Hub (windows and lists keep
// their open state in the address).
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { render as draw, type RenderOptions } from '@testing-library/react';
import { type ReactNode, useState } from 'react';

function InHub({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ['/home'] }) }));
  return <RouterContextProvider router={router as never}>{children}</RouterContextProvider>;
}

/** Testing Library's render, inside a router at Home. */
export const render = (ui: ReactNode, options?: Omit<RenderOptions, 'wrapper' | 'queries'>) => draw(ui, { ...options, wrapper: InHub });
