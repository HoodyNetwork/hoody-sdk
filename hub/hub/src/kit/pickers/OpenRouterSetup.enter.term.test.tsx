// The OpenRouter sign-in in the terminal: Enter in the field of the pasted address sends its code, as Finish does. Once, never
// from an empty field, and the key that sent it presses nothing else: the sign-in it started is not cancelled by a next Enter.
import type { providers } from '@core';
import { resetCore } from '@core/ctx';
import { startFixtureMode } from '@core/transport';
import { afterEach, beforeEach, expect, setDefaultTimeout, test } from 'bun:test';
import { FocusRoot } from '../../term/prim';
import { act, focusedNode, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { OpenRouterSetup } from './OpenRouterSetup';
import strings from './ProviderSetup.strings.en.json';

setDefaultTimeout(30_000);

type Settled = providers.Settled<unknown>;
const ok = (body: unknown): Promise<Settled> => Promise.resolve({ ok: true, body });
const AUTH = 'https://openrouter.ai/auth?callback_url=http%3A%2F%2Flocalhost%3A53781%2Fcallback&code_challenge=abc&code_challenge_method=S256';
const PASTE = 'http://localhost:53781/callback?code=c0de-7f3a9bc1';

let t: TestTerm | null = null;
// The fixture session (no network): the step binds its sends to the signed-in context.
beforeEach(() => startFixtureMode());
// Signed out again: one process runs every file, and the next one must not find this account.
afterEach(() => { t?.renderer.destroy(); t = null; resetCore(); });

/** The step over an agent whose job stays open; `answers` are the answers to the code, in order. */
async function draw(answers: Array<() => Promise<Settled>>) {
  const did = { codes: 0, cancels: 0, backs: 0 };
  const api = {
    auth: () => ok({ auth: { oauth_stored: false } }),
    pkceStart: () => ok({ job_id: 'j1', verification_uri: AUTH }),
    pkcePoll: () => ok({ state: 'pending', needs_code: true, verification_uri: AUTH }),
    pkceCode: () => { did.codes += 1; return answers[did.codes - 1]!(); },
    pkceCancel: () => { did.cancels += 1; return ok({}); },
  } as unknown as providers.ProvidersApi;
  const env: providers.Env = {
    sleep: (ms) => (ms === 0 ? Promise.resolve() : new Promise<void>(() => undefined)),
    now: () => 1_000_000, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'idem-1', digest: () => Promise.resolve(null), alive: () => true,
  };
  t = await drawTest(<FocusRoot><OpenRouterSetup api={api} env={env} onSigned={() => undefined} onBack={() => { did.backs += 1; }} /></FocusRoot>, { width: 100, height: 30 });
  await wait((f) => f.includes(strings['or.finish']));
  return did;
}
async function wait(until: (f: string) => boolean): Promise<string> {
  let f = await t!.settle();
  for (let i = 0; i < 100 && !until(f); i++) { await new Promise((r) => setTimeout(r, 20)); f = await t!.settle(); }
  return f;
}
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const field = () => queryAllByRole(tree(), 'textbox', { name: strings['or.paste'] })[0]!;
const later = async () => { await new Promise((r) => setTimeout(r, 1500)); await t!.settle(); };

test('Enter in the field sends the code once, and nothing from an empty field; Enter again cancels nothing', async () => {
  const did = await draw([() => ok({ submitted: true })]);
  act(field(), 'focus');
  await t!.settle();
  t!.mockInput.pressEnter();
  await wait((f) => f.includes(strings['or.empty']));
  expect(did.codes).toBe(0);
  await t!.mockInput.typeText(PASTE);
  await t!.settle();
  t!.mockInput.pressEnter();
  t!.mockInput.pressEnter();
  const f = await wait((x) => x.includes(strings['or.finishing']));
  expect(f).toContain(strings['or.finishing']);
  expect(f).not.toContain('c0de');
  expect(did).toEqual({ codes: 1, cancels: 0, backs: 0 });
  // The field is gone; the keyboard waits on Finish (off now), not on Cancel.
  await later();
  expect(focusedNode(tree())?.name).toBe(strings['or.finish']);
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(did).toEqual({ codes: 1, cancels: 0, backs: 0 });
});

test('a refused code: the keyboard is in the field again, and the next Enter sends the next code', async () => {
  const did = await draw([() => Promise.resolve({ ok: false, err: { kind: 'failed', code: 'bad_request', status: 400, retryAfter: null, details: {} } }), () => ok({ submitted: true })]);
  act(field(), 'focus');
  await t!.settle();
  await t!.mockInput.typeText(PASTE);
  await t!.settle();
  t!.mockInput.pressEnter();
  await wait((f) => f.includes(strings['or.codeFailed']));
  await later();
  expect(focusedNode(tree())?.name).toBe(strings['or.paste']);
  await t!.mockInput.typeText(PASTE);
  await t!.settle();
  t!.mockInput.pressEnter();
  await wait((f) => f.includes(strings['or.finishing']));
  expect(did).toEqual({ codes: 2, cancels: 0, backs: 0 });
});
