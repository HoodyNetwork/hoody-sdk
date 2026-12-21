// Referrals cards in the terminal, as the web's (CreditCard.tsx, LinkCard.tsx):
//   - On hold names its due day only while something is on hold: an amount of 0.00 shows no "Next credit due";
//   - three active codes of your own: the line says no more can be made and the form to make one is not drawn, whatever
//     count of new codes the account still has left.
import { afterEach, expect, test } from 'bun:test';
// eslint-disable-next-line no-restricted-imports -- a router for FaqLink (a memory history), not page code (as writes.test.tsx)
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Text } from '@term/prim';
import { FocusRoot } from '../../term/prim';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { makeT } from '@kit/strings';
import { MEMBER } from './fixtures';
import { selectMe } from './logic';
import { CreditCard } from './parts/CreditCard';
import { LinkCard } from './parts/LinkCard';
import strings from './strings.en.json';

const t = makeT(strings) as never;
const LINK = 'https://api.hoody.com/auth/signup?ref=';
const code = (c: string, kind: 'random' | 'vanity') => ({ code: c, kind, state: 'active', link: LINK + c });
const meOf = (over: Record<string, unknown>) => selectMe({ data: { ...MEMBER, ...over } });

let term: TestTerm | null = null;
afterEach(() => { term?.renderer.destroy(); term = null; });
// The hold note's FaqLink reads the location: the card renders under a router.
const routed = (node: ReactNode) => {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{node}</> }), history: createMemoryHistory({ initialEntries: ['/referrals'] }) });
  return <RouterProvider router={router} />;
};
const draw = async (node: ReactNode) => {
  term = await drawTest(<FocusRoot>{routed(node)}</FocusRoot>, { width: 120, height: 40 });
  return term.settle();
};

test('nothing on hold: no due day, even with a release date the API still sends', async () => {
  const frame = await draw(<CreditCard t={t} me={meOf({ credit: { ...MEMBER.credit, pending: '0.00' }, next_release_at: '2026-12-03T00:00:00.000Z' })} />);
  expect(frame).not.toContain('Next credit due');
  // Control: something on hold names its day.
  term!.renderer.destroy();
  term = null;
  const held = await draw(<CreditCard t={t} me={meOf({})} />);
  expect(held).toContain('Next credit due');
});

test('three active codes of your own: no more can be made, and no form, though the account has codes left', async () => {
  const me = meOf({ codes: [code('k7m2q9xa', 'random'), code('maya-builds', 'vanity'), code('fresh-one', 'vanity'), code('third-one', 'vanity')], vanity_codes_left: 2 });
  const frame = await draw(<LinkCard t={t} me={me} copy noCustom={false} form={<Text>FORM-HERE</Text>} />);
  expect(frame).toContain('No more codes of your own can be made now.');
  expect(frame).not.toContain('FORM-HERE');
  // Control: two active codes still take the form.
  term!.renderer.destroy();
  term = null;
  const two = meOf({ codes: [code('k7m2q9xa', 'random'), code('maya-builds', 'vanity'), code('fresh-one', 'vanity')], vanity_codes_left: 1 });
  expect(await draw(<LinkCard t={t} me={two} copy noCustom={false} form={<Text>FORM-HERE</Text>} />)).toContain('FORM-HERE');
});
