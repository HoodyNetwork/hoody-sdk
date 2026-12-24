// The Claude plan in the terminal's model chooser, the web's own rules (ModelChooser.claudeplan.test.tsx) through the
// presses a person makes: where the caller says the agent lists Claude Code, Anthropic's words say "Claude account or
// API key" (the plan way is worded "Claude account"), its setup step draws both ways as radio cards, the plan
// way says where a Claude plan works, and its setup leaves for the AI page as every leave does (a route for the CLI, never
// a URL). Without the offer: the key alone, as before.
import { handoff, providers, type Handoff } from '@core';
import { resetCore } from '@core/ctx';
import { startFixtureMode } from '@core/transport';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { useMemo } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { beginTermSession } from '../../term/env/session';
import { FocusRoot, PaneSize } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, getAllByRole, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { ModelChooser, type ChooserLeave, type ModelChooserProps } from './ModelChooser';
import { evidence7k } from './fixtures/evidence7k';
import type { ModelCatalogue } from './useModelCatalogue';

type Settled = providers.Settled<unknown>;
const none = () => Promise.resolve<Settled>({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
const api = (): providers.ProvidersApi => ({
  version: none, providers: none, provider: none, auth: none, catalogue: none as never, oauthPoll: none, pkcePoll: none, pkceStart: none, pkceCode: none,
  pkceCancel: none, keyPut: none, keyDelete: none, authTest: none, authDefault: none, oauthStart: none, oauthCancel: none, signOut: none,
});

const went: Array<[string, unknown]> = [];
const origin: Handoff['origin'] = { page: 'bots', href: '/bots?drawer=new', label: 'New Bot', focus: 'nb-model' };
const leave: ChooserLeave = {
  origin,
  draft: () => ({ kind: 'newBot', name: 'Ada', instructions: '', link: false, computer: 'c1', model: { spec: 'hoody-ai/hoody-free', consent: false } }),
  to: (id, dest, provider) => `/ai?dest=${dest}${provider ? `&p=${provider}` : ''}&handoff=${id}`,
};

function Host(p: Partial<ModelChooserProps> & { claude?: boolean }) {
  const { claude = false, ...rest } = p;
  const evidence = useMemo(() => evidence7k(claude ? 'claudeRows' : 'freeOnly', { claude }), [claude]);
  const cat: ModelCatalogue = {
    evidence, scope: evidence.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
    attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
  };
  return (
    <ModelChooser label="Model" catalogue={cat} computer={{ id: 'c1', name: 'atlas', row: { id: 'c1', project_id: 'p1', server_name: 'sv1' } }}
      rules={providers.rulesFor('bot')} purpose="bot" api={api} go={(to, o) => { went.push([to, o]); }} value="" onChoose={() => undefined} {...rest} />
  );
}

let t: TestTerm | null = null;
beforeEach(() => { went.length = 0; startFixtureMode(); });
afterEach(() => { t?.renderer.destroy(); t = null; resetCore(); }); // signed out for the next file (one process)

const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const wait = async (until: (f: string) => boolean) => {
  let f = await t!.settle();
  for (let i = 0; i < 100 && !until(f); i++) { await new Promise((r) => setTimeout(r, 20)); f = await t!.settle(); }
  return f;
};
const press = async (name: string | RegExp, role: 'button' | 'radio' = 'button') => {
  act(getAllByRole(tree(), role, { name })[0]!, 'press');
  await t!.settle();
  await new Promise((r) => setTimeout(r, 200));
  return t!.settle();
};
const draw = async (p: Parameters<typeof Host>[0]) => {
  t = await drawTest(<FocusRoot><OverlayHost><PaneSize><Host {...p} /></PaneSize></OverlayHost></FocusRoot>, { width: 100, height: 80 });
  await wait((x) => x.includes('Set up a provider'));
};
const radios = () => queryAllByRole(tree(), 'radio').map((n) => n.name);

test('the offer: Anthropic says "Claude account or API key", and its setup step draws both ways with the key chosen', async () => {
  await draw({ hasClaudePlan: true, leave });
  let f = await press('Anthropic');
  expect(f).toContain('Needs setup · Claude account or API key');
  f = await press('Set up Anthropic');
  expect(f).toContain('How do you want to use Claude on atlas?');
  expect(radios().some((n) => n.startsWith('Use your Claude account'))).toBe(true);
  expect(radios().some((n) => n.startsWith('Use an API key'))).toBe(true);
  // A Bot's list cannot use Claude Code: the key, the way that works here, is the one chosen.
  expect(f).toContain('Anthropic API key');
  expect(f).not.toContain('Set up your Claude account');
});

test('choosing the plan says where a Claude plan works; its setup leaves for the AI page\'s connect drawer at Anthropic', async () => {
  // A mount's own stores, as the terminal Hub gives every mount: the trip is stored there before the leave (with
  // nowhere to store it, the chooser asks "Leaving loses what you typed." instead).
  const mount = beginTermSession();
  try {
    startFixtureMode();
    await draw({ hasClaudePlan: true, leave });
    await press('Anthropic');
    await press('Set up Anthropic');
    const f = await press(/^Use your Claude account/, 'radio');
    expect(f).toContain('After signing in on atlas');
    // Where to choose the account afterwards: Model for the Bot, Helpers for its helpers (the sentence wraps, so the frame's
    // rows are read as one text).
    const flat = f.split('\n').map((l) => l.trim()).join(' ').replace(/\s+/g, ' ');
    expect(flat).toContain('After signing in on atlas, choose your Claude account in Model for the Bot or in Helpers for its helpers.');
    expect(f).not.toContain('Your Claude plan works for chats');
    expect(f).toContain('choose Use an API key above');
    expect(f).not.toContain('Anthropic API key');
    await press('Set up your Claude account');
    expect(went).toHaveLength(2);
    expect(went[0]).toEqual(['/bots?drawer=new', { replace: true }]);
    const to = String(went[1]![0]);
    expect(to.startsWith('/ai?dest=connect&p=anthropic&handoff=')).toBe(true);
    const id = /handoff=([0-9a-f]{16})$/.exec(to)?.[1] ?? '';
    expect(handoff.readHandoff('c1', id)?.dest).toBe('connect');
    expect(handoff.readHandoff('c1', id)?.provider).toBe('anthropic');
  } finally {
    t?.renderer.destroy();
    t = null;
    mount.end();
  }
});

test('a list that takes Claude Code\'s models opens on the plan, its setup the first action', async () => {
  await draw({ hasClaudePlan: true, claude: true, leave, purpose: 'agent', rules: providers.rulesFor('agent'), offer: { claude: true } });
  await press('Anthropic');
  const f = await press('Set up Anthropic');
  expect(f).toContain('Chats that Claude Code runs on atlas use your Claude plan.');
  expect(f).toContain('Set up your Claude account');
  expect(f).not.toContain('Anthropic API key');
});

test('no way to the AI page: the place in words, no button', async () => {
  await draw({ hasClaudePlan: true, leave: null, purpose: 'explain', rules: providers.rulesFor('explain') });
  await press('Anthropic');
  await press('Set up Anthropic');
  const f = await press(/^Use your Claude account/, 'radio');
  expect(f).toContain('To set it up, open the AI page and connect Anthropic.');
  expect(queryAllByRole(tree(), 'button').some((n) => n.name === 'Set up your Claude account')).toBe(false);
});

test('no offer: "Needs setup · API key" and the key alone, no choice', async () => {
  await draw({ leave });
  let f = await press('Anthropic');
  expect(f).toContain('Needs setup · API key');
  f = await press('Set up Anthropic');
  expect(f).toContain('Anthropic API key');
  expect(radios()).toEqual([]);
  expect(f).not.toContain('Claude plan');
  expect(f).not.toContain('Claude account');
});
