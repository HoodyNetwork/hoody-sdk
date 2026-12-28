// "Suggest another name" of Give it a link in the terminal (parts/LinkDrawers.tsx): the suggested name stands in the field, and a
// press of the button beside it shows another one in the field and in the address.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import '../../term/env/router-globals';
import { CoreQueryProvider, bootFixtureCore } from '@core';
import '@app/fixtures';
import { bump } from '@core/ctx';
import { useState } from 'react';
import { beginTermSession, type TermSession } from '../../term/env/session';
import { Box, FocusRoot } from '../../term/prim';
import { act, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { drawTest } from '../../term/prim/testing';
import type { BotView, LinkOffer } from './data';
import { GiveLinkDrawer } from './parts/LinkDrawers';
import strings from './strings.en.json';

let session: TermSession | null = null;
beforeEach(() => { session = beginTermSession(); bootFixtureCore({}); });
afterEach(() => { bump('signout'); session?.end(); session = null; });

const idle = {
  run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: async () => false, dismiss: () => undefined, held: () => undefined, dismissShown: async () => true, reset: () => undefined,
} as never;
const FIRST = 'smart-azure-bison-6gm4q', SECOND = 'sleek-teal-otter-9gcu2';
const offerOf = (suggestedLabel: string): LinkOffer => ({ door: 'ready', suggestedLabel, zone: 'bots.example.test' });

function Page() {
  const [offer, setOffer] = useState(offerOf(FIRST));
  const renew = async () => { const data = offerOf(SECOND); setOffer(data); return { data, isError: false }; };
  return <GiveLinkDrawer open onClose={() => undefined} bot={{ key: 'c1~global~chief', id: 'chief', uid: 'u', name: 'Chief' } as BotView} offer={offer} renewOffer={renew} create={idle} />;
}

test.each([[80, 24], [120, 40]])('a press shows another name in the field and the address (%d by %d)', async (cols, rows) => {
  const t = await drawTest(<CoreQueryProvider><FocusRoot><Box width={cols} height={rows}><Page /></Box></FocusRoot></CoreQueryProvider>, { width: cols, height: rows });
  const count = (frame: string, name: string) => frame.split(name).length - 1;
  const before = await t.settle();
  // Once in the address, once in the field.
  expect(count(before, FIRST)).toBe(2);
  const r = t.renderer as unknown as { root: never; stdin: never };
  const button = queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), 'button', { name: strings['newBot.reroll'] })[0];
  expect(button).toBeDefined();
  act(button!, 'press');
  const after = await t.settle();
  expect(count(after, FIRST)).toBe(0);
  expect(count(after, SECOND)).toBe(2);
  t.renderer.destroy();
}, 60_000);
