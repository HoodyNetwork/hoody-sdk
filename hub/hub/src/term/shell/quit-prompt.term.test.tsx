// The question before leaving the Hub (q) while something is at stake: "Leave the Hub now?", footer "y leave · n or
// Esc stay". Its button read "Go on anyway" and its running-work line "If you go on": the web's words for a switch
// that goes on (LeaveConfirm, which a terminal still asks before a realm switch). The prompt's own words name what it
// does: "Leave anyway", "If you leave".
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { useState } from 'react';
import type { PageManifest } from '@kit/page';
import { queryClient, registerSwitchGuard, switchLosses } from '@core';
import { discoverPages, visiblePages } from '../../app/pages';
import { useSayDraft } from '../../pages/bots/sayDrafts';
import { fixtureBoot } from '../app/boot';
import { beginTermSession, type TermSession } from '../env/session';
import type { TermBoot } from '../app/lifecycle';
import { createTermApp } from '../app/App';
import { TERM_WORDS } from '../app/termWords';
import { drawTest, type TestTerm } from '../prim/testing';
import strings from './strings.en.json';

setDefaultTimeout(30_000);

const SHELL = 'shell/strings.en.json';
const web = JSON.parse(readFileSync(path.resolve(import.meta.dir, '../..', SHELL), 'utf8')) as Record<string, string>;
let pages: readonly PageManifest[] = [];
let session: TermSession | null = null;
let boot: TermBoot | null = null;
let t: TestTerm | null = null;

beforeAll(async () => {
  pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false });
  session = beginTermSession();
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: 'schedules', fx: null });
  await boot.start(session, () => {});
});
afterAll(async () => {
  await t?.dispose();
  await boot?.dispose('term-quit');
  session?.end();
});

async function until(ok: (f: string) => boolean, ms = 4000): Promise<string> {
  const end = performance.now() + ms;
  let f = await t!.settle();
  while (!ok(f) && performance.now() < end) { await new Promise((r) => setTimeout(r, 30)); f = await t!.settle(); }
  return f;
}
const key = async (name: string) => {
  t!.mockInput.pressKey(name);
  await new Promise((r) => setTimeout(r, 40));
  return t!.settle();
};

test('q with unsaved work asks, and the button that leaves says so', async () => {
  const quits: string[] = [];
  const app = createTermApp({ pages, queryClient, path: '/schedules', onQuit: () => quits.push('quit') });
  t = await drawTest(app.element, { width: 80, height: 24 });
  await until((f) => f.includes('HOODY') && !f.includes('Loading…'));
  const LOSS = 'A draft of a new script is not saved.';
  const off = registerSwitchGuard(() => LOSS);
  try {
    await key('q');
    const f = await until((x) => x.includes(strings['leave.intro']));
    expect(f).toContain(strings['leave.intro']);
    expect(f).toContain(LOSS);
    // The shared button face; the footer names their keys once.
    expect(f).toContain(`[${web['leave.stay']}]  [Leave anyway]`);
    expect(f).toContain(strings['leave.keys']);
    expect(f).not.toContain(web['leave.confirm']!);
    expect(quits).toEqual([]);
    // n stays: the prompt closes and nothing left.
    const after = await key('n');
    expect(after).not.toContain(strings['leave.intro']);
    expect(quits).toEqual([]);
  } finally { off(); }
});

test('q with words typed to a Bot asks and names them, also after its box closed; n keeps them', async () => {
  await t?.dispose();
  const quits: string[] = [];
  const at: { draft: ReturnType<typeof useSayDraft> | null; close: () => void } = { draft: null, close: () => {} };
  function Box() { at.draft = useSayDraft('computer~helper', 'uid-1'); return null; }
  function Page() { const [on, setOn] = useState(true); at.close = () => setOn(false); return on ? <Box /> : null; }
  const app = createTermApp({ pages, queryClient, path: '/schedules', onQuit: () => quits.push('quit') });
  t = await drawTest(<>{app.element}<Page /></>, { width: 80, height: 24 });
  await until((f) => f.includes('HOODY') && !f.includes('Loading…'));
  try {
    at.draft!.setText('A long first message');
    at.close();
    await t.settle();
    // A realm switch keeps the words, so it is not asked about them.
    expect(switchLosses()).toEqual([]);
    await key('q');
    const f = await until((x) => x.includes(strings['leave.botDraft']));
    expect(f).toContain(strings['leave.botDraft']);
    expect(quits).toEqual([]);
    expect(await key('n')).not.toContain(strings['leave.intro']);
    expect(at.draft!.now()).toBe('A long first message');
    at.draft!.setText('');
    await key('q');
    // A moment later: `q` waits for a letter after it (keymap.ts LEAVE_SETTLE_MS).
    for (let i = 0; i < 60 && quits.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
    expect(quits).toEqual(['quit']);
  } finally { at.draft?.setText(''); }
});

test('the prompt\'s own words: the button and the running-work line say leave; the web\'s say go on', () => {
  expect(web['leave.confirm']).toBe('Go on anyway');
  expect(strings['leave.confirm']).toBe('Leave anyway');
  // The running-work line is the terminal variant of the web's (work runs from this Hub), with the action named.
  const variant = TERM_WORDS[SHELL]!;
  for (const k of ['leave.body_one', 'leave.body_other'] as const) {
    expect(variant[k]!.split('If you go on,').length).toBe(2);
    expect(strings[k]).toBe(variant[k]!.replace('If you go on,', 'If you leave,'));
  }
});
