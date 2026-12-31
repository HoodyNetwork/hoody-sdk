// "Suggest another name" of Give it a link in the terminal (parts/LinkDrawers.tsx): the suggested name stands in the field, and a
// press of the button beside it shows another one in the field and in the address. The field is in the row "Name in the address".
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
import calm from './parts/link/calm.strings.en.json';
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
  // Once in the address, once as the answer of the closed row "Name in the address".
  expect(count(before, FIRST)).toBe(2);
  const r = t.renderer as unknown as { root: never; stdin: never };
  const buttons = () => queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), 'button');
  // The field and its button stand in that row, which is named by its label and its answer.
  const row = buttons().find((b) => b.name.startsWith(calm.name));
  expect(row, 'the row of the name').toBeDefined();
  act(row!, 'press');
  // The open row keeps its answer: the address, the row and the field.
  expect(count(await t.settle(), FIRST)).toBe(3);
  const button = buttons().find((b) => b.name === strings['newBot.reroll']);
  expect(button).toBeDefined();
  act(button!, 'press');
  const after = await t.settle();
  expect(count(after, FIRST)).toBe(0);
  expect(count(after, SECOND)).toBe(3);
  t.renderer.destroy();
}, 60_000);
