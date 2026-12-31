// The window of a link to one file in the terminal: the same words as on the web, and a link is made by its own press alone.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { QueryClientProvider } from '@tanstack/react-query';
import { fixtureWorld, queryClient } from '@core';
import { bootFixtureCore } from '../../../core/fixture-boot';
import { setProxyDomain } from '../../../core/hosts';
import { installTransport } from '../../../core/transport';
import { beginTermSession, type TermSession } from '../../../term/env/session';
import { FocusRoot } from '../../../term/prim';
import { OverlayHost } from '../../../term/prim/Overlay';
import { act, queryAllByRole, semanticsOf, type SemRoot } from '../../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { linkWhoStrings as whoWords, privateRules } from '../../computers/fixtures.links';
import { oneFileRules, oneFileSends, resetOneFile } from './fixtures';
import { OneFileWindow } from './OneFileWindow';
import strings from './oneFile.strings.en.json';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
let t: TestTerm | null = null;
let s: TermSession | null = null;
// The Hub's own query client: a change reads its list again through that one.
beforeEach(() => { s = beginTermSession(); queryClient.clear(); resetOneFile(); bootFixtureCore({ rules: [...oneFileRules(), ...privateRules] }); setProxyDomain('computers.cloud.test'); });
afterEach(() => { t?.renderer.destroy(); t = null; setProxyDomain(null); installTransport(null); s?.end(); s = null; });
const sem = () => semanticsOf(t!.renderer as unknown as SemRoot);
const button = (name: string | RegExp) => queryAllByRole(sem(), 'button', { name })[0];
async function until(what: string, ok: (frame: string) => boolean): Promise<string> {
  let frame = await t!.settle();
  for (let i = 0; i < 40 && !ok(frame); i++) { await new Promise((r) => setTimeout(r, 100)); frame = await t!.settle(); }
  if (!ok(frame)) throw new Error(`never came: ${what}. Shown: ${frame.replace(/\s+/g, ' ')}`);
  return frame;
}

test('says who can open it, makes the link on its press, and lists it with Take back', async () => {
  t = await drawTest(
    <QueryClientProvider client={queryClient}><FocusRoot><OverlayHost>
      <OneFileWindow ask={{ target, name: 'atlas', path: '/srv/report.pdf' }} onClose={() => undefined} />
    </OverlayHost></FocusRoot></QueryClientProvider>, { width: 110, height: 50 },
  );
  await until('who can open it', (f) => f.includes(whoWords.nobody));
  await until('Make the link, ready', () => !!button(strings.make) && button(strings.make)!.states.disabled !== true);
  expect(oneFileSends).toEqual([]);
  act(button(strings.make)!, 'press');
  await until('the send', () => oneFileSends.length > 0);
  expect(oneFileSends).toHaveLength(1);
  const frame = await until('Take back beside the new link', () => !!button('Take back the link to report.pdf'));
  expect(frame).toContain(strings.take);
  expect(queryAllByRole(sem(), 'button').map((b) => b.name)).toContain('Take back the link to report.pdf');
}, 60_000);
