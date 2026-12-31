// The computer something is on, in the terminal: the same facts and the same ways as in the browser, each row opened by its key.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { bootFixtureCore } from '@core';
import { beginTermSession, type TermSession } from '../../term/env/session';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { routed } from '../layouts/termHarness';
import { ShellDataProvider, type ShellComputer } from '../../shell/context';
import { PagesProvider } from '../../shell/pageLinks';
import { ComputerSide } from './ComputerSide';

const GB = 1024 ** 3;
const atlas: ShellComputer = { id: 'a1b2c3d4e5f60718293a4b5c', name: 'atlas', state: 'running', server: { name: 'Swift Otter', city: 'Singapore' } };
let t: TestTerm | null = null;
let session: TermSession | null = null;
beforeEach(() => { session = beginTermSession({ webOrigin: 'https://hub.example.com' }); bootFixtureCore(); });
afterEach(() => { t?.renderer.destroy(); t = null; session?.end(); session = null; });

async function draw(listed: ShellComputer[], used: number): Promise<string> {
  const { element } = routed(() => (
    <FocusRoot>
      <PagesProvider pages={['computers', 'board', 'files'].map((id) => ({ id, path: `/${id}` })) as never}>
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: listed, computerId: atlas.id }}>
          <ComputerSide id={atlas.id} name="atlas" disk={{ used, total: 200 * GB }} here="files" />
        </ShellDataProvider>
      </PagesProvider>
    </FocusRoot>
  ));
  t = await drawTest(element, { width: 60, height: 24 });
  return t.settle();
}

test('says its state, place, server and room, and has its ways', async () => {
  const f = await draw([atlas], 12 * GB);
  for (const words of ['atlas', 'Running', 'Singapore', 'Swift Otter', '188 GB free', 'Terminal', 'Desktop', 'Programs', 'Settings']) expect(f).toContain(words);
  expect(f).not.toContain('Files');
});

test('an almost full disk is said in words', async () => {
  expect(await draw([atlas], 195 * GB)).toContain('Almost full');
});

test('one that is not listed is its name without ways', async () => {
  const f = await draw([], 12 * GB);
  expect(f).toContain('atlas');
  expect(f).not.toContain('Terminal');
});
