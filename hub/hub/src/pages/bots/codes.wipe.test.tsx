// A pairing code the field wiped (its context ended: a realm switch, a sign-out) leaves the holder too: a
// field shown again for that app finds no code to reveal.
// eslint-disable-next-line no-restricted-imports -- a router harness for the field's route wipe, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render } from '@testing-library/react';
import { bump } from '@core/ctx';
import { boot } from '@core/test/env';
import { installLanguage } from '@kit/lang';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { beginIssue, clearCode, heldCode, offerCode, resetCodesForTests } from './codes';
import { IssuedCodeField } from './parts/ChatPeople';

beforeEach(() => boot());
afterEach(() => {
  installLanguage('en', null, []);
  resetCodesForTests();
});

describe('the issued code field', () => {
  it('a wipe drops the holder\'s copy', async () => {
    const n = beginIssue('u1', 'ch1');
    expect(offerCode('u1', 'ch1', n, { code: 'PAIR-1234', expiresAt: 0, kind: 'invite' })).toBe(true);
    const code = heldCode('u1', 'ch1')!;
    const Field = () => <IssuedCodeField issued={code} label="Code" note="Send it" onWipe={() => clearCode('u1', 'ch1')} />;
    const router = createRouter({ routeTree: createRootRoute({ component: Field }), history: createMemoryHistory({ initialEntries: ['/'] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    expect(heldCode('u1', 'ch1')).not.toBeNull();
    await act(async () => {
      bump('test-wipe');
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(heldCode('u1', 'ch1')).toBeNull();
  });

  it('its expiry is written in the Hub language', async () => {
    // The Hub's language, not the browser's.
    installLanguage('de', {}, ['de']);
    const at = Date.UTC(2027, 0, 18, 21, 5);
    const Field = () => <IssuedCodeField issued={{ code: 'PAIR-1', expiresAt: at, kind: 'invite' }} label="Code" note="Send it" onWipe={() => undefined} />;
    const router = createRouter({ routeTree: createRootRoute({ component: Field }), history: createMemoryHistory({ initialEntries: ['/'] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    const de = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
    expect(document.body.textContent).toContain(de);
  });
});
