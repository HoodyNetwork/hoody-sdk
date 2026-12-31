// The review model in the terminal on real core (fixture transport): the Hub's one model list (kit/pick, in its terminal
// drawing) with the agent's rules, "Automatic" as its inherit row, never a Model Fusion composite or Hoody Decide; a pick
// reaches the caller once, judged on the evidence the picker showed (the web's ReviewModel.test.tsx, in the terminal).
import { afterEach, beforeEach, expect, test } from 'bun:test';
import '../../../term/env/router-globals';
import { answers, bootFixtureCore, providers, reply, useCurrentComputer } from '@core';
import { bump } from '@core/ctx';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/history';
import { createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { beginTermSession, type TermSession } from '../../../term/env/session';
import { FocusRoot, PaneSize } from '../../../term/prim';
import { OverlayHost } from '../../../term/prim/Overlay';
import { parseSearch, stringifySearch } from '../../../term/app/router';
import { act, focusedNode, queryAllByRole, semanticsOf, type SemRoot } from '../../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { ReviewModel } from './ReviewModel';
import strings from './FileSettings.strings.en.json';

const FREE = 'hoody-ai/hoody-free';
const GPT = 'openai/gpt-5';
const st = (state: string) => ({ state, via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] });

let t: TestTerm | null = null;
let session: TermSession | null = null;
/** The computer says which providers it has only once this opens: until then the chooser has read no models. */
let gate: Promise<void> = Promise.resolve();
beforeEach(() => {
  session = beginTermSession();
  gate = Promise.resolve();
  bootFixtureCore({
    rules: [
      reply(providers.providerRoutes.version, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null })),
      reply(providers.providerRoutes.providers, () => gate.then(() => answers.ok({ providers: [
        { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: st('ready') },
        { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', status: st('ready') },
        { id: 'fusion', prefix: 'fusion/', display_name: 'Model Fusion', status: st('ready') },
      ] }))),
      reply(providers.providerRoutes.models, (req) => answers.ok({
        models: req.query.ready === 'true'
          ? [{ spec: FREE, display_name: 'Hoody Free' }, { spec: GPT, display_name: 'GPT-5' }, { spec: 'hoody-ai/hoody-decide', display_name: 'Hoody Decide' }, { spec: 'fusion/team', display_name: 'Team blend' }]
          : [{ spec: FREE, display_name: 'Hoody Free' }, { spec: GPT, display_name: 'GPT-5' }, { spec: 'hoody-ai/hoody-decide', display_name: 'Hoody Decide' }, { spec: 'fusion/team', display_name: 'Team blend' }],
      })),
    ],
  });
});
afterEach(() => { t?.renderer.destroy(); t = null; bump('signout'); session?.end(); session = null; });

const calls = { pick: [] as Array<[string, string, boolean]>, refused: [] as Array<[string, string, string]>, closed: 0 };
let held = '';
function Page() {
  const target = useCurrentComputer();
  const [open, setOpen] = useState(true);
  return (
    <ReviewModel member="reviewer_model" name="helper" value={held} target={target} realm="global" isDisabled={false}
      isOpen={open} onOpenChange={(to) => { setOpen(to); if (!to) calls.closed += 1; }}
      onPick={(m, spec, unknown) => { calls.pick.push([m, spec, unknown]); }}
      onRefused={(m, spec, why) => { calls.refused.push([m, spec, why]); }} />
  );
}
function mounted(): ReactNode {
  const root = createRootRoute({ component: Page });
  const index = createRoute({ getParentRoute: () => root, path: '/', component: () => null });
  const router = createRouter({ routeTree: root.addChildren([index]), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  return <QueryClientProvider client={new QueryClient()}><FocusRoot><OverlayHost><PaneSize><RouterProvider router={router as never} /></PaneSize></OverlayHost></FocusRoot></QueryClientProvider>;
}
const sem = () => semanticsOf(t!.renderer as unknown as SemRoot);
const settle = async () => {
  await t!.settle();
  await new Promise((r) => setTimeout(r, 60));
  return t!.settle();
};
const draw = async () => {
  calls.pick.length = 0; calls.refused.length = 0; calls.closed = 0;
  t = await drawTest(mounted(), { width: 120, height: 50 });
  let f = await settle();
  for (let i = 0; i < 20 && !f.includes('GPT-5'); i++) f = await settle();
  return f;
};

test('opens for the member asked, Automatic as its own row, ready models, never a Fusion composite or Hoody Decide', async () => {
  const f = await draw();
  expect(f).toContain(strings['review.reviewer_model.pick'].replace('{{name}}', 'helper'));
  expect(f).toContain(strings['review.auto']);
  expect(f).toContain('GPT-5');
  expect(f).not.toContain('Team blend');
  expect(f).not.toContain('Hoody Decide');
}, 30_000);

test('a ready pick reaches the caller once, judged ready, and the drawer closes', async () => {
  let f = await draw();
  const [row] = queryAllByRole(sem(), 'radio', { name: /GPT-5/ });
  expect(row, f).toBeDefined();
  act(row!, 'press');
  f = await settle();
  expect(calls.pick, `${JSON.stringify(calls)} ${f}`).toEqual([['reviewer_model', GPT, false]]);
  expect(calls.refused).toEqual([]);
  expect(calls.closed).toBeGreaterThan(0);
}, 30_000);

// mutant: only "Current: …" and a placeholder until the models were read: the person had to wait to go back to Automatic.
test("Automatic needs no model list: it is offered before the computer's models are read, and Enter on it is taken", async () => {
  gate = new Promise<void>(() => {});
  held = 'openai/other';
  calls.pick.length = 0; calls.refused.length = 0; calls.closed = 0;
  try {
    t = await drawTest(mounted(), { width: 120, height: 50 });
    let f = await settle();
    for (let i = 0; i < 20 && !f.includes(strings['review.reviewer_model.pick'].replace('{{name}}', 'helper')); i++) f = await settle();
    const [auto] = queryAllByRole(sem(), 'radio', { name: new RegExp(`^${strings['review.auto']}`) });
    expect(auto, f).toBeDefined();
    // The search is the first stop; the row above the model in use is Automatic.
    t!.mockInput.pressArrow('down');
    await settle();
    t!.mockInput.pressArrow('up');
    await settle();
    expect(focusedNode(sem())?.name).toMatch(new RegExp(`^${strings['review.auto']}`));
    t!.mockInput.pressEnter();
    f = await settle();
    expect(calls.pick, `${JSON.stringify(calls)} ${f}`).toEqual([['reviewer_model', '', false]]);
    expect(calls.refused).toEqual([]);
    expect(calls.closed).toBeGreaterThan(0);
  } finally {
    held = '';
  }
}, 30_000);

// mutant: Automatic was the drawer's first control while the models were read, so it had the focus: a quick Enter gave up
// the model in use.
test('the list opens in its search, so Enter chooses nothing, before the models are read and after', async () => {
  let open!: () => void;
  gate = new Promise<void>((r) => { open = r; });
  held = GPT;
  calls.pick.length = 0; calls.refused.length = 0; calls.closed = 0;
  try {
    t = await drawTest(mounted(), { width: 120, height: 50 });
    let f = await settle();
    for (let i = 0; i < 20 && queryAllByRole(sem(), 'radio').length === 0; i++) f = await settle();
    await new Promise((r) => setTimeout(r, 700)); // longer than the moment in which a key does not press what just opened
    expect(focusedNode(sem())?.role, `${focusedNode(sem())?.name} ${f}`).toBe('searchbox');
    t!.mockInput.pressEnter();
    await settle();
    open();
    for (let i = 0; i < 20 && queryAllByRole(sem(), 'radio').length < 3; i++) f = await settle();
    expect(focusedNode(sem())?.role, `${focusedNode(sem())?.name} ${f}`).toBe('searchbox');
    t!.mockInput.pressEnter();
    await settle();
    expect(calls).toEqual({ pick: [], refused: [], closed: 0 });
  } finally {
    held = '';
  }
}, 30_000);
