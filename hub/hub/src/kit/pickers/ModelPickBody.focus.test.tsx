// ModelPickBody focus: a control that leaves under the focus (Clear filters once the list is back) does not drop the
// focus to the page body; it goes to the view heading, as in the other model pickers. So does the focus of a model that is
// not among the rows of a new read: never to the row beside it, which Enter would choose.
import { providers } from '@core';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { evidence7k } from './fixtures/evidence7k';
import { ModelPickBody, type ModelPickBodyProps } from './ModelPickBody';
import { NO_MODEL_PREFS, type ModelPrefs } from './modelPickLogic';

function Host({ prefs0 = NO_MODEL_PREFS, ...p }: Partial<ModelPickBodyProps> & { prefs0?: ModelPrefs }) {
  const [prefs, setPrefs] = useState<ModelPrefs>(prefs0);
  return (
    <ModelPickBody
      evidence={evidence7k('threeReady')}
      computerName="atlas"
      value=""
      rules={providers.rulesFor('bot')}
      purpose="bot"
      onChoose={() => undefined}
      onSetup={() => undefined}
      onOtherWay={() => undefined}
      onRetry={() => undefined}
      pick={{ prefs, onPrefs: (fn) => setPrefs((x) => fn(x)) }}
      {...p}
    />
  );
}
const flush = async () => {
  await act(async () => {
    await new Promise((r) => requestAnimationFrame(() => r(undefined)));
  });
};

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
});
afterEach(() => vi.restoreAllMocks());

describe('ModelPickBody focus when a control leaves', () => {
  it('Search all providers, pressed from the keyboard: the focus goes to the heading, never the page body', async () => {
    const user = userEvent.setup();
    render(<Host prefs0={{ ...NO_MODEL_PREFS, readiness: 'ready', providers: ['anthropic'] }} />);
    await flush();
    screen.getByRole('button', { name: 'Search all providers' }).focus();
    await user.keyboard('{Enter}');
    await flush();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 3 }));
  });
});

// mutant: the list drawn afresh after "no match" served the focus asked on the way back from the set-up step once more.
describe('ModelPickBody focus after the way back from the set-up step', () => {
  it('a search without a match, then one with some: the focus stays in the search field', async () => {
    const value = 'hoody-ai/hoody-free';
    const { rerender } = render(<Host value={value} setup={<p>the step</p>} />);
    await flush();
    rerender(<Host value={value} />);
    await flush();
    expect(document.activeElement).toHaveAttribute('data-spec', value);
    const search = screen.getByRole('searchbox');
    await userEvent.type(search, 'gptzz');
    await waitFor(() => expect(screen.queryAllByRole('option')).toEqual([]));
    await userEvent.type(search, '{Backspace}{Backspace}');
    await waitFor(() => expect(screen.queryAllByRole('option').length).toBeGreaterThan(0));
    await flush();
    expect(search).toHaveFocus();
  });
});

// The models are read again when the person comes back to the tab, and after Try again.
// mutant: the row beside the one that left took its focus, so Enter chose a model the person never went to.
describe('ModelPickBody focus when the models are read again', () => {
  const GONE = 'mistral/not-in-the-list';
  const FREE = 'hoody-ai/hoody-free';
  const rules = providers.rulesFor('bot', { fallback: [GONE, FREE] });
  const without = (spec: string) => evidence7k('threeReady', { seq: 2, edit: (r) => {
    for (const part of [r.models, r.ready]) {
      const body = (part as { body: { models: { spec: string }[] } }).body;
      body.models = body.models.filter((m) => m.spec !== spec);
    }
  } });
  const onSpec = (spec: string) => act(() => screen.getAllByRole('option').find((o) => o.dataset.spec === spec)!.focus());

  it('the focused model is not in the new read: the heading takes the focus, and Enter chooses nothing', async () => {
    const onChoose = vi.fn();
    const { rerender } = render(<Host rules={rules} onChoose={onChoose} />);
    await flush();
    const spec = screen.getAllByRole('option')[2]!.dataset.spec!;
    onSpec(spec);
    rerender(<Host rules={rules} onChoose={onChoose} evidence={without(spec)} />);
    await flush();
    expect(document.querySelector(`[data-spec="${spec}"]`)).toBeNull();
    expect(screen.getAllByRole('option').length).toBeGreaterThan(2);
    expect(screen.getByRole('heading', { level: 3, name: 'Choose a model' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onChoose).not.toHaveBeenCalled();
  });

  // mutant: the list was not told that the rules are others, so the row beside took the focus.
  it('rows go because the rules changed, the focus on one of them: the heading takes the focus, and Enter chooses nothing', async () => {
    const onChoose = vi.fn();
    const { rerender } = render(<Host rules={rules} onChoose={onChoose} />);
    await flush();
    const spec = screen.getAllByRole('option').map((o) => o.dataset.spec!).find((s) => s !== FREE)!;
    onSpec(spec);
    rerender(<Host rules={{ ...rules, eligible: (s, ev) => s === FREE && rules.eligible(s, ev) }} onChoose={onChoose} />);
    await flush();
    expect(document.querySelector(`[data-spec="${spec}"]`)).toBeNull();
    expect(screen.getAllByRole('option').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { level: 3, name: 'Choose a model' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('the focused model is in the new read: it keeps the focus, and Enter chooses it', async () => {
    const onChoose = vi.fn();
    const { rerender } = render(<Host rules={rules} onChoose={onChoose} />);
    await flush();
    const [first, , spec] = screen.getAllByRole('option').map((o) => o.dataset.spec!);
    onSpec(spec!);
    rerender(<Host rules={rules} onChoose={onChoose} evidence={without(first!)} />);
    await flush();
    expect(document.activeElement).toHaveAttribute('data-spec', spec);
    await userEvent.keyboard('{Enter}');
    expect(onChoose).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ spec }));
  });

  it.each([[GONE, false], [FREE, true]] as const)('the read failed, focus on %s, the next one works: only a model that is in it keeps the focus', async (spec, listed) => {
    const onChoose = vi.fn();
    const { rerender } = render(<Host rules={rules} value={GONE} onChoose={onChoose} evidence={evidence7k('catalogueFailed')} />);
    await flush();
    onSpec(spec);
    rerender(<Host rules={rules} value={GONE} onChoose={onChoose} evidence={evidence7k('threeReady', { seq: 2 })} />);
    await flush();
    if (listed) expect(document.activeElement).toHaveAttribute('data-spec', spec);
    else expect(screen.getByRole('heading', { level: 3, name: 'Choose a model' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onChoose.mock.calls.map(([c]) => (c as { spec: string }).spec)).toEqual(listed ? [spec] : []);
  });
});
