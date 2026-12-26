// The one model picker in the terminal when the models are read, read again (back on the tab, Try again) or could not be
// read: the focus never goes to a model the person did not go to, so Enter never chooses one.
import { providers } from '@core';
import { afterEach, describe, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, PaneSize } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, focusedNode, getByRole, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { Button } from '../controls/Button';
import { evidence7k } from './fixtures/evidence7k';
import pickStrings from './ModelPick.strings.en.json';
import { ModelPickBody, type ModelPickBodyProps } from './ModelPickBody';
import { NO_MODEL_PREFS, type ModelPrefs } from './modelPickLogic';

type Evidence = ModelPickBodyProps['evidence'];
const FREE = 'hoody-ai/hoody-free';
const GONE = 'mistral/not-in-the-list';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const chosen: string[] = [];
let answer: ((e: Evidence) => void) | null = null;
const common = {
  computerName: 'atlas', purpose: 'bot' as const, onSetup: () => { chosen.push('set up'); }, onOtherWay: () => undefined, onRetry: () => undefined,
  onChoose: (c: providers.Choice) => { chosen.push(c.kind === 'model' ? c.spec : c.kind); },
};
const rules = providers.rulesFor('bot', { fallback: [GONE, FREE] });
const withDefault = providers.rulesFor('bot', { inherit: true, fallback: [GONE, FREE] });

/** The model in use becomes another one, chosen elsewhere. */
let nowUses: ((spec: string) => void) | null = null;
function Host({ from, readiness, value: uses = '', ...p }: Partial<ModelPickBodyProps> & { from: Evidence; readiness?: ModelPrefs['readiness'] }) {
  const [e, set] = useState<Evidence>(from);
  const [value, setValue] = useState(uses);
  const [prefs, setPrefs] = useState<ModelPrefs>(readiness ? { ...NO_MODEL_PREFS, readiness } : NO_MODEL_PREFS);
  answer = set;
  nowUses = setValue;
  return <ModelPickBody id="mp" {...common} value={value} rules={rules} pick={{ prefs, onPrefs: (fn) => setPrefs(fn) }} {...p} evidence={e} />;
}

const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const focused = () => { const n = focusedNode(tree()); return n ? `${n.role} ${n.name}` : null; };
const options = () => queryAllByRole(tree(), 'option');
const settle = async (ms = 60) => { await t!.settle(); await new Promise((r) => setTimeout(r, ms)); return t!.settle(); };
const draw = async (what: React.ReactNode) => {
  chosen.length = 0;
  t = await drawTest(<FocusRoot><OverlayHost><PaneSize>{what}</PaneSize></OverlayHost></FocusRoot>, { width: 110, height: 70 });
  return settle();
};
/** The focus on the row at this place; its name. */
const on = async (at: number) => {
  const { name } = options()[at]!;
  act(options()[at]!, 'focus');
  await settle();
  expect(focused()).toBe(`option ${name}`);
  return name;
};
// Longer than every deferred move of the pickers (pickerFocus.web.term.ts TRIES) and the frame after it.
const arrive = async (e: Evidence) => { answer!(e); return settle(250); };
const enter = async () => { t!.mockInput.pressEnter(); return settle(); };
/** The next read, without the models whose name starts with this one's label. */
const without = (label: string) => evidence7k('threeReady', { seq: 2, edit: (r) => {
  const all = (r.models as { body: { models: { spec: string; display_name?: string }[] } }).body;
  const gone = new Set(all.models.filter((m) => m.display_name !== undefined && label.startsWith(m.display_name)).map((m) => m.spec));
  for (const part of [r.models, r.ready]) {
    const body = (part as { body: { models: { spec: string }[] } }).body;
    body.models = body.models.filter((m) => !gone.has(m.spec));
  }
} });

// mutant: the row beside the one that left took its focus, by the list itself or by the terminal's own hand-over (focus.ts
// sweep), so Enter chose a model the person never went to.
describe('the models are read again', () => {
  test('the focused model is not in the new read: the heading takes the focus, and Enter chooses nothing', async () => {
    await draw(<Host from={evidence7k('threeReady')} />);
    const name = await on(2);
    const count = options().length;
    await arrive(without(name));
    expect(options().map((o) => o.name)).not.toContain(name);
    expect(options().length).toBe(count);
    expect(focused()).toBe('heading Choose a model');
    await enter();
    expect(chosen).toEqual([]);
  });

  test('the focus on the model in use, and another one is chosen elsewhere: no other row takes the focus, and Enter chooses nothing', async () => {
    let all: { spec: string; display_name?: string }[] = [];
    const from = evidence7k('threeReady', { edit: (r) => { all = (r.models as { body: { models: typeof all } }).body.models; } });
    // A model of the second page: the model in use stands first on the first page, and leaves it once it is not in use.
    await draw(<Host from={from} readiness="all" />);
    act(queryAllByRole(tree(), 'button', { name: 'Next' })[0]!, 'press');
    await settle();
    const later = options().map((o) => all.filter((m) => m.display_name === o.name)).find((m) => m.length === 1)![0]!;
    t!.renderer.destroy();
    await draw(<Host from={from} readiness="all" value={later.spec} />);
    expect(await on(0)).toBe(`${later.display_name!} ${pickStrings['mp.current']}`);
    nowUses!(GONE);
    await settle(250);
    expect(options().filter((o) => o.name.startsWith(later.display_name!))).toEqual([]);
    expect(focused() ?? '').not.toMatch(/^option /);
    await enter();
    expect(chosen).toEqual([]);
  });

  test('the focused model is in the new read: it keeps the focus, and Enter chooses it', async () => {
    await draw(<Host from={evidence7k('threeReady')} />);
    const first = options()[0]!.name;
    const name = await on(2);
    await arrive(without(first));
    expect(focused()).toBe(`option ${name}`);
    await enter();
    expect(chosen).toHaveLength(1);
  });

  test.each([[GONE, false], [FREE, true]] as const)('the read failed, focus on %s, the next one works: only a model that is in it keeps the focus', async (spec, listed) => {
    await draw(<Host from={evidence7k('catalogueFailed')} value={GONE} />);
    const at = options().findIndex((o) => /hoody.free/i.test(o.name) === listed);
    await on(at);
    await arrive(evidence7k('threeReady', { seq: 2 }));
    if (listed) expect(focused()).toMatch(/^option Hoody Free/);
    else expect(focused()).toBe('heading Choose a model');
    await enter();
    expect(chosen).toEqual(listed ? [spec] : []);
  });

  // mutant: the list was not told which model is in use, so the row beside took the focus and Enter chose it.
  test('the model in use is changed elsewhere and its row leaves the list: the heading takes the focus, and Enter chooses nothing', async () => {
    await draw(<Host from={evidence7k('catalogueFailed')} value={GONE} />);
    const name = await on(options().findIndex((o) => !/hoody.free/i.test(o.name)));
    const count = options().length;
    nowUses!('');
    await settle(250);
    expect(options().map((o) => o.name)).not.toContain(name);
    expect(options().length).toBe(count - 1);
    expect(focused()).toBe('heading Choose a model');
    await enter();
    expect(chosen).toEqual([]);
  });

  test('a new computer: the wait takes the place of the list, its heading takes the focus', async () => {
    await draw(<Host from={evidence7k('threeReady')} />);
    await on(1);
    await arrive(null);
    expect(focused()).toBe('heading Checking models…');
    await enter();
    expect(chosen).toEqual([]);
  });

  test('the question about a model is open and the new read does not list that model: Escape goes to the heading', async () => {
    await draw(<Host from={evidence7k('catalogueFailed')} value={GONE} />);
    await on(options().findIndex((o) => !/hoody.free/i.test(o.name)));
    expect(await enter()).toContain('Use it anyway');
    await arrive(evidence7k('threeReady', { seq: 2 }));
    t!.mockInput.pressEscape();
    await settle(250);
    expect(focused()).toBe('heading Choose a model');
    await enter();
    expect(chosen).toEqual([]);
  });

  test('the focus in the search box stays there', async () => {
    await draw(<Host from={evidence7k('catalogueFailed')} value={GONE} />);
    act(getByRole(tree(), 'searchbox'), 'focus');
    await settle();
    await arrive(evidence7k('threeReady', { seq: 2 }));
    expect(focusedNode(tree())?.role).toBe('searchbox');
  });

  test('the heading is no Tab stop', async () => {
    await draw(<Host from={evidence7k('threeReady')} />);
    for (let i = 0; i < 30; i++) {
      t!.mockInput.pressTab();
      await t!.settle();
      expect(focusedNode(tree())?.role).not.toBe('heading');
    }
  });
});

/** The focus on the button whose name matches. */
const onButton = async (name: RegExp) => {
  const b = queryAllByRole(tree(), 'button').find((n) => name.test(n.name));
  expect(b?.name).toMatch(name);
  act(b!, 'focus');
  await settle();
  expect(focused()).toBe(`button ${b!.name}`);
};
/** The heading has the focus, and Enter, once a new focus takes keys again (the arrival guard), chooses nothing. */
const nothingChosen = async (heading: string) => {
  expect(focused()).toBe(`heading ${heading}`);
  await settle(350);
  await enter();
  expect(chosen).toEqual([]);
};

// mutant: only a model row was looked after: the terminal's own hand-over gave the focus of a button that left to the next
// control, which is "Agent's default" while the models are read, or a model.
describe('a button leaves with the focus on it', () => {
  test('the question about a model is open and another computer is read', async () => {
    await draw(<Host from={evidence7k('catalogueFailed')} rules={withDefault} value={GONE} />);
    await on(options().findIndex((o) => o.name !== "Agent's default" && !/hoody.free/i.test(o.name)));
    await enter();
    expect(focused()).toBe('button Use it anyway');
    await arrive(null);
    expect(options().map((o) => o.name)).toEqual(["Agent's default"]);
    await nothingChosen('Checking models…');
  });

  test('Try again, and the models are read', async () => {
    await draw(<Host from={evidence7k('catalogueFailed')} rules={withDefault} value={GONE} />);
    await onButton(/Try again/);
    await arrive(null);
    await nothingChosen('Checking models…');
  });

  test.each([['are read', null, 'Checking models…'], ['could not be read', evidence7k('catalogueFailed', { seq: 2 }), 'Choose a model']] as const)('a filter, and the models %s', async (_, next, heading) => {
    await draw(<Host from={evidence7k('threeReady')} rules={withDefault} />);
    await onButton(/^Provider/);
    await arrive(next);
    await nothingChosen(heading);
  });

  const picked = (readiness: ModelPrefs['readiness']) => ({ prefs: { ...NO_MODEL_PREFS, readiness, providers: ['anthropic'] }, onPrefs: () => undefined });

  test('Search all providers: the list comes back, no model takes the focus', async () => {
    await draw(<Host from={evidence7k('threeReady')} rules={rules} pick={picked('ready')} />);
    expect(options()).toEqual([]);
    await onButton(/^Search all providers$/);
    await enter();
    await settle(250);
    expect(options().length).toBeGreaterThan(1);
    await nothingChosen('Choose a model');
  });

  // The filter bar gives the focus on by itself: not looked after while it is drawn.
  test('Clear all in the filter bar: the focus stays in the bar', async () => {
    await draw(<Host from={evidence7k('threeReady')} rules={rules} pick={picked('all')} />);
    // A second filter, by its menu's first choice: Clear all shows from two on.
    await onButton(/^Can/);
    await enter();
    await enter();
    t!.mockInput.pressEscape();
    await settle(250);
    await onButton(/^Clear all$/);
    await enter();
    await settle(250);
    expect(queryAllByRole(tree(), 'button').some((b) => b.name === 'Clear all')).toBe(false);
    expect(focused()).toMatch(/^(button (Show|Provider)|radio )/);
  });

  // The setup step swaps its own buttons: the terminal's hand-over gives the focus to the next one, as before.
  test('a button of the setup step is swapped for the next one: that one takes the focus', async () => {
    function Steps() {
      const [saved, setSaved] = useState(false);
      return saved ? <Button key="done" onPress={() => undefined}>Done</Button> : <Button key="save" onPress={() => setSaved(true)}>Save</Button>;
    }
    await draw(<Host from={evidence7k('threeReady')} setup={<Steps />} />);
    await onButton(/^Save$/);
    await enter();
    await settle(250);
    expect(focused()).toBe('button Done');
  });
});

// mutant: only the held model's name and a placeholder until the models were read.
describe('while the models are read', () => {
  test.each(['', GONE])("the Agent's default is offered and Enter chooses it (value %p)", async (value) => {
    await draw(<Host from={null} rules={withDefault} value={value} />);
    expect(options().map((o) => o.name)).toEqual(["Agent's default"]);
    expect(options()[0]!.states.selected === true).toBe(value === '');
    await on(0);
    await enter();
    expect(chosen).toEqual(['inherit']);
  });

  test.each(['threeReady', 'catalogueFailed'] as const)('the answer comes (%s): the default row keeps the focus, and Enter chooses it', async (then) => {
    await draw(<Host from={null} rules={withDefault} />);
    await on(0);
    await arrive(evidence7k(then));
    expect(options().length).toBeGreaterThan(1);
    expect(focused()).toBe("option Agent's default");
    await enter();
    expect(chosen).toEqual(['inherit']);
  });

  test('a caller without a default offers nothing yet', async () => {
    await draw(<Host from={null} value={GONE} />);
    expect(options()).toEqual([]);
  });

  test('locked: the default row chooses nothing', async () => {
    await draw(<Host from={null} rules={withDefault} locked />);
    await on(0);
    await enter();
    expect(chosen).toEqual([]);
  });
});
