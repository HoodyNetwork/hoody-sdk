// The model browser in the terminal: every path that moves the focus after a press (Back from a provider, a Directory
// section's next page, the consent bar and its Choose another, typing from the list into the search). Each asked
// `document` for the control to focus and ended the whole Hub with TERM_GLOBAL; now they go through
// pickerFocus.web.ts, whose terminal sibling answers from the focus scope.
import { providers } from '@core';
import { afterEach, describe, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, PaneSize, useKeys } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, focusedNode, getAllByRole, getByRole, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { evidence7k } from './fixtures/evidence7k';
import { ModelBrowser, type ModelBrowserProps } from './ModelBrowser';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const press = async (name: string | RegExp) => { act(getByRole(tree(), 'button', { name }), 'press'); return t!.settle(); };
const focused = () => { const n = focusedNode(tree()); return n ? `${n.role} ${n.name}` : null; };

/** What a drawer around the browser would hear: a key no control took. */
const outer: string[] = [];
function Outer() { useKeys((k) => { outer.push(k.name); return false; }); return null; }

const draw = async (p: Partial<ModelBrowserProps> = {}, w = 100, h = 80) => {
  outer.length = 0;
  t = await drawTest(
    <FocusRoot><Outer /><OverlayHost><PaneSize>
      <ModelBrowser evidence={evidence7k('freeOnly')} computerName="atlas" value="" rules={providers.rulesFor('bot')} purpose="bot"
        onChoose={() => undefined} onSetup={() => undefined} onOtherWay={() => undefined} onRetry={() => undefined} {...p} />
    </PaneSize></OverlayHost></FocusRoot>, { width: w, height: h });
  return t.settle();
};

test('a provider opens with the focus on its heading, and Back returns it to the chip that opened it', async () => {
  let f = await draw();
  expect(f).toContain('Ready to use');
  f = await press('Anthropic');
  expect(f).toContain('Back to ready models');
  // As on the web: the new view's heading (tabIndex -1) has the focus, and Tab goes on from it.
  expect(focused()).toBe('heading Anthropic');
  f = await press(/Back to ready models/);
  expect(f).toContain('Ready to use');
  expect(f).not.toContain('Back to ready models');
  // document.getElementById(chip id).focus() on the web: the kit Button passes its id to the focus scope.
  expect(focused()).toBe('button Anthropic');
});

test('the Directory pages a section and the focus goes to the new page', async () => {
  let f = await draw();
  f = await press('Set up a provider');
  expect(f).toContain('Back to ready models');
  const next = queryAllByRole(tree(), 'button', { name: /^Next/ });
  expect(next.length).toBeGreaterThan(0);
  const before = f;
  act(next[0]!, 'press');
  f = await t!.settle();
  expect(f).toContain('Back to ready models');
  expect(f).not.toBe(before);
  expect(focusedNode(tree())?.role).toBe('button');
});

test('the consent bar takes the focus, and Choose another gives it back to the option', async () => {
  const onChoose: string[] = [];
  await draw({ evidence: evidence7k('threeReady'), onChoose: (c) => onChoose.push(c.kind) });
  const option = getAllByRole(tree(), 'option').find((o) => o.name.startsWith('Devstral Medium Latest'))!;
  act(option, 'press');
  let f = await t!.settle();
  expect(f).toContain("Can't tell if Devstral Medium Latest runs on atlas right now.");
  expect(focused()).toBe('button Use it anyway');
  f = await press('Choose another');
  expect(f).not.toContain("Can't tell if Devstral Medium Latest runs on atlas right now.");
  expect(focused()).toStartWith('option Devstral Medium Latest');
  expect(onChoose).toEqual([]);
});

test('a letter typed on the list goes to the search field, which takes the focus', async () => {
  await draw({ evidence: evidence7k('threeReady') });
  act(getAllByRole(tree(), 'option')[0]!, 'focus');
  await t!.settle();
  t!.mockInput.pressKey('g');
  await t!.settle();
  const at = focusedNode(tree());
  expect(at?.role).toBe('searchbox');
  expect(at?.value).toBe('g');
});

// The count line of a search's results is a <p> with a key: written after a spread, the key made it a web element that the
// terminal cannot draw, and the first letter of a search ended the page.
test('a search draws its results, and a search with no match says so', async () => {
  await draw({ evidence: evidence7k('threeReady') });
  act(getAllByRole(tree(), 'option')[0]!, 'focus');
  await t!.settle();
  /** One key per drawn page, as a person types; then the page once it says `words`, or after 5 s as it is. */
  const type = async (word: string, words: RegExp) => {
    for (const k of word) { t!.mockInput.pressKey(k); await t!.settle(); }
    let page = await t!.settle();
    for (let i = 0; i < 100 && !words.test(page); i++) { await new Promise((r) => setTimeout(r, 50)); page = await t!.settle(); }
    return page;
  };
  let f = await type('devstral', /Showing [\d,]+ of [\d,]+/);
  expect(focusedNode(tree())?.value).toBe('devstral');
  expect(f).toMatch(/Showing [\d,]+ of [\d,]+/);
  expect(getAllByRole(tree(), 'option').some((o) => o.name.startsWith('Devstral Medium Latest'))).toBe(true);
  f = await type('zzzz', /No model or provider matches/);
  expect(f).toContain('No model or provider matches "devstralzzzz".');
  expect(queryAllByRole(tree(), 'option')).toEqual([]);
  expect(getByRole(tree(), 'button', { name: 'Clear search' })).toBeDefined();
}, 30_000);

test('Escape in the consent bar closes the bar only, and the focus goes back to the option', async () => {
  const onChoose: string[] = [];
  await draw({ evidence: evidence7k('threeReady'), onChoose: (c) => onChoose.push(c.kind) });
  act(getAllByRole(tree(), 'option').find((o) => o.name.startsWith('Devstral Medium Latest'))!, 'press');
  let f = await t!.settle();
  expect(f).toContain("Can't tell if Devstral Medium Latest runs on atlas right now.");
  expect(focused()).toBe('button Use it anyway');
  t!.mockInput.pressEscape();
  await new Promise((r) => setTimeout(r, 80));
  f = await t!.settle();
  // The web Button's onKeyDown took the key: the bar is gone, the browser stays, and what is around it never heard Escape.
  expect(f).not.toContain("Can't tell if Devstral Medium Latest runs on atlas right now.");
  expect(f).toContain('Ready to use');
  expect(outer).not.toContain('escape');
  expect(focused()).toStartWith('option Devstral Medium Latest');
  expect(onChoose).toEqual([]);
});

// In the terminal: a directory row leaves when its provider becomes ready while it has the focus. The
// browser reads the row's place from the element tree (closest, children, dataset, matches, querySelector); the focus
// goes to the row now in that place, else to the view heading, never to nothing.
type Edit = NonNullable<Parameters<typeof evidence7k>[1]>['edit'];
const readyAlso = (...ids: string[]): Edit => (r) => {
  const want = new Set(ids);
  const pb = (r.providers as { body: { providers: { id: string; status?: { state: string; via: string | null } }[] } }).body;
  for (const x of pb.providers) if (want.has(x.id) && x.status) Object.assign(x.status, { state: 'ready', via: 'stored_key' });
  const mb = (r.models as { body: { models: { spec: string }[] } }).body;
  const rb = (r.ready as { body: { models: { spec: string }[] } }).body;
  rb.models = [...rb.models, ...mb.models.filter((m) => want.has(m.spec.slice(0, m.spec.indexOf('/'))))];
};
let setEvidence: ((e: ReturnType<typeof evidence7k>) => void) | null = null;
function Live() {
  const [e, set] = useState(() => evidence7k('freeOnly'));
  setEvidence = set;
  return <ModelBrowser evidence={e} computerName="atlas" value="" rules={providers.rulesFor('bot')} purpose="bot"
    onChoose={() => undefined} onSetup={() => undefined} onOtherWay={() => undefined} onRetry={() => undefined} />;
}
const openDirectory = async () => {
  t = await drawTest(<FocusRoot><OverlayHost><PaneSize><Live /></PaneSize></OverlayHost></FocusRoot>, { width: 100, height: 120 });
  await t.settle();
  await press('Set up a provider');
};
const leave = async (...ids: string[]) => { setEvidence!(evidence7k('freeOnly', { seq: 2, edit: readyAlso(...ids) })); await new Promise((r) => setTimeout(r, 150)); return t!.settle(); };

test('a focused Suggested card leaves: the focus moves to the card now in its place', async () => {
  await openDirectory();
  act(getByRole(tree(), 'button', { name: 'Set up OpenAI' }), 'focus');
  await t!.settle();
  expect(focused()).toBe('button Set up OpenAI');
  await leave('openai');
  expect(queryAllByRole(tree(), 'button', { name: 'Set up OpenAI' })).toEqual([]);
  expect(focused()).toBe('button Set up Anthropic');
});

test('the last focused card of its list leaves: the focus moves to the view heading', async () => {
  await openDirectory();
  act(getByRole(tree(), 'button', { name: 'Set up Xiaomi MiMo' }), 'focus');
  await t!.settle();
  await leave('mimo');
  expect(focused()).toBe('heading Set up a provider');
});

// mutant: the restore asked with a timer. After a frame the focus scope gives a lost focus to the nearest control by
// itself (focus.ts sweep), so whether the heading got it depended on which came first, the timer or the frame.
test('the last focused card leaves and a frame is drawn before any timer runs: still the view heading', async () => {
  await openDirectory();
  act(getByRole(tree(), 'button', { name: 'Set up Xiaomi MiMo' }), 'focus');
  await t!.settle();
  expect(focused()).toBe('button Set up Xiaomi MiMo');
  const real = globalThis.setTimeout;
  const due: Array<() => void> = [];
  globalThis.setTimeout = ((fn: (...a: unknown[]) => void, ms?: number, ...a: unknown[]) => {
    if ((ms ?? 0) > 0) return real(fn, ms, ...a);
    due.push(() => fn(...a));
    return undefined;
  }) as unknown as typeof setTimeout;
  try {
    setEvidence!(evidence7k('freeOnly', { seq: 2, edit: readyAlso('mimo') }));
    for (let i = 0; i < 200 && focused() === 'button Set up Xiaomi MiMo'; i++) await new Promise((r) => setImmediate(r));
    for (let i = 0; i < 5; i++) { await t!.renderOnce(); await new Promise((r) => setImmediate(r)); }
  } finally {
    globalThis.setTimeout = real;
  }
  // Already now, before any held timer ran.
  expect(focused()).toBe('heading Set up a provider');
  for (const run of due) run();
  await t!.settle();
  expect(queryAllByRole(tree(), 'button', { name: 'Set up Xiaomi MiMo' })).toEqual([]);
  expect(focused()).toBe('heading Set up a provider');
});

// The models arrive (or the read fails) while the person is in the chooser, with a model chosen before.
// mutant: the row next to it took its focus ("Hoody Free", "Agent's default"), so Enter chose that one.
const HELD = 'openai/gpt-5';
const GONE = 'mistral/not-in-the-list';
// In the list that arrives: a Hoody AI model stands above the account cards, an OpenAI one below them.
const LISTED = 'openai/chat-latest';
const FALLBACK = [{ spec: 'hoody-ai/hoody-free', label: 'Hoody Free' }, { spec: HELD, label: 'GPT-5' }];
const KEYLESS = 'anthropic/claude-fable-5';
describe.each([
  ['', {}, true],
  [', account cards beside the list', { accounts: {} }, true],
  [", no Agent's default", {}, false],
  [", no Agent's default, account cards beside the list", { accounts: {} }, false],
] as const)('a model is held%s', (_which, more, inherit) => {
  const chosen: string[] = [];
  let answer: ((e: ModelBrowserProps['evidence']) => void) | null = null;
  let use: ((value: string) => void) | null = null;
  /** Models the rules also name: listed after a failed read while one of them is in use. */
  let allowed: string[] = [];
  afterEach(() => { allowed = []; });
  function Held({ value: first, from }: { value: string; from: ModelBrowserProps['evidence'] }) {
    const [e, set] = useState<ModelBrowserProps['evidence']>(from);
    const [value, setValue] = useState(first);
    answer = set;
    use = setValue;
    return <ModelBrowser evidence={e} computerName="atlas" value={value} rules={providers.rulesFor('bot', { ...(inherit ? { inherit } : {}), fallback: [...FALLBACK.map((r) => r.spec), ...allowed] })} fallback={FALLBACK}
      purpose="bot" onChoose={(c) => { chosen.push(c.kind === 'model' ? c.spec : c.kind); }} onSetup={() => { chosen.push('set up'); }} onOtherWay={() => undefined} onRetry={() => undefined} {...more} />;
  }
  const open = async (value: string, from: ModelBrowserProps['evidence'] = null) => {
    chosen.length = 0;
    t = await drawTest(<FocusRoot><OverlayHost><PaneSize><Held value={value} from={from} /></PaneSize></OverlayHost></FocusRoot>, { width: 100, height: 90 });
    return t.settle();
  };
  const option = (name: string) => getAllByRole(tree(), 'option').find((o) => o.name.startsWith(name))!;
  const on = async (name: string) => { act(option(name), 'focus'); await t!.settle(); expect(focused()).toStartWith(`option ${name}`); };
  const arrive = async (e: ModelBrowserProps['evidence']) => { answer!(e); await new Promise((r) => setTimeout(r, 200)); return t!.settle(); };
  const enter = async () => { t!.mockInput.pressEnter(); await new Promise((r) => setTimeout(r, 60)); return t!.settle(); };

  const onCurrent = async () => { act(getAllByRole(tree(), 'option').find((o) => o.name.includes('Current'))!, 'focus'); await t!.settle(); expect(focused()).toMatch(/^option .*Current/); };

  test.each([LISTED, 'hoody-ai/hoody-free'])('focus on it, the models arrive with it (%s): it keeps the focus, and Enter chooses it', async (value) => {
    await open(value);
    await onCurrent();
    expect(await arrive(evidence7k('threeReady'))).toContain('Ready to use');
    expect(focused()).toMatch(/^option .*Current/);
    await enter();
    expect(chosen).toEqual([value]);
  });

  test('focus on it, the read fails: it keeps the focus, and Enter asks first', async () => {
    await open(HELD);
    await on('GPT-5');
    await arrive(evidence7k('catalogueFailed'));
    expect(focused()).toStartWith('option GPT-5 Current');
    expect(await enter()).toContain('Use it anyway');
    expect(chosen).toEqual([]);
  });

  // Unknown to the computer, cut off by the short list, and needing a key (it stands in the In use card, with its fix).
  test.each([
    [GONE, 'threeReady'],
    [HELD, 'threeReady'],
    [KEYLESS, 'threeReady'],
    [GONE, 'catalogueFailed'],
  ] as const)('focus on it, it is not among the rows that come (%s, %s): the heading takes the focus, and Enter chooses nothing', async (value, then) => {
    await open(value);
    await onCurrent();
    await arrive(evidence7k(then));
    expect(queryAllByRole(tree(), 'option').filter((o) => o.name.includes('Current'))).toEqual([]);
    expect(focused()).toBe('heading Ready to use');
    await enter();
    expect(chosen).toEqual([]);
  });

  // While the models are read, the Agent's default is the only other row.
  if (inherit) test.each(['threeReady', 'catalogueFailed'] as const)('focus on another row (%s): that row keeps it, and Enter chooses it', async (then) => {
    await open(HELD);
    await on("Agent's default");
    await arrive(evidence7k(then));
    expect(focused()).toStartWith("option Agent's default");
    await enter();
    expect(chosen).toEqual(['inherit']);
  });

  test.each(['threeReady', 'catalogueFailed'] as const)('focus in the search box (%s): it stays there, and Enter chooses nothing', async (then) => {
    await open(HELD);
    act(getByRole(tree(), 'searchbox'), 'focus');
    await t!.settle();
    await arrive(evidence7k(then));
    expect(focusedNode(tree())?.role).toBe('searchbox');
    await enter();
    expect(chosen).toEqual([]);
  });

  test('the mouse button goes down on it, the models arrive, it goes up at the same place: nothing is chosen', async () => {
    const rows = (await open(HELD)).split('\n');
    const y = rows.findIndex((l) => l.includes('GPT-5'));
    const x = rows[y]!.indexOf('GPT-5') + 1;
    await t!.mockMouse.pressDown(x, y);
    await t!.settle();
    await arrive(evidence7k('threeReady'));
    await t!.mockMouse.release(x, y);
    await t!.settle();
    expect(chosen).toEqual([]);
  });

  test('a new read starts with the focus on a ready row: the heading takes the focus, and Enter chooses nothing', async () => {
    await open(HELD, evidence7k('threeReady'));
    const row = getAllByRole(tree(), 'option').find((o) => !o.name.startsWith("Agent's default") && !o.name.startsWith('GPT-5 Current'))!;
    act(row, 'focus');
    await t!.settle();
    expect(focused()).toBe(`option ${row.name}`);
    await arrive(null);
    expect(focused()).toBe('heading Checking models…');
    await enter();
    expect(chosen).toEqual([]);
  });

  test('a new read starts with the focus on the held model: it keeps the focus', async () => {
    await open(LISTED, evidence7k('threeReady'));
    await onCurrent();
    await arrive(null);
    expect(focused()).toMatch(/^option .*Current Checking/);
  });

  // The person comes back to the tab: the models are read again. mutant: a second read that succeeds counted as the same answer.
  test('the models are read again and the focused one is gone: the heading takes the focus, and Enter chooses nothing', async () => {
    await open('', evidence7k('threeReady'));
    await on('ChatGPT Latest');
    await arrive(evidence7k('freeOnly', { seq: 2 }));
    expect(queryAllByRole(tree(), 'option').filter((o) => o.name.startsWith('ChatGPT Latest'))).toEqual([]);
    expect(focused()).toBe('heading Ready to use');
    await enter();
    expect(chosen).toEqual([]);
  });

  test('the models are read again and the focused one is still there: it keeps the focus, and Enter chooses it', async () => {
    await open('', evidence7k('threeReady'));
    await on('ChatGPT Latest');
    await arrive(evidence7k('threeReady', { seq: 2 }));
    expect(focused()).toStartWith('option ChatGPT Latest');
    await enter();
    expect(chosen).toEqual([LISTED]);
  });

  // The Bot's model is changed elsewhere. mutant: the row beside the model that was in use took its focus.
  test.each([['', 'are being read', null], ['openai/o3', 'are being read', null], ['', 'could not be read', evidence7k('catalogueFailed')]] as const)('the model in use changes to "%s", the models %s: the row it had gives its focus to the heading, and Enter chooses nothing', async (next, _state, from) => {
    allowed = [GONE];
    await open(GONE, from);
    await onCurrent();
    use!(next);
    await new Promise((r) => setTimeout(r, 200));
    await t!.settle();
    expect(focused()).toBe(from ? 'heading Ready to use' : 'heading Checking models…');
    await enter();
    expect(chosen).toEqual([]);
  });
});

test('a focused row that stays keeps the focus when another row leaves', async () => {
  await openDirectory();
  act(getByRole(tree(), 'button', { name: 'Set up Anthropic' }), 'focus');
  await t!.settle();
  await leave('mimo');
  expect(focused()).toBe('button Set up Anthropic');
});
