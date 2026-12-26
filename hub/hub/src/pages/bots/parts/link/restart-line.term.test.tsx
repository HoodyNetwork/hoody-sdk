// The words with the restart behind them, wherever a page puts them: the button is a box, and a box inside a run of text ends the
// whole page in a terminal. So each surrounding a page uses is drawn once with the button there.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import '../../../../term/env/router-globals';
import { CoreQueryProvider, bootFixtureCore } from '@core';
import '@app/fixtures';
import { bump } from '@core/ctx';
import { Band, EmptyState, Notice, OutcomeBanner, Row, Stack } from '@kit';
import { beginTermSession, type TermSession } from '../../../../term/env/session';
import { drawTest } from '../../../../term/prim/testing';
import { Box, FocusRoot } from '../../../../term/prim';
import { restartTarget } from '../../data';
import { TooOldLine } from '../AgentTooOld';
import { KeyDrawer } from '../LinkDrawers';
import words from './Access.strings.en.json';

let session: TermSession | null = null;
beforeEach(() => { session = beginTermSession(); bootFixtureCore({}); });
afterEach(() => { bump('signout'); session?.end(); session = null; });

const idle = {
  run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: async () => false, dismiss: () => undefined, held: () => undefined, dismissShown: async () => true, reset: () => undefined,
} as never;

/** What is drawn, as one line of words: a sentence may wrap anywhere. */
async function draw(node: ReactNode): Promise<string> {
  const t = await drawTest(<CoreQueryProvider><FocusRoot><Box width={120} height={60}>{node}</Box></FocusRoot></CoreQueryProvider>, { width: 120, height: 60 });
  const frame = await t.settle();
  t.renderer.destroy();
  return frame.replace(/[│┃▌█▀▄░]/g, ' ').replace(/\s+/g, ' ');
}

const ATLAS = 'c-atlas';
const line = (): ReactNode => <TooOldLine computerId={ATLAS} needs="bot_key_access">Too old for this.</TooOldLine>;
const places: Record<string, () => ReactNode> = {
  'a band': () => <Band size="table">{line()}</Band>,
  'a warning band in a stack': () => <Stack gap={2}><Band tone="warn" size="table">{line()}</Band></Stack>,
  'a paragraph': () => <p>{line()}</p>,
  'an empty page': () => <EmptyState icon="info" title="Title" body={line()} />,
  'a small empty state': () => <EmptyState size="sm" icon="info" title="Title" body={line()} />,
  'a notice': () => <Notice>{line()}</Notice>,
  'a row': () => <Row gap={2} wrap align="center">{line()}</Row>,
  'a failed save': () => <OutcomeBanner kind="failed" title="Failed" body={line()} />,
};

test('the computer is known, so there is something to restart', () => { expect(restartTarget(ATLAS)).not.toBeNull(); });

for (const [name, node] of Object.entries(places)) {
  test(`in ${name}: the words and the button are drawn`, async () => { expect(await draw(node())).toMatch(/Too old for this\..*Restart/); });
}

test('the New key form on a computer that is too old: the page draws, with the words and the button', async () => {
  const f = await draw(<KeyDrawer open linkId="L1" onClose={() => undefined} editing={null} rights accessCap={false} computerId={ATLAS} mint={idle} edit={idle} />);
  expect(f).toContain(words['full.agentOld']);
  expect(f).toMatch(/Restart/);
});
