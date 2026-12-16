// Vitest: a read that failed on the Bots page keeps its rejection (the Details fold, "Copy details for support"), and an
// open Bot's pane is the one region with a primary: the page header's New Bot steps aside while it is open.
import { renderPage, screen, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

describe('the Bots list that could not be read', () => {
  it('shows the rejection\'s details', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByRole('button', { name: /Details/ })).toBeInTheDocument();
  });
});

describe('New Bot in the page header', () => {
  it('is there with no Bot open', async () => {
    await renderPage(page);
    expect(await screen.findByRole('button', { name: strings['action.new'] })).toBeInTheDocument();
  });

  it('steps aside while a Bot\'s pane is open', async () => {
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    await screen.findByRole('tab', { name: strings['tab.activity'] });
    expect(screen.queryByRole('button', { name: strings['action.new'] })).toBeNull();
  });
});

describe('a Bot conversation that could not be read', () => {
  it('keeps the rejection: the error state offers Details', async () => {
    await renderPage(page, { state: 'logError', path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    const title = await screen.findByText(strings['activity.error'], {}, { timeout: 10000 });
    // The log's own error state (the title's block), not another one on the page.
    let box: HTMLElement | null = title.parentElement;
    while (box && !within(box).queryByRole('button', { name: /Try again|Retry/ })) box = box.parentElement;
    expect(box, 'the error state with its retry').not.toBeNull();
    expect(within(box!).getByRole('button', { name: /Details/ })).toBeInTheDocument();
  });
});
