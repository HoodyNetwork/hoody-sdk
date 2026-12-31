// What New, the side panel and Browsers call for a new chat's realm, on the sample account: when the account's keys are read, what stands
// chosen, what Send does without a choice, and what is remembered for the next chat.
import { render, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, bootFixtureCore, fixtureWorld, queryClient, reply, type FixtureAnswer } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the reads, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import strings from './chat.strings.en.json';
import { keysOfAccountRoute, useRealmPlace, type RealmPlaceAsk } from './useRealmPlace';

const [A, B] = fixtureWorld.realms as unknown as { id: string; name: string }[];
const share = (realm: string) => ({ id: 'c'.repeat(24), alias: 'hoody share abcdefghij12 Ada', realm_ids: [realm], expires_at: null });

let keysRead = 0;
let keys: FixtureAnswer;
const started = vi.fn();
const retry = vi.fn();
const Place = (p: Partial<RealmPlaceAsk>) => <QueryClientProvider client={queryClient}><Asks {...p} /></QueryClientProvider>;
function Asks(p: Partial<RealmPlaceAsk>) {
  const r = useRealmPlace({ computer: { id: 'c1', name: 'atlas' }, realms: [A!.id, B!.id], onRetry: retry, ...p });
  return <>{r.line}<button type="button" onClick={() => { if (r.realm === null) { r.ask(); return; } started(r.realm); r.used(r.realm); }}>Send</button><output>{r.place.is}</output></>;
}
const start = (realm = 'all', keepStorage = false) => bootFixtureCore({ realm, keepStorage, rules: [reply(keysOfAccountRoute, () => { keysRead += 1; return keys; })] });
const field = () => screen.getByRole('button', { name: new RegExp(`${strings['realm.ask'].replace('?', '\\?')}$`) });
const send = () => userEvent.click(screen.getByRole('button', { name: 'Send' }));

beforeEach(() => {
  keysRead = 0;
  keys = answers.ok({ data: [share(A!.id)] });
  started.mockClear();
  retry.mockClear();
  start();
});

describe('useRealmPlace', () => {
  it('one realm at the top, or one for the computer: no line, no read of the keys, and Send goes', async () => {
    start(B!.id);
    const { unmount } = render(<Place />);
    await send();
    expect(started).toHaveBeenLastCalledWith(B!.id);
    unmount();
    start();
    render(<Place realms={[A!.id]} />);
    await send();
    expect(started).toHaveBeenLastCalledWith(A!.id);
    expect(screen.queryByText(strings['realm.ask'])).toBeNull();
    expect(keysRead).toBe(0);
  });

  it('several: the first one nobody shares stands chosen, and the shared one says so', async () => {
    render(<Place />);
    await waitFor(() => expect(field()).toHaveTextContent(B!.name));
    await userEvent.click(field());
    expect(within(await screen.findByRole('listbox')).getByRole('option', { name: new RegExp(A!.name) })).toHaveTextContent(strings['realm.shared']);
  });

  it('the keys could not be read: none is chosen; Send starts nothing and opens the choice; the picked one goes and is chosen next time', async () => {
    keys = answers.refused(500, 'INTERNAL_ERROR');
    const { unmount } = render(<Place />);
    await waitFor(() => expect(keysRead).toBeGreaterThan(0));
    await send();
    expect(started).not.toHaveBeenCalled();
    await userEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: new RegExp(A!.name) }));
    await send();
    expect(started).toHaveBeenCalledWith(A!.id);
    unmount();
    render(<Place />);
    await waitFor(() => expect(field()).toHaveTextContent(A!.name));
  });

  it('the realm the person comes from stands chosen before the one last used, until they pick another; one the computer is not in never does', async () => {
    const first = render(<Place from={A!.id} />);
    expect(field()).toHaveTextContent(A!.name);
    await userEvent.click(field());
    await userEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: new RegExp(B!.name) }));
    expect(field()).toHaveTextContent(B!.name);
    await send();
    expect(started).toHaveBeenLastCalledWith(B!.id);
    first.unmount();
    const again = render(<Place from={A!.id} />);
    expect(field()).toHaveTextContent(A!.name);
    again.unmount();
    render(<Place from={'f'.repeat(24)} />);
    await waitFor(() => expect(field()).toHaveTextContent(B!.name));
  });

  it('another computer: what was picked for the first one does not go along', async () => {
    keys = answers.refused(500, 'INTERNAL_ERROR');
    const { rerender } = render(<Place />);
    await userEvent.click(field());
    await userEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: new RegExp(A!.name) }));
    expect(field()).toHaveTextContent(A!.name);
    rerender(<Place computer={{ id: 'c2', name: 'granite' }} />);
    expect(field()).toHaveTextContent(strings['realm.none']);
  });

  it('the computer\'s realms could not be read: says so with Try again', async () => {
    render(<Place realms={null} />);
    expect(screen.getByText(strings['realm.unread'].replace('{{computer}}', 'atlas'))).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: strings['realm.again'] }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
