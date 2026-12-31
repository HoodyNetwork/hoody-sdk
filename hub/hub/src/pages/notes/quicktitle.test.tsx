// New note > Title: the clock button inside the field's end names a quick note from the date and time.
import { describe, expect, it } from 'vitest';
import { formatDateTime } from '@kit';
import overlayWords from '@kit/overlays/strings.en.json';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const open = async () => userEvent.click((await screen.findAllByRole('button', { name: strings['action.new'] }, { timeout: 8000 }))[0] as HTMLElement);
const named = (ms: number) => strings['new.quickTitle'].replace('{{when}}', formatDateTime(ms));

describe('New note quick title', () => {
  it('the button fills the title with the date and time, replacing what was typed, and Create adds that note', async () => {
    await renderPage(page, {});
    await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    await open();
    const field = (await screen.findByLabelText(strings['new.field'])) as HTMLInputElement;
    await userEvent.type(field, 'draft');
    const before = Date.now();
    await userEvent.click(screen.getByRole('button', { name: strings['new.quickTitleName'] }));
    const after = Date.now();
    expect([named(before), named(after)]).toContain(field.value);
    expect(field.value).not.toContain('draft');
    await userEvent.click(screen.getByRole('button', { name: strings['new.create'] }));
    // Created: the dialog goes (the page opens the note; create.opens.test.tsx).
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 8000 });
  });

  // A phone shows no tip on the clock, so the field itself says that it replaces what is typed.
  it('the field says on the page that the clock replaces the title', async () => {
    await renderPage(page, {});
    await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    await open();
    expect(await screen.findByLabelText(strings['new.field'])).toHaveAccessibleDescription(strings['new.clockHelp']);
    expect(screen.getByText(strings['new.clockHelp'])).toBeVisible();
  });

  it('Cancel asks for a typed title, not for the clock\'s own name', async () => {
    await renderPage(page, {});
    await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    await open();
    await userEvent.type(await screen.findByLabelText(strings['new.field']), 'Trip to Lyon');
    await userEvent.click(screen.getByRole('button', { name: overlayWords.cancel }));
    expect(screen.getByText(overlayWords.discardAsk)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: overlayWords.keepEditing }));
    expect(screen.getByLabelText(strings['new.field'])).toHaveValue('Trip to Lyon');
    await userEvent.click(screen.getByRole('button', { name: strings['new.quickTitleName'] }));
    await userEvent.click(screen.getByRole('button', { name: overlayWords.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('without a title Create waits and says why; the clock\'s title lets it go', async () => {
    await renderPage(page, {});
    await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    await open();
    const create = await screen.findByRole('button', { name: strings['new.create'] });
    expect(create).toHaveAttribute('aria-disabled', 'true');
    expect(within(screen.getByRole('dialog')).getAllByText(strings['err.empty']).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: strings['new.quickTitleName'] }));
    await waitFor(() => expect(create).not.toHaveAttribute('aria-disabled', 'true'));
    expect(within(screen.getByRole('dialog')).queryByText(strings['err.empty'])).toBeNull();
  });

  it('while a send is out, the button cannot change the title', async () => {
    // A slow answer: the field stays on screen, disabled, while the create is out.
    await renderPage(page, { latency: 'slow', path: '/notes?all=1' });
    await screen.findByText('Weekly plan', {}, { timeout: 15000 }); // the computer's place for a new note is read
    await open();
    await userEvent.type(await screen.findByLabelText(strings['new.field'], {}, { timeout: 15000 }), 'Q4 plan');
    expect(screen.getByRole('button', { name: strings['new.quickTitleName'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['new.create'] }));
    expect(screen.getByLabelText(strings['new.field'])).toBeDisabled();
    expect(screen.queryByRole('button', { name: strings['new.quickTitleName'] })).toBeNull();
  });

  it('a held create shows its name and no field, and no quick-title button', async () => {
    await renderPage(page, { state: 'createPending' });
    await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    await open();
    await userEvent.type(await screen.findByLabelText(strings['new.field']), 'Q4 plan');
    await userEvent.click(screen.getByRole('button', { name: strings['new.create'] }));
    await screen.findByRole('button', { name: 'Check again' }, { timeout: 8000 });
    expect(screen.queryByRole('button', { name: strings['new.quickTitleName'] })).toBeNull();
  });
});
