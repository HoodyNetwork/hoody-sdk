// The fixture /auth/me carries the account's ready-made theme the address asks for (`?ready-theme=full|simple`),
// read per request; without it (or with any other value) no theme field, as an API without the ready-made theme.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore } from './fixture-boot';
import { coreFixtures } from './fixtures';
import { forgetReadyThemes, onReadyTheme, type ReadyThemeEvent } from './hubReadyTheme';
import { fixtureWorld } from './world';
import { meRoute } from './lifecycle';
import type { FixtureRule } from './transport';

const req = { route: meRoute, method: 'GET', path: '/users/auth/me', query: {}, body: undefined, target: null };
type Me = { status: number; body: { data: Record<string, unknown> } };
async function meOf(rules: readonly FixtureRule[]): Promise<Me> {
  const rule = rules.find((r) => r.route === meRoute);
  if (!rule) throw new Error('no /auth/me rule');
  const a = rule.answer;
  return (await (typeof a === 'function' ? a(req as never) : a)) as Me;
}
const at = (search: string) => window.history.replaceState(null, '', '/' + search + '#/home');
const rules = () => coreFixtures.states[coreFixtures.default] as readonly FixtureRule[];

afterEach(() => at(''));

describe('the fixture /auth/me and ?ready-theme=', () => {
  it('no ?ready-theme=: no theme fields', async () => {
    at('');
    const d = (await meOf(rules())).body.data;
    expect('hub_ready_theme' in d).toBe(false);
    expect('hub_ready_theme_rev' in d).toBe(false);
  });
  it.each([['full', 0], ['simple', 1]] as const)('?ready-theme=%s: the field and rev %i together', async (v, rev) => {
    at(`?ready-theme=${v}`);
    expect((await meOf(rules())).body.data).toMatchObject({ hub_ready_theme: v, hub_ready_theme_rev: rev });
  });
  it('read per request: the same rule answers the address of the moment', async () => {
    at('?ready-theme=simple');
    expect((await meOf(rules())).body.data.hub_ready_theme).toBe('simple');
    at('');
    expect('hub_ready_theme' in (await meOf(rules())).body.data).toBe(false);
  });
  it('another value: no theme fields', async () => {
    at('?ready-theme=dark');
    expect('hub_ready_theme' in (await meOf(rules())).body.data).toBe(false);
  });
});

// The fixture boot sets the identity itself and reads no /auth/me, so it projects the address's theme as live's boot
// projects its answer; without the parameter nothing (every other fixture page boots as before).
describe('bootFixtureCore and ?ready-theme=', () => {
  const heard: ReadyThemeEvent[] = [];
  let off: (() => void) | null = null;
  beforeEach(() => {
    heard.length = 0;
    forgetReadyThemes();
    off = onReadyTheme((e) => heard.push(e));
  });
  afterEach(() => {
    off?.();
    off = null;
    forgetReadyThemes();
  });
  it('?ready-theme=simple: the fixture account\'s Simple, rev 1, is projected', () => {
    at('?ready-theme=simple');
    bootFixtureCore();
    expect(heard).toEqual([{ account: fixtureWorld.account.id, read: { kind: 'value', ready: 'simple', rev: 1 } }]);
  });
  it('no parameter: nothing is projected', () => {
    at('');
    bootFixtureCore();
    expect(heard).toEqual([]);
  });
});
