// Terminal Hub, the checkout with a wallet that doesn't cover the name: the balance row with Add funds draws right under
// the term, above the owner's details. With nothing typed it goes to Billing at once; once details are typed it asks
// before leaving (a terminal has no second tab), and Keep editing keeps them.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, shotSteps } from '../../../scripts/term/shot-replay';
import { semanticsOf } from '../../term/prim/semantics';
import strings from './strings.en.json';
import buyStrings from './parts/buy.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

// The owner is a new contact and $50.00 are in the wallet: three years ($56.97) are not covered.
const open = async () => {
  s = await renderPage({ page: 'domains', path: '/domains/new?quote=ada-studio.com&co=3-1-new', cols: 120, rows: 70 });
  await s.settle();
  const r0 = (s as unknown as { renderer: { root: unknown; stdin?: unknown } }).renderer;
  const tree = () => semanticsOf({ root: r0.root, stdin: r0.stdin } as never) as never;
  const act = async (steps: unknown[]) => expect(await replay(s!, shotSteps({ act: steps } as never), { tree, cols: 120, rows: 70 })).toBeNull();
  return { act, frame: () => s!.settle() };
};
const ADD = { click: `role=link[name="${strings['buy.addFunds']}"s]` };

test('the balance row is under the term and above the owner; nothing typed: Add funds leaves at once', async () => {
  const { act, frame } = await open();
  const lines = (await frame()).split('\n');
  // Every line compared below has to be there: a missing one would stand "above" any other.
  const at = (text: string) => { const i = lines.findIndex((l) => l.includes(text)); expect(i, text).toBeGreaterThanOrEqual(0); return i; };
  expect(at("Paid funds don't cover $56.97")).toBeGreaterThan(at(buyStrings.years));
  expect(at(strings['buy.owner.label'])).toBeGreaterThan(at("Paid funds don't cover $56.97"));
  expect(at(strings['contact.f.firstName'])).toBeGreaterThan(at(strings['buy.addFunds']));
  await act([ADD]);
  const after = await frame();
  expect(after).not.toContain('Discard changes?');
  expect(after).not.toContain('Buy ada-studio.com');
}, 240_000);

test('details typed: Add funds asks before leaving, and they are still there after Keep editing', async () => {
  const { act, frame } = await open();
  await act([{ fill: `role=textbox[name="${strings['contact.f.firstName']}"s]`, text: 'Beatrix' }, ADD, { waitFor: 'text=Discard changes?' }]);
  expect(await frame()).toContain('Buy ada-studio.com');
  await act([{ click: 'role=button[name="Keep editing"s]' }]);
  const after = await frame();
  expect(after).toContain('Buy ada-studio.com');
  expect(after).toContain('Beatrix');
}, 240_000);
