// The level beside a Bot's message box, as a person uses it (BotThink): the Bot's own. One press saves for the Bot shown and its
// revision, one that did not go through is said on the chip, and one without an answer locks the chip and is said with a way to check it.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import outcomes from '@kit/forms/forms.strings.en.json';
import type { BotView } from './data';
import { BotThink, LevelNote, type LevelSave } from './parts/HelperThink';
import strings from './strings.en.json';

const bot = {
  uid: 'u-chief', guardrailRevision: 6, model: '', routing: 'off', effort: 'medium', lead: { backend: 'acp', delegatedModel: 'claude-sonnet-5-6' },
  workers: { known: true, backend: 'acp', allowed: ['acp'], agent: 'claude', model: 'claude-sonnet-5-6', options: { model: '', thinking: '', effort: 'low' }, follows: false },
} as unknown as BotView;
const saveAt = (outcome: LevelSave['outcome']) => {
  const run = vi.fn(() => Promise.resolve({ outcome: 'done' as const }));
  return { run, save: { run, outcome, running: outcome === 'running', held: () => null, readBack: vi.fn(), dismiss: vi.fn() } as unknown as LevelSave };
};
const show = (save: LevelSave, takes = true) =>
  render(<><LevelNote save={save} /><BotThink bot={bot} models={[]} plans={{ state: 'ready', models: [], efforts: ['low', 'medium', 'high'] }} takes={takes} save={save} /></>);
const chip = () => screen.getByRole('button', { name: /think/i });
const press = (name: RegExp) => { fireEvent.click(chip()); fireEvent.click(screen.getByRole('menuitemradio', { name })); };

describe('the chip is the Bot’s', () => {
  it('one press saves its level alone, for this Bot and the revision that was read', () => {
    const { run, save } = saveAt('idle');
    show(save);
    expect(chip()).toHaveAccessibleName(/Medium$/);
    press(/^High/);
    expect(run.mock.calls).toEqual([[{ patch: { effort: 'high' }, uid: 'u-chief', revision: 6 }]]);
  });
  it('an agent without a level for the Bot itself: no chip, although its helpers have a level', () => {
    show(saveAt('idle').save, false);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('a save that did not end well', () => {
  it.each(['failed', 'not_sent', 'stale'] as const)('%s: said on the chip, which still shows the level that is set', (outcome) => {
    const { run, save } = saveAt(outcome);
    show(save);
    expect(chip()).toHaveAccessibleName(new RegExp(`^${outcomes['outcome.failedShort']}.*Medium$`));
    press(/^High/);
    expect(run).toHaveBeenCalledTimes(1);
  });
  it('a level its model does not have: the menu says which levels it has', () => {
    const { save } = saveAt('failed');
    show(Object.assign(save, { code: 'unsupported_setting', details: { field: 'effort', efforts: ['low', 'medium'] } }));
    fireEvent.click(chip());
    expect(screen.getByRole('menu').parentElement).toHaveTextContent("This model doesn't have that level. It has Low and Medium.");
  });
  it('without an answer: nothing more is sent, and the notice checks it', () => {
    const { run, save } = saveAt('pending');
    show(save);
    expect(screen.getAllByText(strings['settings.maybe']).length).toBeGreaterThan(0);
    press(/^High/);
    expect(run).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: outcomes['outcome.check'] }));
    expect(save.readBack).toHaveBeenCalledTimes(1);
  });
});
