// The line above the message box that asks for a new chat's realm: when it stands there, what its rows say, and what Send does without one.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { RealmChoice, RealmUnread } from './RealmChoice';
import strings from './chat.strings.en.json';

beforeEach(() => {
  boot();
});
afterEach(cleanup);

const ROWS = [{ id: 'a', name: 'Acme client', shared: true }, { id: 'b', name: 'Lab' }];
const field = () => screen.getByRole('button', { name: new RegExp(`${strings['realm.ask'].replace('?', '\\?')}$`) });

describe('RealmChoice', () => {
  it('nothing to choose: nothing is drawn', () => {
    for (const rows of [[], ROWS.slice(0, 1)]) {
      const { container } = render(<RealmChoice rows={rows} chosen={rows[0]?.id ?? null} onPick={() => undefined} />);
      expect(container).toBeEmptyDOMElement();
      cleanup();
    }
  });

  it('names the chosen realm; every row has its name, a shared one the word for it; a press picks', async () => {
    const onPick = vi.fn();
    render(<RealmChoice rows={ROWS} chosen="b" onPick={onPick} />);
    expect(field()).toHaveTextContent('Lab');
    await userEvent.click(field());
    const list = await screen.findByRole('listbox');
    expect(within(list).getByRole('option', { name: /Acme client/ })).toHaveTextContent(strings['realm.shared']);
    expect(within(list).getByRole('option', { name: /Lab/ })).not.toHaveTextContent(strings['realm.shared']);
    await userEvent.click(within(list).getByRole('option', { name: /Acme client/ }));
    expect(onPick).toHaveBeenCalledWith('a');
  });

  it('Send with none chosen opens the choice each time and says what to do; with one chosen it opens nothing', async () => {
    const { rerender } = render(<RealmChoice rows={ROWS} chosen={null} onPick={() => undefined} asked={0} />);
    expect(field()).toHaveTextContent(strings['realm.none']);
    expect(screen.queryByText(strings['realm.first'])).toBeNull();
    rerender(<RealmChoice rows={ROWS} chosen={null} onPick={() => undefined} asked={1} />);
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    expect(screen.getByText(strings['realm.first'])).toBeInTheDocument();
    cleanup();
    const chosen = render(<RealmChoice rows={ROWS} chosen="b" onPick={() => undefined} asked={1} />);
    chosen.rerender(<RealmChoice rows={ROWS} chosen="b" onPick={() => undefined} asked={2} />);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.queryByText(strings['realm.first'])).toBeNull();
  });

  it('the "i" says what the realm decides and who can read the chats; no word here promises that a chat is hidden', async () => {
    render(<RealmChoice rows={ROWS} chosen="b" onPick={() => undefined} />);
    await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['realm.about']) }));
    expect(await screen.findByText("The realm decides what the agent can reach. Anyone who can open this computer's agent can read its chats.")).toBeInTheDocument();
    const words = Object.entries(strings).filter(([k]) => k.startsWith('realm.')).map(([, v]) => v).join(' ');
    expect(words).not.toMatch(/private|only you|hidden|secret|nobody/i);
  });

  it('realms that could not be read: why, and Try again', async () => {
    const onRetry = vi.fn();
    render(<RealmUnread computer="granite" onRetry={onRetry} />);
    expect(screen.getByRole('status')).toHaveTextContent("Couldn't read which realms granite is in.");
    await userEvent.click(screen.getByRole('button', { name: strings['realm.again'] }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
