// Vitest: the Running tab's blocks follow the theme's arrangement. FULL (no
// theme) draws the questions, the program's body (its ports among it) and its footer actions; a theme that leaves one out gets
// none of it, while what may have gone through, the problem line and the dialogs are not blocks and always draw.
import { afterEach, describe, expect, it } from 'vitest';
import { arrangementTestSeam } from '@kit';
import kitStrings from '@kit/strings.en.json';
import { renderPage, screen, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const item = (b: string) => ({ block: b, size: 'default', params: 'default' });
const arr = (slots: Record<string, string[]>, nested: Record<string, unknown> = {}) => ({
  variant: 'default', detail: 'default', columns: 'default', density: 'default',
  slots: Object.fromEntries(Object.entries(slots).map(([s, ids]) => [s, ids.map(item)])), nested,
});
const detail = (main: string[], footer: string[]) =>
  arr({ header: ['programs.program-header'], banner: ['programs.program-problem'], notice: ['programs.program-wait'], tabs: [], main, aside: [], footer, faq: [] });
const running = (o: { faq?: string[]; footer?: string[]; main?: string[] }) => ({
  programs: {
    view: 'default',
    views: {
      running: { main: arr({ header: ['programs.header'], banner: [], list: ['programs.running-list'], detailFooter: o.footer ?? ['programs.program-footer'], faq: o.faq ?? ['programs.faq'] }, { detail: detail(o.main ?? ['programs.program-main'], ['programs.program-actions']) }) },
      apps: 'default',
      ports: 'default',
    },
  },
});
const pane = () => screen.findByRole('region', { name: 'Details' }, { timeout: 8000 });

afterEach(() => arrangementTestSeam.set(null));

describe('programs: the theme arrangement (T-A)', () => {
  it('FULL: the Running tab has its questions; an open program its body and its footer actions', async () => {
    await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1' });
    const p = await pane();
    expect(await within(p).findByRole('list', { name: 'Ports of web' }, { timeout: 8000 })).toBeInTheDocument();
    expect(within(p).getByRole('button', { name: new RegExp(`^${strings['action.stop']}`) })).toBeInTheDocument();
  }, 30000);

  it('a theme that leaves out the questions: none on the Running tab, the list stays', async () => {
    arrangementTestSeam.set(running({ faq: [] }));
    await renderPage(page, { state: 'many' });
    expect(await screen.findByRole('table', { name: strings.title }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: kitStrings['faq.title'] })).toBeNull();
  }, 30000);

  it('a theme that leaves out the program body and the pane footer: neither draws, the header and its menu stay', async () => {
    arrangementTestSeam.set(running({ main: [], footer: [] }));
    await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1' });
    const p = await pane();
    expect(await within(p).findByRole('heading', { name: 'web' }, { timeout: 8000 })).toBeInTheDocument();
    expect(within(p).queryByRole('list', { name: 'Ports of web' })).toBeNull();
    expect(within(p).queryByRole('button', { name: new RegExp(`^${strings['action.stop']}`) })).toBeNull();
  }, 30000);
});
