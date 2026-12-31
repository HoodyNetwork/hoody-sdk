// The New key form in the terminal (parts/LinkDrawers.tsx, drawn by the kit's terminal Drawer and RadioGroup): it starts on
// "Can only chat", and on "Full access" with the reason only where the computer's agent is known to refuse such a key.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import '../../../../term/env/router-globals';
import { CoreQueryProvider, bootFixtureCore } from '@core';
import '@app/fixtures';
import { bump } from '@core/ctx';
import { beginTermSession, type TermSession } from '../../../../term/env/session';
import { drawTest } from '../../../../term/prim/testing';
import { Box, FocusRoot } from '../../../../term/prim';
import openWords from '../ChatOpen.strings.en.json';
import { KeyDrawer } from '../LinkDrawers';
import type { KeyAccessCap } from '../../data';
import words from './Access.strings.en.json';

let session: TermSession | null = null;
beforeEach(() => { session = beginTermSession(); bootFixtureCore({}); });
afterEach(() => { bump('signout'); session?.end(); session = null; });

const idle = {
  run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: async () => false, dismiss: () => undefined, held: () => undefined, dismissShown: async () => true, reset: () => undefined,
} as never;

/** The form as one line of words: a sentence may wrap anywhere. */
async function draw(cap: KeyAccessCap, { rights = true, cols = 120, rows = 60 }: { rights?: boolean; cols?: number; rows?: number } = {}): Promise<string> {
  const t = await drawTest(
    <CoreQueryProvider><FocusRoot><Box width={cols} height={rows}><KeyDrawer open linkId="L1" onClose={() => undefined} editing={null} rights={rights} accessCap={cap} mint={idle} edit={idle} /></Box></FocusRoot></CoreQueryProvider>,
    { width: cols, height: rows },
  );
  const frame = await t.settle();
  t.renderer.destroy();
  return frame.replace(/[│┃▌█▀▄░]/g, ' ').replace(/\s+/g, ' ');
}

test('an agent known to be too old: the form starts on full access and says why', async () => {
  const f = await draw(false);
  expect(f).toContain(words['full.agentOld']);
  expect(f).not.toContain(words['chat.note']);
});

test('an API that offers no choice: the form says what the key opens, on a small screen too', async () => {
  for (const [cols, rows] of [[80, 24], [120, 60]] as const) {
    const f = await draw(null, { rights: false, cols, rows });
    expect(f, `${cols}x${rows}`).toContain(words.opens);
    expect(f, `${cols}x${rows}`).not.toContain(words['full.line']);
    // Before the key is made, also what whoever holds it can ask the Bot for.
    expect(f, `${cols}x${rows}`).toContain(openWords.warn);
  }
  expect(await draw(true)).not.toContain(words.opens);
});

test('an agent that takes such keys, did not answer yet or could not be asked: it starts on chat', async () => {
  for (const cap of [true, undefined, null]) {
    const f = await draw(cap);
    expect(f, String(cap)).toContain(words['chat.note']);
    // Even such a key lets people ask for what is on the Bot's computer.
    expect(f, String(cap)).toContain(openWords.warn);
    expect(f, String(cap)).not.toContain(words['full.agentOld']);
  }
});
