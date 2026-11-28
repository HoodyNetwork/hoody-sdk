// Vitest: the __ID__ page's logic and its interaction in the fixture states it renders. Add a case for each state you add.
import { describe, expect, it, vi } from 'vitest';
import kit from '@kit/strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import { fixtureStore } from '@app/fixtures';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { createVerdict, formatPrice, nameProblem } from './logic';
import type * as Logic from './logic';
import page from './page';
import strings from './strings.en.json';

// The create key a create sends (logic.ts newCreateKey), fixed so the 'save-landed' list can hold the row it made.
const createKey = vi.hoisted(() => ({ next: 'fixture-create-key' }));
vi.mock('./logic', async (importOriginal) => ({ ...(await importOriginal<typeof Logic>()), newCreateKey: () => createKey.next }));

const existing = [{ id: 'item-01', name: 'boreal' }];

describe('__ID__ logic', () => {
  it('checks the name before sending', () => {
    expect(nameProblem('  ', existing)).toBe('name.required');
    expect(nameProblem('boreal', existing)).toBe('name.taken');
    expect(nameProblem('atlas', existing)).toBeUndefined();
  });

  it('a fresh read proves an unknown create only by an identity it owns, never by a name (createVerdict)', () => {
    // A sole new row of the sent name may be another writer's create: not proof.
    expect(createVerdict([...existing, { id: 'item-09', name: 'atlas' }], 'k1')).toBe('unknown');
    // No row of the name may be a create still on its way: it never lifts the lock either.
    expect(createVerdict(existing, 'k1')).toBe('unknown');
    // Another create's key is not this one's.
    expect(createVerdict([...existing, { id: 'item-09', name: 'atlas', createKey: 'k2' }], 'k1')).toBe('unknown');
    // Its own key, or the row its answer named.
    expect(createVerdict([...existing, { id: 'item-09', name: 'atlas', createKey: 'k1' }], 'k1')).toBe('done');
    expect(createVerdict([...existing, { id: 'a', name: 'atlas' }, { id: 'b', name: 'atlas' }], 'k1', 'b')).toBe('done');
    expect(createVerdict(existing, 'k1', 'b')).toBe('unknown');
  });

  it('formats a monthly price', () => {
    expect(formatPrice(1200)).toBe('$12.00');
  });
});

describe('__ID__ page', () => {
  it('starts at the name step and refuses a blank name', async () => {
    await renderPage(page, {});
    await screen.findByLabelText(strings['name.label']);
    await userEvent.click(screen.getByRole('button', { name: strings.next }));
    expect(await screen.findByText(strings['name.required'])).toBeInTheDocument();
  });

  it('shows the error state with a retry', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('a review link on an empty draft opens the name step, and typing a valid name never jumps ahead', async () => {
    const { router } = await renderPage(page, { path: '/__ID__?step=review' });
    const field = await screen.findByLabelText(strings['name.label']);
    await waitFor(() => expect(router.state.location.search).not.toMatchObject({ step: 'review' }));
    await userEvent.type(field, 'n');
    expect(screen.getByLabelText(strings['name.label'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.create })).toBeNull();
  });

  it('creates in the default preview; once sent, the steps behind it cannot be opened again', async () => {
    await renderPage(page, {});
    await userEvent.type(await screen.findByLabelText(strings['name.label']), 'newname');
    await userEvent.click(screen.getByRole('button', { name: strings.next }));
    await userEvent.click(await screen.findByRole('button', { name: strings.next }));
    await userEvent.click(await screen.findByRole('button', { name: strings.create }));
    expect(await screen.findByText(strings.created)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: new RegExp(strings['step.name']) })).toBeNull();
    expect(isOff(screen.getByRole('button', { name: strings.back }))).toBe(true);
  });
  /** Name, plan, Create: the outcome of the state's create answer on Review. */
  async function createAtlas(): Promise<void> {
    await userEvent.type(await screen.findByLabelText(strings['name.label']), 'atlas');
    await userEvent.click(screen.getByRole('button', { name: strings.next }));
    await userEvent.click(await screen.findByRole('button', { name: strings.next }));
    await userEvent.click(await screen.findByRole('button', { name: strings.create }));
    await screen.findByRole('button', { name: kit['outcome.pending.check'] });
  }

  it('browser Back while Create is still out keeps Review; the unknown answer that comes after shows there with Check again', async () => {
    const { router } = await renderPage(page, { state: 'save-unknown-slow' });
    await userEvent.type(await screen.findByLabelText(strings['name.label']), 'atlas');
    await userEvent.click(screen.getByRole('button', { name: strings.next }));
    await userEvent.click(await screen.findByRole('button', { name: strings.next }));
    await userEvent.click(await screen.findByRole('button', { name: strings.create }));
    // The answer is held (600 ms): Back is pressed while the create is in flight.
    expect(await screen.findByRole('button', { name: strings.creating })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull();
    router.history.back();
    await waitFor(() => expect(router.state.location.search).not.toMatchObject({ step: 'review' }));
    expect(screen.queryByLabelText(strings['name.label'])).toBeNull();
    // Then the "may have gone through" answer comes: it shows on Review, with Check again, and nothing can be resent.
    expect(await screen.findByRole('button', { name: kit['outcome.pending.check'] }, { timeout: 2000 })).toBeInTheDocument();
    expect(screen.queryByLabelText(strings['name.label'])).toBeNull();
    expect(isOff(screen.getByRole('button', { name: strings.create }))).toBe(true);
  });

  it('Stop tracking asks first: cancelling keeps Create locked, confirming ends the create shown', async () => {
    await renderPage(page, { state: 'save-unknown' });
    await createAtlas();
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    expect(await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).toBeNull();
    expect(isOff(screen.getByRole('button', { name: strings.create }))).toBe(true);
    expect(screen.getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    // The question's own confirm.
    await userEvent.click(within(await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull();
    expect(isOff(screen.getByRole('button', { name: strings.create }))).toBe(false);
  });

  it('Check again never lifts the lock on a name: a list with no row of it keeps the create unknown', async () => {
    await renderPage(page, { state: 'save-unknown' });
    await createAtlas();
    await userEvent.click(screen.getByRole('button', { name: kit['outcome.pending.check'] }));
    await new Promise((r) => setTimeout(r, 100));
    expect(await screen.findByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(isOff(screen.getByRole('button', { name: strings.create }))).toBe(true);
  });

  it('a lost create proves itself by its own key; another writer\'s same-name row (another key) never does', async () => {
    for (const [key, created] of [['fixture-create-key', true], ['another-create-key', false]] as const) {
      createKey.next = key;
      await renderPage(page, { state: 'save-unknown' });
      await createAtlas();
      // The list now holds one new atlas, made with the key 'fixture-create-key'.
      fixtureStore.set({ state: 'save-landed' });
      await new Promise((r) => setTimeout(r, 100));
      await userEvent.click(await screen.findByRole('button', { name: kit['outcome.pending.check'] }));
      if (created) expect(await screen.findByText(strings.created)).toBeInTheDocument();
      else {
        await new Promise((r) => setTimeout(r, 100));
        expect(screen.getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
        expect(screen.queryByText(strings.created)).toBeNull();
      }
      cleanup();
    }
    createKey.next = 'fixture-create-key';
  });

  it('an open Stop tracking question closes, and runs nothing, once a read proves the create it was asked for', async () => {
    await renderPage(page, { state: 'save-unknown' });
    await createAtlas();
    fixtureStore.set({ state: 'save-landed-slow' });
    await new Promise((r) => setTimeout(r, 600));
    // The read (400 ms) is out when the question opens; it proves the create under it.
    await userEvent.click(await screen.findByRole('button', { name: kit['outcome.pending.check'] }));
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    expect(await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).toBeInTheDocument();
    expect(await screen.findByText(strings.created, undefined, { timeout: 2000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByText(strings.created)).toBeInTheDocument();
    expect(isOff(screen.getByRole('button', { name: strings.create }))).toBe(true);
  });

  it('a held create keeps Review and Check again while the plans and names reads are lost or read again', async () => {
    await renderPage(page, { state: 'save-unknown' });
    await createAtlas();
    // Both lists re-read under a state whose plans fail (new keys: no data at first, then an error).
    fixtureStore.set({ state: 'error' });
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(screen.queryByText(strings['error.title'])).toBeNull();
    expect(screen.getByText('atlas')).toBeInTheDocument();
    fixtureStore.set({ state: 'loading' });
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(isOff(screen.getByRole('button', { name: strings.create }))).toBe(true);
  });

  it('a names read that failed but kept an older list is said before anything new is sent', async () => {
    const { queryClient } = await renderPage(page, {});
    await screen.findByLabelText(strings['name.label']);
    queryClient.setQueryData(['fx', '__ID__', 'existing', 'names-error', 'instant'], [{ id: 'item-01', name: 'boreal' }]);
    fixtureStore.set({ state: 'names-error' });
    // The page shows the kept list, then a read again fails (it keeps the list, as a failed refetch does).
    await screen.findByLabelText(strings['name.label']);
    await queryClient.invalidateQueries({ queryKey: ['fx', '__ID__', 'existing', 'names-error'] });
    expect(await screen.findByText(strings['error.namesTitle'])).toBeInTheDocument();
    expect(screen.queryByLabelText(strings['name.label'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings.create })).toBeNull();
  });

  it('Create checks the name against a list read just now: a name taken since the last read is refused, nothing sent', async () => {
    const { queryClient } = await renderPage(page, { state: 'save-landed' });
    await screen.findByLabelText(strings['name.label']);
    // The cached list is older than the server's: it does not hold the atlas made since.
    queryClient.setQueryData(['fx', '__ID__', 'existing', 'save-landed', 'instant'], [{ id: 'item-01', name: 'boreal' }]);
    await userEvent.type(screen.getByLabelText(strings['name.label']), 'atlas');
    await userEvent.click(screen.getByRole('button', { name: strings.next }));
    await userEvent.click(await screen.findByRole('button', { name: strings.next }));
    await userEvent.click(await screen.findByRole('button', { name: strings.create }));
    expect(await screen.findByText(strings['name.taken'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull();
    expect(screen.queryByText(strings.created)).toBeNull();
  });

  for (const keep of [false, true]) {
    it(`a failed Check again (${keep ? 'the old list kept' : 'no data'}) proves nothing: Check again stays and Create stays locked`, async () => {
      const { queryClient } = await renderPage(page, { state: 'save-unknown' });
      await createAtlas();
      // The names list now fails; with `keep`, its cache still holds the old list (a refetch that failed keeps data).
      if (keep) queryClient.setQueryData(['fx', '__ID__', 'existing', 'names-error', 'instant'], [{ id: 'item-01', name: 'boreal' }]);
      fixtureStore.set({ state: 'names-error' });
      // Let the page re-read under the new state before pressing anything (the old button goes with its render).
      await new Promise((r) => setTimeout(r, 100));
      await userEvent.click(await screen.findByRole('button', { name: kit['outcome.pending.check'] }));
      await new Promise((r) => setTimeout(r, 100));
      expect(await screen.findByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
      expect(isOff(screen.getByRole('button', { name: strings.create }))).toBe(true);
      expect(screen.queryByText(strings.created)).toBeNull();
    });
  }

  it('when the names in use cannot be read the wizard says so with a retry, and never offers a name check on an empty list', async () => {
    await renderPage(page, { state: 'names-error' });
    expect(await screen.findByText(strings['error.namesTitle'])).toBeInTheDocument();
    expect(screen.queryByLabelText(strings['name.label'])).toBeNull();
  });

  it('a review link waits for both reads before it decides the step', async () => {
    const { router } = await renderPage(page, { state: 'names-error', path: '/__ID__?step=review' });
    expect(await screen.findByText(strings['error.namesTitle'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.create })).toBeNull();
    expect(router.state.location.search).toMatchObject({ step: 'review' });
  });
});
