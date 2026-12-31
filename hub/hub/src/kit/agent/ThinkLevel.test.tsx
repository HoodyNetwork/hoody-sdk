// Vitest: the thinking level in the message box (ThinkLevel.tsx, useChatThinking.ts). It offers only the levels the model takes, says
// whose thinking it is, sends one press once, and says why it cannot be changed now.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { providers } from '@core';
import { catalogueLevels, chatLevels, levelsWhy, saidLevels } from './useChatThinking';
import { levelRefusal, levelRefusalOf } from './levelRefusal';
import { lacksLevel, ThinkLevel, ThinkLevelLine, ThinkLevelRow, type ThinkLevelLineProps, type ThinkLevelProps } from './ThinkLevel';
import outcomes from '../forms/forms.strings.en.json';
import strings from './ThinkLevel.strings.en.json';

const show = (p: Partial<ThinkLevelProps> = {}) => {
  const onPick = vi.fn();
  render(<ThinkLevel levels={['low', 'medium', 'high']} value="" onPick={onPick} {...p} />);
  return onPick;
};
const open = () => { fireEvent.click(screen.getByRole('button')); return screen.getByRole('menu'); };
const names = () => within(screen.getByRole('menu')).getAllByRole('menuitemradio').map((el) => el.textContent ?? '');

describe('the control', () => {
  it('is not there for a model that takes no level', () => {
    show({ levels: [] });
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('where one is started it stands there all the same, off: it says why, opens nothing and sends nothing', async () => {
    for (const [off, why] of [['none', 'tl.refusedNone'], ['old', 'tl.why.old'], ['unread', 'tl.why.unread']] as const) {
      const onPick = show({ levels: [], off });
      const it = screen.getByRole('button', { name: 'Thinking' });
      expect(it).toHaveAttribute('aria-disabled', 'true');
      expect(it).toHaveAccessibleDescription(strings[why]);
      await userEvent.click(it);
      expect(screen.queryByRole('menu')).toBeNull();
      expect(onPick).not.toHaveBeenCalled();
      cleanup();
    }
    // A level that goes along while the model's levels are not read is named.
    show({ levels: [], off: 'unread', value: 'high' });
    expect(screen.getByRole('button', { name: 'How hard it thinks: High' })).toHaveTextContent('High');
  });
  it('why there is none to choose: never "none" while nobody said so', () => {
    const ev = (row?: object) => ({ catalogue: { state: 'ok', value: { cat: { bySpec: row ? { 'x/one': row } : {} } } } }) as unknown as providers.Evidence;
    const claude = (models: object[]) => ({ catalogue: { state: 'loading' }, claude: { state: 'ok', value: { models, efforts: [] } } }) as unknown as providers.Evidence;
    expect(levelsWhy(null, 'hoody-ai/hoody-free', [], undefined)).toBe('none');
    expect(levelsWhy(null, 'x/one', [], true)).toBe('unread');
    expect(levelsWhy(ev(), 'x/one', [], true)).toBe('unread');
    expect(levelsWhy(ev({}), 'x/one', [], true)).toBe('unread');
    expect(levelsWhy(ev({ efforts: [] }), 'x/one', [], true)).toBe('none');
    expect(levelsWhy(claude([{ id: 'small', efforts: [] }]), 'claude-code/small', [], true)).toBe('none');
    expect(levelsWhy(claude([{ id: 'small' }]), 'claude-code/small', [], true)).toBe('unread');
    expect([true, false, undefined].map((takes) => levelsWhy(ev({ efforts: ['low'] }), 'x/one', ['low'], takes))).toEqual([undefined, 'old', 'unread']);
  });
  it('in the message box it is its sign alone while the level is not told, never a word that is no level', () => {
    show({ always: true, value: null });
    expect(screen.getByRole('button').textContent).toBe('');
    expect(screen.getByRole('button')).toHaveAccessibleName('Thinking');
  });
  it('names the level in use and offers the model\'s own setting and its levels, no other', () => {
    show({ value: 'medium' });
    expect(screen.getByRole('button').textContent).toBe('Medium');
    expect(screen.getByRole('button')).toHaveAccessibleName('How hard it thinks: Medium');
    open();
    expect(names().map((n) => n.replace(/(Default|Low|Medium|High).*/s, '$1'))).toEqual(['Default', 'Low', 'Medium', 'High']);
    expect(screen.getByRole('menuitemradio', { name: /^Medium/ })).toBeChecked();
  });
  it('one press sends one level; a press on the level in use sends nothing', () => {
    const onPick = show({ value: 'low' });
    open();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^High/ }));
    expect(onPick.mock.calls).toEqual([['high']]);
    open();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^Low/ }));
    expect(onPick).toHaveBeenCalledTimes(1);
  });
  it('a level set for another model, which this one does not have, does not count: Default shows, says why, and a press takes it away', () => {
    const onPick = show({ value: 'max' });
    expect(screen.getByRole('button')).toHaveAccessibleName('How hard it thinks: Default');
    expect(open().textContent).toContain('Maximum is set, but this model doesn\'t have it');
    expect(names()).toHaveLength(4);
    expect(screen.getByRole('menuitemradio', { name: /^Default/ })).toBeChecked();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^Default/ }));
    expect(onPick.mock.calls).toEqual([['']]);
  });
  it('the computer says it runs with another level than the one that is set: that one shows, and the menu says both', () => {
    const onPick = show({ value: 'high', runs: 'medium' });
    expect(screen.getByRole('button')).toHaveAccessibleName('How hard it thinks: Medium');
    expect(open().textContent).toContain('High is set, but this model runs at Medium.');
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^Medium/ }));
    expect(onPick.mock.calls).toEqual([['medium']]);
  });
  it('a refused level: the chip and the menu say what the model has instead of a bare "failed"', () => {
    show({ value: 'low', failed: true, refused: levelRefusal('unsupported_setting', { field: 'effort', efforts: ['low', 'medium', 'xhigh'] }) });
    const words = 'This model doesn\'t have that level. It has Low, Medium, and Extra high.';
    expect(screen.getByRole('button')).toHaveAccessibleName(`${words} How hard it thinks: Low`);
    expect(open().parentElement?.textContent).toContain(words);
  });
  it('the sentence of a refusal: with the levels, for a model that has none, where none are named, and for no other refusal', () => {
    expect(levelRefusal('unsupported_setting', { field: 'effort', efforts: [] })).toBe(strings['tl.refusedNone']);
    expect(levelRefusal('unsupported_setting', { field: 'effort' })).toBe(strings['tl.refused']);
    expect(levelRefusal('bad_request', { field: 'name' })).toBeUndefined();
    expect(levelRefusalOf(new Error('x'))).toBeUndefined();
  });
  it('a plain on or off, and a level while none is listed, are never called missing', () => {
    expect((['off', 'on', '', 'low', null] as const).map((held) => lacksLevel(['low'], held))).toEqual([false, false, false, false, false]);
    expect([lacksLevel([], 'max'), lacksLevel(['low'], 'max')]).toEqual([false, true]);
  });
  it('the row of a settings page says it too, under its name, and Default takes the level away', async () => {
    const onPick = vi.fn();
    render(<ThinkLevelRow levels={['low', 'high']} value="max" onPick={onPick} />);
    const list = screen.getByRole('button', { name: /Thinking/ });
    expect(list).toHaveTextContent('Default');
    expect(screen.getByText(/^Maximum is set, but this model/)).toBeInTheDocument();
    await userEvent.click(list);
    expect(screen.queryByRole('option', { name: /^Maximum/ })).toBeNull();
    await userEvent.click(await screen.findByRole('option', { name: /^Default/ }));
    expect(onPick.mock.calls).toEqual([['']]);
  });
  it('locked: the menu says why and nothing is sent', () => {
    const onPick = show({ why: strings['tl.why.waits'] });
    const menu = open();
    expect(menu.textContent).toContain(strings['tl.why.waits']);
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^High/ }));
    expect(onPick).not.toHaveBeenCalled();
  });
  it('a change that did not go through is said on the chip and in the menu, and another press can be made', () => {
    const onPick = show({ value: 'low', failed: true });
    expect(screen.getByRole('button')).toHaveAccessibleName(`${outcomes['outcome.failedShort']} · How hard it thinks: Low`);
    expect(open().textContent).toContain(outcomes['outcome.failedShort']);
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^High/ }));
    expect(onPick.mock.calls).toEqual([['high']]);
  });
  it('as an icon alone its name still says the level', () => {
    show({ bare: true, value: 'high' });
    expect(screen.getByRole('button')).toHaveAccessibleName('How hard it thinks: High');
    expect(screen.getByRole('button').textContent).toBe('');
  });
});

describe('the line in a model\'s row', () => {
  const line = (p: Partial<ThinkLevelLineProps> = {}) => {
    const onPick = vi.fn();
    render(<ThinkLevelLine levels={['low', 'medium', 'high']} value="medium" onPick={onPick} {...p} />);
    return onPick;
  };
  it('says the level in words, and one press in its menu sends one level', () => {
    const onPick = line();
    expect(screen.getByRole('button')).toHaveTextContent('Thinking: Medium');
    open();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^High/ }));
    expect(onPick.mock.calls).toEqual([['high']]);
  });
  it('a Bot\'s helpers: the menu says that it is theirs, and on which model', () => {
    line({ helpersOn: 'Claude Sonnet 5.6' });
    expect(open().textContent).toContain('Helpers\' thinking on Claude Sonnet 5.6, from the next task');
  });
  it('is not there for a model without levels, but stays while one is held that can be taken away', () => {
    line({ levels: [], value: '' });
    expect(screen.queryByRole('button')).toBeNull();
    const onPick = line({ levels: [], value: 'high' });
    open();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^Default/ }));
    expect(onPick.mock.calls).toEqual([['']]);
  });
  it('why a level was refused, or does not count, stands under it', () => {
    line({ value: 'max' });
    expect(screen.getByRole('button')).toHaveTextContent('Thinking: Default');
    expect(screen.getByText(/^Maximum is set, but this model/)).toBeInTheDocument();
    line({ refused: strings['tl.refused'] });
    expect(screen.getByText(strings['tl.refused'])).toBeInTheDocument();
  });
});

describe('the levels a chat\'s model takes', () => {
  const row = (efforts: unknown) => ({ bySpec: { 'x/one': { efforts } } }) as unknown as providers.Catalogue;
  const settings = (o: object) => ({ backend: null, model: 'x/one', effort: '', ...o }) as never;
  it('a catalogue model\'s own row says them; no word is made up', () => {
    expect(saidLevels(row(['high', 'low', 'turbo']), 'x/one')).toEqual(['low', 'high']);
    expect(saidLevels(row([]), 'x/one')).toEqual([]);
    expect(saidLevels(row(undefined), 'x/one')).toBeUndefined();
    expect(catalogueLevels(row(undefined), 'x/one')).toEqual([]);
    expect(catalogueLevels(null, 'x/one')).toEqual([]);
  });
  it('a chat on a Hoody model has none where the agent forgets the level; Claude\'s and Google\'s chats keep theirs', () => {
    const d = { settings: settings({}), claude: { efforts: ['low', 'max'] } as never, agy: { efforts: ['high'] } as never, cat: row(['low', 'high']) };
    expect(chatLevels(d, true)).toEqual(['low', 'high']);
    expect(chatLevels(d, false)).toEqual([]);
    expect(chatLevels({ ...d, settings: settings({ backend: 'claude_code' }) }, false)).toEqual(['low', 'max']);
    expect(chatLevels({ ...d, settings: settings({ backend: 'antigravity' }) }, false)).toEqual(['high']);
    expect(chatLevels({ ...d, settings: null }, true)).toEqual([]);
  });
});
