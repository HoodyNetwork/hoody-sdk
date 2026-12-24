// The named states inside a chat app's drawer (People, Chats) are reached in a terminal of either size, as the
// page gate reaches them. At 80 columns the sections stand closed behind a button; a state whose steps cannot open them is
// skipped there in both sizes, and its picture is gone without a red.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, replayEnvOf, shotSteps, type ActingShot } from '../../../scripts/term/shot-replay';
import * as sem from '../../term/prim/semantics';
import shots from './shots';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const STATES = ['apps-people', 'apps-people-add', 'apps-people-invite', 'apps-chats', 'apps-chats-approve'];

for (const [cols, rows] of [[80, 24], [120, 40]] as const) for (const name of STATES) test(`${name} at ${cols}x${rows}: every step finds what it presses`, async () => {
  const shot = shots.find((x) => x.name === name)!;
  s = await renderPage({ page: 'bots', fx: shot.state ?? null, cols, rows, path: `/bots${shot.path ?? ''}` });
  expect(await replay(s as never, shotSteps(shot as ActingShot), replayEnvOf(s, cols, rows, sem as never))).toBe(null);
  expect(s.failures).toEqual([]);
}, 240_000);
