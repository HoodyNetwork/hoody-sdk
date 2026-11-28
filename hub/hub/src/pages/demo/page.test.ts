// Vitest: the demo page's logic and interaction in every fixture state.
import { beforeEach, describe, expect, it } from 'vitest';
import { fixtureStore } from '@app/fixtures';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetAttempts } from './data';
import { attentionRank } from './logic';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => resetAttempts());

describe('demo logic', () => {
  it('ranks attention first', () => {
    expect(['active', 'failed', 'paused'].map((s) => attentionRank(s as 'active')).sort()).toEqual([0, 1, 2]);
    expect(attentionRank('failed')).toBeLessThan(attentionRank('active'));
  });
});

describe('demo page', () => {
  it('lists items and opens one with the keyboard', async () => {
    const { router } = await renderPage(page, { path: '/demo?sort=name' });
    const table = await screen.findByRole('table', { name: strings.title });
    await within(table).findByRole('row', { name: /atlas-1\b/ });
    const rows = within(table).getAllByRole('row');
    expect(rows.length).toBeGreaterThan(5);
    const first = rows[1];
    if (!first) throw new Error('no data row');
    first.focus();
    await userEvent.keyboard('{Enter}');
    expect(router.state.location.search).toMatchObject({ sel: 'item-01' });
  });

  it('shows the empty state', async () => {
    await renderPage(page, { state: 'empty' });
    expect(await screen.findByText(strings['empty.title'])).toBeInTheDocument();
  });

  it('shows the error state with a retry', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('shows the detail of a deep-linked item', async () => {
    await renderPage(page, { path: '/demo?sel=item-02' });
    expect(await screen.findByText(strings['detail.facts'])).toBeInTheDocument();
  });
});

describe('demo edit drawer', () => {
  const kit = { check: 'Check again' };

  it('an ?edit= naming no item opens no drawer; ?edit=new opens the create', async () => {
    await renderPage(page, { path: '/demo?edit=item-missing' });
    await screen.findByRole('table', { name: strings.title });
    expect(screen.queryByRole('dialog')).toBeNull();
    await renderPage(page, { path: '/demo?edit=new' });
    expect(await screen.findByRole('dialog', { name: strings['edit.newTitle'] })).toBeInTheDocument();
  });

  it('an unknown create is not proved by an older row of the same name: it stays "may have gone through"', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/demo?edit=new' });
    const d = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await userEvent.type(within(d).getByRole('textbox', { name: strings['edit.name'] }), 'atlas-1');
    await userEvent.click(within(d).getByRole('button', { name: strings['edit.save'] }));
    const outcome = () => d.querySelector('[data-outcome]')?.getAttribute('data-outcome');
    await waitFor(() => expect(outcome()).toBe('pending'));
    await userEvent.click(within(d).getAllByRole('button', { name: kit.check })[0]!); // reason: the footer and the form line both offer it
    await new Promise((r) => setTimeout(r, 200));
    expect(outcome()).toBe('pending');
    expect(d.querySelector('[data-outcome="done"]')).toBeNull();
  });

  const outcomeIn = (d: HTMLElement) => d.querySelector('[data-outcome]')?.getAttribute('data-outcome');
  const sendNew = async (name: string) => {
    const d = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await userEvent.type(within(d).getByRole('textbox', { name: strings['edit.name'] }), name);
    await userEvent.click(within(d).getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(outcomeIn(d)).toBe('pending'));
    return d;
  };

  it('Check again that finds no trace of an unknown create keeps it "may have gone through": nothing is unlocked to send it twice', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/demo?edit=new' });
    const d = await sendNew('nowhere-7');
    await userEvent.click(within(d).getAllByRole('button', { name: kit.check })[0]!); // reason: the footer and the form line both offer it
    await new Promise((r) => setTimeout(r, 200));
    expect(outcomeIn(d)).toBe('pending');
  });

  it('an unknown create outlives its drawer: reopened, it is still held with the name it sent', async () => {
    const { router } = await renderPage(page, { state: 'save-unknown', path: '/demo?edit=new' });
    await sendNew('nowhere-8');
    await act(async () => { router.history.push('/demo'); await router.load(); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { router.history.push('/demo?edit=new'); await router.load(); });
    const again = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await waitFor(() => expect(outcomeIn(again)).toBe('pending'));
    expect((within(again).getByRole('textbox', { name: strings['edit.name'] }) as HTMLInputElement).value).toBe('nowhere-8');
  });

  it('an unknown create outlives the page: leaving Demo and coming back, only its recovery is offered', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/demo?edit=new' });
    await sendNew('nowhere-9');
    // A fresh page (another page in between unmounts Demo): the attempt is kept outside it.
    await renderPage(page, { state: 'save-unknown', path: '/demo?edit=new' });
    const again = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await waitFor(() => expect(outcomeIn(again)).toBe('pending'));
    expect((within(again).getByRole('textbox', { name: strings['edit.name'] }) as HTMLInputElement).value).toBe('nowhere-9');
  });

  it('an unknown rename stays shown when a refresh leaves its item out of the list', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/demo?edit=item-01' });
    const d = await screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(d).getByRole('textbox', { name: strings['edit.name'] });
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed-1');
    await userEvent.click(within(d).getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(outcomeIn(d)).toBe('pending'));
    act(() => fixtureStore.set({ state: 'empty' }));
    await screen.findByText(strings['empty.title']);
    const still = screen.getByRole('dialog', { name: strings['edit.title'] });
    expect(outcomeIn(still)).toBe('pending');
  });
});
