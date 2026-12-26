// The model chooser in the terminal, through the presses a person makes: open a provider, open its setup step, close
// it; type a key and save. Each of these moved the focus by asking `document` (the step's heading, the control the
// step opened from, requestAnimationFrame) and ended the whole Hub with TERM_GLOBAL; now they go through
// pickerFocus.web.ts. After every step the focus is where the web puts it
// (the view's heading, the chip or button that opened it), on something drawn, never nowhere.
import { providers } from '@core';
import { resetCore } from '@core/ctx';
import { startFixtureMode } from '@core/transport';
import { afterEach, beforeEach, expect, setDefaultTimeout, test } from 'bun:test';
import { useEffect, useMemo, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { beginTermSession } from '../../term/env/session';
import { setStyleTable } from '../../term/jsx/style';
import { installStyleTable } from '../../../scripts/term/style-table';
import { FocusRoot, PaneSize } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, focusedNode, getAllByRole, getByRole, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { Drawer } from '../overlays/Drawer';
import overlay from '../overlays/strings.en.json';
import { ModelChooser } from './ModelChooser';
import { evidence7k } from './fixtures/evidence7k';
import type { AttemptView, ModelCatalogue } from './useModelCatalogue';

setDefaultTimeout(60_000); // every step waits for the drawn screen: up to 10 s on a busy machine

type Settled = providers.Settled<unknown>;
const ok = (body: unknown): Settled => ({ ok: true, body });
const none = () => Promise.resolve<Settled>({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
let keys = 0;
/** The answer to a key's save. */
let saved: () => Promise<Settled> = () => Promise.resolve(ok({ check: 'valid' }));
const api = (): providers.ProvidersApi => ({
  version: none, providers: none, provider: none, auth: none, catalogue: none as never, oauthPoll: none, pkcePoll: none, pkceStart: none, pkceCode: none,
  pkceCancel: none, keyPut: () => { keys += 1; return saved(); }, keyDelete: none, authTest: none, authDefault: none,
  oauthStart: none, oauthCancel: none, signOut: none,
});

/** A catalogue that holds the fixture evidence and settles a setup attempt as "still needs setup" (no read is made). */
function Host({ onBackKey }: { onBackKey?: () => void }) {
  const evidence = useMemo(() => evidence7k('freeOnly'), []);
  const [setup, setSetup] = useState<AttemptView | null>(null);
  const cat: ModelCatalogue = {
    evidence, scope: evidence.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup,
    attempt: (a) => {
      setSetup({ id: 1, provider: a.provider, spec: a.spec ?? null, intent: a.intent, minSeq: 1, result: { kind: 'still_needs' } });
      return { id: 1, minSeq: 1, alive: () => true, end: () => setSetup(null) };
    },
  };
  const [value, setValue] = useState('');
  return (
    <ModelChooser label="Model" catalogue={cat} computer={{ id: 'c1', name: 'atlas', row: { id: 'c1', project_id: 'p1', server_name: 'sv1' } }}
      rules={providers.rulesFor('bot')} purpose="bot" api={api} go={() => undefined} value={value} onBackKey={onBackKey}
      onChoose={(c) => { if (c.kind === 'model') setValue(c.spec); }} />
  );
}

/** The chooser as a step of a drawer that stood open before it (New Bot's). */
function Step({ onBackKey }: { onBackKey: () => void }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(true), []);
  return on ? <Host onBackKey={onBackKey} /> : null;
}

let t: TestTerm | null = null;
// The fixture session (no network): the chooser binds its setup step to the signed-in context.
beforeEach(() => { keys = 0; saved = () => Promise.resolve(ok({ check: 'valid' })); startFixtureMode(); });
// Signed out again: one process runs every file, and the next one must not find this account.
afterEach(() => { t?.renderer.destroy(); t = null; resetCore(); });

const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const wait = async (until: (f: string) => boolean) => {
  let f = await t!.settle();
  for (let i = 0; i < 100 && !until(f); i++) { await new Promise((r) => setTimeout(r, 20)); f = await t!.settle(); }
  return f;
};
/** A press, then long enough for a deferred focus move (pickerFocus tries at 0, 40 and 120 ms). */
const press = async (name: string | RegExp) => {
  act(getAllByRole(tree(), 'button', { name })[0]!, 'press');
  await t!.settle();
  await new Promise((r) => setTimeout(r, 200));
  return t!.settle();
};
/** The focused control, which must be one that is drawn. */
const focused = () => {
  const n = focusedNode(tree());
  expect(n).not.toBeNull();
  expect(n!.box[2]).toBeGreaterThan(0);
  expect(n!.box[3]).toBeGreaterThan(0);
  return `${n!.role} ${n!.name}`;
};
const draw = async () => {
  t = await drawTest(<FocusRoot><OverlayHost><PaneSize><Host /></PaneSize></OverlayHost></FocusRoot>, { width: 100, height: 80 });
  const f = await wait((x) => x.includes('Set up a provider'));
  expect(f).toContain('Ready to use');
};

test('open a provider, then Back: the ready models again, with the focus on a control', async () => {
  await draw();
  let f = await press('Anthropic');
  expect(f).toContain('Back to ready models');
  expect(focused()).toBe('heading Anthropic');
  f = await press(/Back to ready models/);
  expect(f).toContain('Ready to use');
  expect(f).not.toContain('Back to ready models');
  // As on the web: back on the chip that opened the provider.
  expect(focused()).toBe('button Anthropic');
});

test('the setup step opens and closes with the focus on a control', async () => {
  await draw();
  await press('Anthropic');
  let f = await press('Set up Anthropic');
  expect(f).toContain('Anthropic API key');
  expect(focused()).toBe('heading Set up Anthropic');
  f = await press(/Back to models/);
  expect(f).not.toContain('Anthropic API key');
  expect(f).toContain('Set up Anthropic');
  // The step closed: back on the button that opened it.
  expect(focused()).toBe('button Set up Anthropic');
});

test('the setup step stands alone, as on the web: no heading of the list over it; after Back the heading is there again', async () => {
  installStyleTable(100);
  try {
    const first = (f: string) => f.split('\n').map((l) => l.trim()).filter((l) => l !== '')[0];
    await draw();
    await press('Anthropic');
    let f = await press('Set up Anthropic');
    expect(f).toContain('Anthropic API key');
    expect(first(f)).toContain('Back to models');
    expect(focused()).toBe('heading Set up Anthropic');
    f = await press(/Back to models/);
    expect(first(f)).toContain('Back to ready models');
    expect(getAllByRole(tree(), 'heading', { name: 'Anthropic' })).toHaveLength(1);
    expect(focused()).toBe('button Set up Anthropic');
  } finally {
    setStyleTable(null);
  }
});

test('a key is typed and saved: the step answers and the focus stays on a control', async () => {
  // A mount's own stores and locks, as the terminal Hub gives every mount: the save is held there before the key leaves
  // (with nowhere to hold it, no key is sent).
  const mount = beginTermSession();
  try {
    startFixtureMode();
    await draw();
    await press('Anthropic');
    await press('Set up Anthropic');
    const field = queryAllByRole(tree(), 'textbox').find((n) => /Anthropic API key/.test(n.name))!;
    expect(field).toBeDefined();
    act(field, 'type', 'fixture-key-1');
    await t!.settle();
    act(getByRole(tree(), 'button', { name: 'Check and save' }), 'press');
    const f = await wait((x) => /Key saved|still needs setup/.test(x));
    expect(keys).toBe(1);
    expect(f).toMatch(/Key saved|still needs setup/);
    await new Promise((r) => setTimeout(r, 200));
    await t!.settle();
    // The step's answer is read from its heading.
    expect(focused()).toBe('heading Set up Anthropic');
  } finally {
    t?.renderer.destroy();
    t = null;
    mount.end();
  }
});

// A refusal is about the field, so the field takes the keyboard. Any other failure leaves it on the button: in the terminal
// a button that is off keeps it.
for (const [what, code, status, where] of [['refused', 'api_key_refused', 422, 'textbox Anthropic API key'], ['not saved', 'unexpected', 500, 'button Check and save']] as const) {
  test(`a key ${what} after a press of "Check and save": the keyboard is on the ${where.split(' ')[0]}`, async () => {
    const mount = beginTermSession();
    try {
      startFixtureMode();
      saved = () => Promise.resolve<Settled>({ ok: false, err: { kind: 'failed', code, status, retryAfter: null, details: {} } });
      await draw();
      await press('Anthropic');
      await press('Set up Anthropic');
      act(queryAllByRole(tree(), 'textbox').find((n) => /Anthropic API key/.test(n.name))!, 'type', 'a fixture key');
      await t!.settle();
      act(getByRole(tree(), 'button', { name: 'Check and save' }), 'focus');
      await t!.settle();
      t!.mockInput.pressEnter();
      await wait(() => keys === 1);
      await new Promise((r) => setTimeout(r, 200));
      await t!.settle();
      expect(focused()).toBe(where);
    } finally {
      t?.renderer.destroy();
      t = null;
      mount.end();
    }
  });
}

test('Escape in a chooser in a drawer goes back, but waits while a key is being saved', async () => {
  const mount = beginTermSession();
  try {
    startFixtureMode();
    let backs = 0, closes = 0, answer: (r: Settled) => void = () => undefined;
    saved = () => new Promise((r) => { answer = r; });
    t = await drawTest(
      <FocusRoot><OverlayHost><Drawer resizeKey="chooser-step" isOpen onOpenChange={() => { closes += 1; }} title="Choose a model"><Step onBackKey={() => { backs += 1; }} /></Drawer></OverlayHost></FocusRoot>,
      { width: 100, height: 80 },
    );
    await wait((x) => x.includes('Set up a provider'));
    t.mockInput.pressEscape();
    await t.settle();
    expect([backs, closes]).toEqual([1, 0]);
    await press('Anthropic');
    await press('Set up Anthropic');
    act(queryAllByRole(tree(), 'textbox').find((n) => /Anthropic API key/.test(n.name))!, 'type', 'a fixture key');
    await t.settle();
    act(getByRole(tree(), 'button', { name: 'Check and save' }), 'press');
    await wait(() => keys === 1);
    expect(await t.settle()).not.toContain(overlay.busyHint);
    t.mockInput.pressEscape();
    const f = await wait((x) => x.includes(overlay.busyHint));
    expect(f).toContain(overlay.busyHint);
    expect(f).toContain('Set up Anthropic');
    expect([backs, closes]).toEqual([1, 0]);
    answer(ok({ check: 'valid' }));
    await wait((x) => /Key saved|still needs setup/.test(x));
    expect(await t.settle()).not.toContain(overlay.busyHint);
    t.mockInput.pressEscape();
    await t.settle();
    expect([backs, closes]).toEqual([2, 0]);
  } finally {
    t?.renderer.destroy();
    t = null;
    mount.end();
  }
}, 30_000);
