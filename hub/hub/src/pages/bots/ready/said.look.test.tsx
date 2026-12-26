// The places that show the catalogue's texts, drawn with the German words: the list of the ready-made Bots and its panel, the
// page of one, its Details, the first ones on the Bots page of a person without any, and the job of a Bot the person has.
import { act, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import { localSetting } from '@core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import page from '../page';
import strings from '../strings.en.json';
import de from './Bots.strings.de.json';

/** The job the sample's Bot Chief has. Here it is the one Page Watch comes with, so that Chief is a Bot added from it. */
const CHIEFS_JOB = 'Runs the team day: triage, approvals and summaries';

// The build lays the language over the English table (vite.config.mts hubLanguages); here it stands in its place.
vi.mock('./Bots.strings.en.json', async () => ({ default: (await import('./Bots.strings.de.json')).default }));
vi.mock('./catalogue.gen.json', async (original) => {
  const { default: real } = await original<{ default: { templates: { slug: string; role: string }[] } }>();
  return { default: { ...real, templates: real.templates.map((one) => (one.slug === 'page-watch' ? { ...one, role: CHIEFS_JOB } : one)) } };
});

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready')]);
}, 60_000);
afterEach(() => { vi.unstubAllGlobals(); void localSetting('hub.v3.table.present.bots').set(null); });

describe('the ready-made Bots', () => {
  it('a row has the German line, and the panel the whole German message', async () => {
    await renderPage(page, { path: '/bots/ready?bot=hoody%2Fsite-guard' });
    expect(await screen.findByText(de['site-guard.line'], undefined, { timeout: 5000 })).toBeVisible();
    const panel = within(screen.getByRole('region', { name: 'Details' }));
    expect(panel.getByRole('heading', { name: 'Site Guard' })).toBeVisible();
    // The other Bots' messages lie hidden under it, for its height: they are nobody's to read.
    expect(panel.getByRole('listitem')).toHaveTextContent(de['site-guard.example'].replaceAll('\n', ' '));
  });
  it('the page of one has its line, its whole message, what it is told not to do and its job in German', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/site-guard' });
    await screen.findByRole('heading', { level: 1, name: 'Site Guard' });
    expect(screen.getByText(de['site-guard.line'])).toBeVisible();
    expect(screen.getByText((_, at) => at?.textContent === de['site-guard.example'])).toBeVisible();
    expect(screen.getByText(de['not.send'])).toBeVisible();
    expect(screen.getByText((_, at) => at?.children.length === 0 && at.textContent.includes(de['site-guard.role']))).toBeVisible();
  });
  it('what it asks before stands in German inside the page’s sentence', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/server-caretaker' });
    expect(await screen.findByText(`Asks you first: ${de['before.repair']}`)).toBeVisible();
  });
  it('the first ones are offered in German to a person without a Bot', async () => {
    await renderPage(page, { path: '/bots', state: 'empty' });
    expect(await screen.findByText(de['site-guard.line'], undefined, { timeout: 5000 })).toBeVisible();
  });
});

describe('a Bot the person added', () => {
  const chief = async () => within(await screen.findByRole('table', { name: strings.title })).findByRole('row', { name: /Chief/ });
  it('its card says its job in German; the job a person wrote stays as written', async () => {
    await renderPage(page, { path: '/bots' });
    expect(within(await chief()).getByText(de['page-watch.role'])).toBeVisible();
    expect(screen.getByText('Answers questions about the shop and drafts replies')).toBeVisible();
    expect(screen.queryByText(CHIEFS_JOB)).toBeNull();
  });
  it('so does its row, where a phone draws the list', async () => {
    // A table draws rows of lines where its columns do not fit; jsdom lays nothing out, so the width is told to it.
    const seen: { tell: ResizeObserverCallback; at: Element }[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly tell: ResizeObserverCallback) {}
      observe(at: Element) { seen.push({ tell: this.tell, at }); }
      unobserve() {}
      disconnect() {}
    });
    await renderPage(page, { path: '/bots' });
    await chief();
    await act(async () => void localSetting('hub.v3.table.present.bots').set('list'));
    await waitFor(async () => expect((await chief()).querySelector('[class*="teamCard"]')).toBeNull());
    expect(await chief()).not.toHaveTextContent(de['page-watch.role']);
    await act(async () => { for (const { tell, at } of seen) tell([{ target: at, contentRect: { width: 390 } } as unknown as ResizeObserverEntry], {} as ResizeObserver); });
    await waitFor(async () => expect(await chief()).toHaveTextContent(de['page-watch.role']));
    expect((await chief()).querySelector('[class*="teamCard"]')).toBeNull();
  });
  it('is found by a word of its German job, and by one of the original', async () => {
    await renderPage(page, { path: '/bots' });
    await chief();
    for (const word of ['öffentlichen', 'triage']) {
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: word } });
      await waitFor(() => expect(screen.queryByText('Answers questions about the shop and drafts replies')).toBeNull(), { timeout: 5000 });
      expect(await chief()).toBeVisible();
    }
  });
});
