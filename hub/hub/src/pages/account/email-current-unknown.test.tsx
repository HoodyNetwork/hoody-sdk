// Vitest: an email change asked while the current address could not be read sends nothing. Without the address it is
// asked from, an unchanged address cannot be told from a new one, and a lost answer could later read as confirmed.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch, settle, signIn, UID, type Call, type Reply } from '@core/test/env';
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (a link in it reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { EmailSheet } from './parts/EmailSheet';
import { locks } from './parts/locks';
import strings from './strings.en.json';

const flush = async () => {
  for (let i = 0; i < 20; i++) await settle();
};
const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ['/account'] }) });
const wrap = ({ children }: { children: ReactNode }) => (
  <RouterContextProvider router={router}>
    <CoreQueryProvider>{children}</CoreQueryProvider>
  </RouterContextProvider>
);

const ME = /\/users\/auth\/me(\?|$)/;
const good = { data: { id: UID, username: 'ada', alias: 'Ada', email: 'ada@example.com', email_verified: true, has_password: true, pending_email: null } };
const fill = () => {
  fireEvent.change(screen.getByLabelText(strings['e.new']), { target: { value: 'new@example.com' } });
  fireEvent.change(screen.getByLabelText(strings['e.password']), { target: { value: 'my-password-here' } });
};
const send = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: strings['e.send'] }));
    await flush();
  });
};
const start = (reply: () => Reply) => {
  boot();
  signIn();
  queryClient.clear();
  locks.clear();
  const writes: Call[] = [];
  onFetch((c: Call): Reply => {
    if (c.method !== 'GET') {
      writes.push(c);
      return { status: 502, body: {} };
    }
    return ME.test(c.url) ? reply() : { status: 404, body: {} };
  });
  return writes;
};

describe('an email change with the current address unread', () => {
  it('Send refuses with the reason and no request leaves', async () => {
    boot();
    signIn();
    queryClient.clear();
    locks.clear();
    const writes: Call[] = [];
    onFetch((c: Call): Reply => {
      if (c.method !== 'GET') writes.push(c);
      return { status: 502, body: {} };
    });
    render(<EmailSheet open onClose={() => undefined} onSent={() => undefined} />, { wrapper: wrap });
    await act(flush);
    fireEvent.change(screen.getByLabelText(strings['e.new']), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByLabelText(strings['e.password']), { target: { value: 'my-password-here' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: strings['e.send'] }));
      await flush();
    });
    expect(await screen.findByText(strings['e.eNoCurrent'])).toBeInTheDocument();
    expect(writes).toEqual([]);
    expect(locks.snapshot().get('email')).toBeUndefined();
  });

  it('a profile answer that names no address: Send refuses and no request leaves', async () => {
    const writes = start(() => ({ status: 200, body: { data: { id: UID, email_verified: true, pending_email: null } } }));
    render(<EmailSheet open onClose={() => undefined} onSent={() => undefined} />, { wrapper: wrap });
    await act(flush);
    fill();
    await send();
    expect(await screen.findByText(strings['e.eNoCurrent'])).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it('a refresh that failed with the address still cached: Send refuses until a read succeeds again', async () => {
    let up = true;
    const writes = start(() => (up ? { status: 200, body: good } : { status: 502, body: {} }));
    render(<EmailSheet open onClose={() => undefined} onSent={() => undefined} />, { wrapper: wrap });
    await act(flush);
    up = false;
    await act(async () => {
      await queryClient.refetchQueries();
      await flush();
    });
    fill();
    await send();
    expect(await screen.findByText(strings['e.eNoCurrent'])).toBeInTheDocument();
    expect(writes).toEqual([]);
    // A control: with the read back, the same send leaves.
    up = true;
    await act(async () => {
      await queryClient.refetchQueries();
      await flush();
    });
    await send();
    expect(writes.length).toBe(1);
  });
});
