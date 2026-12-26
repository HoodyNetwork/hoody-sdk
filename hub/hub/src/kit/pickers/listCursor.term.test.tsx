// The cursor of a model list in the terminal, after the person turned a page or came back from a set-up step, and when rows
// go because the rules changed: it never lands on a model by itself, so Enter never chooses one the person did not go to.
import { providers } from '@core';
import { afterEach, describe, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, PaneSize, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, focusedNode, getByRole, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { evidence7k } from './fixtures/evidence7k';
import { ModelBrowser } from './ModelBrowser';
import { ModelPickBody } from './ModelPickBody';
import { NO_MODEL_PREFS, type ModelPrefs } from './modelPickLogic';

const FREE = 'hoody-ai/hoody-free';
let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const chosen: string[] = [];
let setRules: (r: providers.JudgeRules) => void = () => undefined;
let setSetup: (on: boolean) => void = () => undefined;
const bot = providers.rulesFor('bot');
/** The same rules without every model but one: what a computer that is too old for a plan does to the list. */
const only = (spec: string): providers.JudgeRules => ({ ...bot, eligible: (s, ev) => s === spec && bot.eligible(s, ev) });
const EVIDENCE = evidence7k('threeReady');
const common = {
  computerName: 'atlas', purpose: 'bot' as const, evidence: EVIDENCE, onSetup: () => { chosen.push('set up'); }, onOtherWay: () => undefined, onRetry: () => undefined,
  onChoose: (c: providers.Choice) => { chosen.push(c.kind === 'model' ? c.spec : c.kind); },
};

function Pick({ value = '' }: { value?: string }) {
  const [rules, sr] = useState(bot);
  const [setup, ss] = useState(false);
  const [prefs, setPrefs] = useState<ModelPrefs>(NO_MODEL_PREFS);
  setRules = sr;
  setSetup = ss;
  return <ModelPickBody id="mp" {...common} value={value} rules={rules} setup={setup ? <Text>The set-up step</Text> : undefined} pick={{ prefs, onPrefs: (fn) => setPrefs(fn) }} />;
}
function Browse() {
  const [rules, sr] = useState(bot);
  setRules = sr;
  return <ModelBrowser id="mb" {...common} value="" rules={rules} />;
}

const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const focused = () => { const n = focusedNode(tree()); return n ? `${n.role} ${n.name}` : null; };
const options = () => queryAllByRole(tree(), 'option');
// Longer than every deferred move of the pickers and the arrival guard of a new focus.
const settle = async (ms = 350) => { await t!.settle(); await new Promise((r) => setTimeout(r, ms)); return t!.settle(); };
const draw = async (what: React.ReactNode) => {
  chosen.length = 0;
  t = await drawTest(<FocusRoot><OverlayHost><PaneSize>{what}</PaneSize></OverlayHost></FocusRoot>, { width: 110, height: 90 });
  return settle();
};
const enter = async () => { t!.mockInput.pressEnter(); return settle(); };
/** Presses Next: the cursor stands on the new page's first model. */
const next = async () => {
  const before = options()[0]!.name;
  act(queryAllByRole(tree(), 'button').find((b) => /^Next/.test(b.name))!, 'press');
  await settle();
  expect(options()[0]!.name).not.toBe(before);
  expect(focused()).toBe(`option ${options()[0]!.name}`);
};
/** A search without a match, then one with some again. */
const searchTwice = async () => {
  act(getByRole(tree(), 'searchbox'), 'focus');
  await settle();
  await t!.mockInput.typeText('gptzz');
  await settle();
  expect(options()).toEqual([]);
  t!.mockInput.pressBackspace();
  t!.mockInput.pressBackspace();
  await settle();
  expect(options().length).toBeGreaterThan(0);
};

for (const [name, what] of [['the model picker', <Pick key="p" />], ['the model browser', <Browse key="b" />]] as const) {
  describe(name, () => {
    test('rows go because the rules changed, the cursor on one of them: Enter chooses nothing', async () => {
      await draw(what);
      const row = options().find((o) => !/hoody.free/i.test(o.name))!;
      act(row, 'focus');
      await settle();
      setRules(only(FREE));
      await settle();
      expect(options().map((o) => o.name)).not.toContain(row.name);
      expect(focused()).not.toMatch(/^option/);
      await enter();
      expect(chosen).toEqual([]);
    });
  });
}

describe('the model picker, more than one page', () => {
  test('Next, then a search without a match and one with some: the cursor stays in the search field, Enter chooses nothing', async () => {
    await draw(<Pick />);
    await next();
    await searchTwice();
    expect(focusedNode(tree())?.role).toBe('searchbox');
    await enter();
    expect(chosen).toEqual([]);
  });

  test('Next is asked again after that: the cursor follows to the new page as before', async () => {
    await draw(<Pick />);
    await next();
    await next();
  });

  test('back from the set-up step on a page without the model in use: the heading, and Enter chooses nothing', async () => {
    await draw(<Pick value={FREE} />);
    await next();
    setSetup(true);
    await settle();
    setSetup(false);
    await settle();
    expect(focused()).toBe('heading Choose a model');
    await enter();
    expect(chosen).toEqual([]);
  });

  test('back from the set-up step on the page with the model in use: the cursor stands on it', async () => {
    await draw(<Pick value={FREE} />);
    setSetup(true);
    await settle();
    setSetup(false);
    await settle();
    expect(focused()).toMatch(/^option Hoody Free/);
  });
});
