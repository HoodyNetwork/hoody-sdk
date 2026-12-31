// By server, List: a server is the line over its computers, and that line keeps its words at every width. They were columns
// once, and a narrow window dropped them one by one: a paying customer saw where the server is, but not until when it is paid.
import { renderPage, screen, userEvent } from '@app/testing';
import { afterEach, describe, expect, it } from 'vitest';
import page from './page';

const T = { timeout: 20000 };
const real = window.innerWidth;
afterEach(() => { window.innerWidth = real; });

describe('By server, List: the line of a server', () => {
  it.each([1440, 1000, 780])('%i px: the place, the size and the renewal stand together', async (width) => {
    window.innerWidth = width;
    await renderPage(page, { state: 'paidHeld', path: '/computers/servers' });
    await userEvent.click(await screen.findByRole('radio', { name: 'List' }, T));
    expect(await screen.findByRole('table', undefined, T)).toBeInTheDocument();
    const line = (await screen.findByText(/^Renews /, undefined, T)).closest('tr') as HTMLElement;
    for (const words of ['Swift Otter', 'Singapore', '16 dedicated cores', '64 GB RAM']) expect(line).toHaveTextContent(words);
  }, 60000);
});
