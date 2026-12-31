// While the first read of the list is out, the page keeps its head (title, what it is reading) and the line that runs
// something; only the list's place shows loading lines.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

describe('programs while the first read is out', () => {
  it('keeps the head and the line that runs something; the loading lines stand in the list only', async () => {
    await renderPage(page, { state: 'loading' });
    const title = await screen.findByRole('heading', { level: 1, name: strings.title });
    expect(await screen.findByText('Reading programs on atlas…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    const waiting = document.querySelector('[data-skeleton], [aria-busy="true"]');
    expect(waiting).not.toBeNull();
    expect(title.closest('header')?.querySelector('[data-skeleton], [aria-busy="true"]') ?? null).toBeNull();
  });
});
