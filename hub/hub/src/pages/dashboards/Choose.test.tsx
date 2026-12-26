// Vitest: the choice of what answers an entry, while there is nothing to pick: it says which list it waits for, and why there
// is none, under that list's own name.
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as OwnChoices from '@core/ownChoices';
import { boot } from '@core/test/env';
import type { OwnEntry } from '@kit';
import { Choose } from './Choose';
import strings from './strings.en.json';

type Read = ReturnType<typeof OwnChoices.useOwnChoices>;
const now = vi.hoisted(() => ({ read: undefined as unknown }));
vi.mock('@core/ownChoices', async (orig) => ({ ...(await orig<typeof OwnChoices>()), useOwnChoices: () => now.read }));

const computers: Read['computers'] = { s: 'ok', v: [{ id: 'c1', name: 'atlas', running: true }] };
const ask = (shape: OwnEntry['shape'], read: Read, computer?: string) => {
  boot();
  now.read = read;
  render(<Choose entry={{ id: 'own-1', says: 'the web server', shape, every: 'default' }} computer={computer} onClose={() => undefined} onChoose={() => Promise.resolve(true)} />);
  return within(screen.getByRole('dialog'));
};
afterEach(() => { now.read = undefined; });

describe('a choice with nothing to pick', () => {
  it('waits for the computers under "Computer", and asks for nothing yet', () => {
    const dialog = ask('program', { computers: { s: 'loading' }, choices: { s: 'loading' } });
    expect(dialog.getByRole('heading', { name: strings['choose.computer'] })).toBeInTheDocument();
    expect(document.querySelector('[data-skeleton]')).not.toBeNull();
    expect(dialog.queryByText(strings['choose.none'])).toBeNull();
  });
  it('says under the name of the list that the computer has nothing that fits', () => {
    const dialog = ask('program', { computers, choices: { s: 'ok', v: [] } }, 'c1');
    expect(dialog.getByRole('heading', { name: strings['choose.program'] })).toBeInTheDocument();
    expect(dialog.getByText(strings['choose.none'])).toBeInTheDocument();
    expect(dialog.getByText(strings['choose.noneBody'])).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: strings['choose.use'] })).toBeDisabled();
  });
  it('says that a list cannot be read, never that it is empty', () => {
    const dialog = ask('page', { computers, choices: { s: 'no', why: { w: 'unreachable' } } }, 'c1');
    expect(dialog.getByRole('heading', { name: strings['choose.page'] })).toBeInTheDocument();
    expect(dialog.getByText(strings['choose.unread'])).toBeInTheDocument();
    expect(dialog.queryByText(strings['choose.none'])).toBeNull();
  });
});
