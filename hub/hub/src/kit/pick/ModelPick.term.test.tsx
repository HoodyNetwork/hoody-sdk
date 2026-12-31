// The one model list in the terminal: the four providers on top, the short list with "All models" below it, a search over everything, and the
// level of the model in use, all by keys and presses (the web's ModelPick.test.tsx, in the terminal's drawing).
import { afterEach, beforeEach, expect, test } from 'bun:test';
import '../../term/env/router-globals';
import { bootFixtureCore } from '@core';
import { bump } from '@core/ctx';
import { beginTermSession, type TermSession } from '../../term/env/session';
import { FocusRoot, PaneSize } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, focusedNode, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { ModelPick, type PickModel } from './ModelPick';
import { ProjectHelp } from './ProjectRealm';
import strings from './strings.en.json';

const row = (spec: string, label: string, more: Partial<PickModel> = {}): PickModel => ({ spec, label, providerId: spec.split('/')[0]!, providerLabel: '', ready: 'ready', source: 'provider', ...more });
const claude = (id: string, label: string) => row(`claude-code/${id}`, label, { providerId: 'claude', providerLabel: 'Claude', source: 'claude_code', levels: ['low', 'high'], pay: 'plan' });
const MODELS: PickModel[] = [
  claude('claude-opus-5-5', 'Claude Opus 5.5'), claude('claude-opus-5-6', 'Claude Opus 5.6'),
  row('hoody-ai/hoody-free', 'Hoody Free', { levels: [], recommended: true }), row('openai/gpt-5', 'GPT-5', { levels: ['low', 'medium'] }),
];

let t: TestTerm | null = null;
let session: TermSession | null = null;
let picked: Array<[string, string]> = [];
beforeEach(() => { session = beginTermSession(); bootFixtureCore({ rules: [] }); picked = []; });
afterEach(() => { t?.renderer.destroy(); t = null; bump('signout'); session?.end(); session = null; });

const sem = () => semanticsOf(t!.renderer as unknown as SemRoot);
const settle = async () => { await t!.settle(); await new Promise((r) => setTimeout(r, 60)); return t!.settle(); };
const draw = async (models: PickModel[] = MODELS) => {
  t = await drawTest(
    <FocusRoot><OverlayHost><PaneSize>
      <ModelPick label="Model" models={models} value="claude-code/claude-opus-5-6" level="low" isOpen onOpenChange={() => undefined} onChange={(spec, level) => { picked.push([spec, level]); }} />
    </PaneSize></OverlayHost></FocusRoot>, { width: 120, height: 50 });
  let f = await settle();
  for (let i = 0; i < 20 && queryAllByRole(sem(), 'radio').length === 0; i++) f = await settle();
  return f;
};
const names = () => queryAllByRole(sem(), 'radio').map((r) => r.name ?? '');
const press = async (name: RegExp) => {
  const [b] = queryAllByRole(sem(), 'button', { name });
  expect(b, String(name)).toBeDefined();
  act(b!, 'press');
  return settle();
};

test('the four providers stand on top, and the short list leaves the older version to "All models"', async () => {
  const f = await draw();
  for (const name of ['Hoody', 'Claude', 'OpenAI', 'Google']) expect(queryAllByRole(sem(), 'button', { name: new RegExp(`^${name}`) }).length, `${name} ${f}`).toBeGreaterThan(0);
  expect(names().some((n) => n.includes('Opus 5.6')), names().join(' | ')).toBe(true);
  expect(names().some((n) => n.includes('Opus 5.5'))).toBe(false);
  await press(/^All models/);
  expect(names().some((n) => n.includes('Opus 5.5')), names().join(' | ')).toBe(true);
}, 30_000);

test('it opens in the search, and the search goes over every model', async () => {
  await draw();
  await new Promise((r) => setTimeout(r, 700)); // longer than the moment in which a key does not press what just opened
  expect(focusedNode(sem())?.role).toBe('searchbox');
  await t!.mockInput.typeText('5.5');
  const f = await settle();
  expect(names().some((n) => n.includes('Opus 5.5')), f).toBe(true);
}, 30_000);

test('the level of the model in use is set in the same window', async () => {
  await draw();
  await press(/^High/);
  expect(picked).toEqual([['claude-code/claude-opus-5-6', 'high']]);
}, 30_000);

test('the full list has filters: by what a model can do, and all of them back with one press', async () => {
  const many = [...MODELS, row('zeta/z1', 'Zeta 1', { can: ['images'] }), ...Array.from({ length: 9 }, (_, i) => row(`alpha/a${i}`, `Alpha ${i}`))];
  await draw(many);
  expect(queryAllByRole(sem(), 'button', { name: /^Filters/ })).toHaveLength(0);
  await press(/^All models/);
  await press(/^Filters$/);
  const f = await press(/^Reads images$/);
  expect(names().map((n) => n.includes('Zeta 1')), f).toEqual([true]);
  expect(f).toContain('Filters (1)');
  await press(/^Clear filters$/);
  expect(names().length).toBeGreaterThan(5);
}, 30_000);

test('the sign beside Project opens the card with every sentence whole at 80x24', async () => {
  t = await drawTest(<FocusRoot><OverlayHost><PaneSize><ProjectHelp /></PaneSize></OverlayHost></FocusRoot>, { width: 80, height: 24 });
  // The words of the frame, whatever its lines and borders do to them.
  const words = (f: string) => f.replace(/[^\p{L}\p{N}.,:?'\s]/gu, ' ').replace(/\s+/g, ' ');
  expect(words(await settle())).not.toContain(strings['pr.projectIs']);
  const [sign] = queryAllByRole(sem(), 'button', { name: strings['pr.help'] });
  expect(sign).toBeDefined();
  act(sign!, 'press');
  const f = await settle();
  for (const k of ['pr.title', 'pr.projectIs', 'pr.realmIs', 'pr.each'] as const) expect(words(f), `${k}\n${f}`).toContain(strings[k]);
}, 60_000);
