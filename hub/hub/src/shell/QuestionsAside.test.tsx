// The part a page offers for the end of every open "Questions" row: drawn only while the row is open, told which page and
// computer the person is on, and left out when no served page offers one, when the Hub is framed, or when its code does
// not arrive. The shell reads it from the manifest (it never imports a page).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { type ReactElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Faq } from '@kit/layouts/Faq';
import { installLanguage, localized } from '@kit/lang';
import { definePage, type PageManifest, type QuestionsAsideProps } from '@kit/page';
import filesPage from '../pages/files/page';
import { ShellDataProvider, type ShellData } from './context';
import { PagesProvider } from './pageLinks';
import { QuestionsAsideProvider } from './QuestionsAside';

const framed = vi.hoisted(() => ({ on: false }));
vi.mock('@core/session', async (original) => ({ ...(await original<object>()), isFramed: () => framed.on }));

afterEach(() => {
  framed.on = false;
  installLanguage('en', null, []);
  cleanup();
});

const Part = (p: QuestionsAsideProps): ReactElement => <button type="button" onClick={p.onOpen}>{`Ask from ${p.pageId}, ${p.page}, ${p.pageEnglish}, ${p.computer ?? 'none'}`}</button>;
function Form({ page, computer, onClose }: Omit<QuestionsAsideProps, 'onOpen'> & { onClose: () => void }): ReactElement {
  const [text, setText] = useState('');
  return <form aria-label={`${page}, ${computer ?? 'none'}`}><input value={text} onChange={(e) => setText(e.target.value)} /><button type="button" onClick={onClose}>Close</button></form>;
}
const manifest = (id: string, title: string, more: Partial<PageManifest> = {}): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'table', load: async () => ({ default: () => null }), status: 'ready', sensitive: false, strings: { title }, ...more } as never);
const offers = (load = async () => ({ default: Part, Form })) => manifest('help', 'Help', { sensitive: true, questionsAside: { load } });
const ATLAS = { id: 'a'.repeat(24), name: 'atlas' }, NOVA = { id: 'b'.repeat(24), name: 'nova' };
const shell: ShellData = { realms: [], realmId: 'all', computers: [ATLAS, NOVA], computerId: ATLAS.id };

let redraw!: () => void;
let router!: { navigate: (to: { href: string }) => Promise<void> };
/** A page that can draw its questions anew in another place, as Files does when a phone is turned. */
function Page(): ReactElement {
  const [n, setN] = useState(0);
  redraw = () => setN((k) => k + 1);
  return <Faq key={n} faq={{ items: [{ id: 'one', q: 'One?', a: 'Yes.' }] }} />;
}
async function draw(pages: readonly PageManifest[], data: ShellData = shell, at = '/files/deep?x=1') {
  const root = createRootRoute({
    component: () => (
      <ShellDataProvider value={data}>
        <QuestionsAsideProvider pages={pages}>
          <PagesProvider pages={pages}>
            <Page />
          </PagesProvider>
        </QuestionsAsideProvider>
      </ShellDataProvider>
    ),
  });
  const made = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: [at] }) });
  router = made as never;
  await act(async () => { render(<RouterProvider router={made as never} />); });
  return screen.findByRole('button', { name: 'Questions' });
}
const press = (el: HTMLElement) => act(async () => { el.click(); await new Promise((r) => setTimeout(r, 20)); });

describe('the end of the open Questions row', () => {
  const files = manifest('files', 'Files');

  it('is empty while the row is closed, and its code is not asked for', async () => {
    const load = vi.fn(async () => ({ default: Part, Form }));
    const row = await draw([files, offers(load)]);
    expect(load).not.toHaveBeenCalled();
    await press(row);
    expect(await screen.findByRole('button', { name: 'Ask from files, Files, Files, atlas' })).toBeInTheDocument();
    await press(row);
    expect(screen.queryByRole('button', { name: /Ask from/ })).toBeNull();
  });
  it('does not fold the row when it is pressed', async () => {
    const row = await draw([files, offers()]);
    await press(row);
    await press(await screen.findByRole('button', { name: /Ask from/ }));
    expect(row).toHaveAttribute('aria-expanded', 'true');
  });
  it('keeps the open form and its text when the page draws its questions anew; a move to another page ends it', async () => {
    await press(await draw([files, offers()]));
    await press(await screen.findByRole('button', { name: /Ask from/ }));
    const form = await screen.findByRole('form', { name: 'Files, atlas' });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Half a message' } });
    await act(async () => { redraw(); });
    expect(screen.queryByRole('button', { name: /Ask from/ })).toBeNull();
    expect(screen.getByRole('form', { name: 'Files, atlas' })).toBe(form);
    expect(screen.getByRole('textbox')).toHaveValue('Half a message');
    await act(async () => { await router.navigate({ href: '/files/deep?x=2' }); });
    expect(screen.getByRole('textbox')).toHaveValue('Half a message');
    await act(async () => { await router.navigate({ href: '/help' }); });
    expect(screen.queryByRole('form')).toBeNull();
  });
  it.each([
    ['?x=1', 'atlas'],
    [`?a=nova.${'b'.repeat(4)}`, 'nova'],
    [`?a=nova.${'b'.repeat(4)}&b=nova.${'b'.repeat(4)}`, 'nova'],
    [`?a=atlas.${'a'.repeat(4)}&b=nova.${'b'.repeat(4)}`, 'none'],
    ['?a=gone.1234', 'none'],
  ])('names the computer the page shows, and none when two are open or it is not known (%s)', async (search, computer) => {
    await press(await draw([manifest('files', 'Files', { computerParams: ['a', 'b'] }), offers()], shell, `/files${search}`));
    expect(await screen.findByRole('button', { name: `Ask from files, Files, Files, ${computer}` })).toBeInTheDocument();
  });
  // Two computers of one name whose ids end alike have one handle. The address then names the one it shows by its id too.
  const TWIN = { id: `${'c'.repeat(20)}bbbb`, name: 'nova' };
  it.each([
    ['the id of the listed one', `?a=nova.bbbb&acid=${NOVA.id}`, [ATLAS, NOVA], 'nova'],
    ['the id of the other one, not listed', `?a=nova.bbbb&acid=${TWIN.id}`, [ATLAS, NOVA], 'none'],
    ['the id of one of the two', `?a=nova.bbbb&acid=${TWIN.id}`, [ATLAS, NOVA, { ...TWIN, name: 'nova two' }], 'nova two'],
    ['one id for each of two panes', `?a=nova.bbbb&acid=${TWIN.id}&b=nova.bbbb&bcid=${NOVA.id}`, [ATLAS, NOVA, TWIN], 'none'],
    ['an id without its handle', `?acid=${NOVA.id}`, [ATLAS, NOVA], 'atlas'],
  ])('an id in the address goes before the handle beside it: %s', async (_what, search, computers, computer) => {
    const computerParams = [{ handle: 'a', id: 'acid' }, { handle: 'b', id: 'bcid' }];
    await press(await draw([manifest('files', 'Files', { computerParams }), offers()], { ...shell, computers }, `/files${search}`));
    expect(await screen.findByRole('button', { name: `Ask from files, Files, Files, ${computer}` })).toBeInTheDocument();
  });
  it('the Files page names its panes by handle and id', () => {
    expect(filesPage.computerParams).toEqual([{ handle: 'a', id: 'acid' }, { handle: 'b', id: 'bcid' }, { handle: 'computer', id: 'cid' }]);
  });
  it('names no computer when none is chosen', async () => {
    await press(await draw([files, offers()], { ...shell, computerId: undefined }));
    expect(await screen.findByRole('button', { name: 'Ask from files, Files, Files, none' })).toBeInTheDocument();
  });
  it('names the page in the Hub language and in English', async () => {
    installLanguage('de', { 'pages/files/strings.en.json': { title: 'Dateien' } }, ['en', 'de']);
    const strings = localized('pages/files/strings.en.json', { title: 'Files' });
    await press(await draw([manifest('files', 'Files', { strings }), offers()]));
    expect(await screen.findByRole('button', { name: 'Ask from files, Dateien, Files, atlas' })).toBeInTheDocument();
  });
  it.each(['no page offers one', 'a framed Hub', 'its code does not arrive'])('stays empty: %s', async (why) => {
    framed.on = why === 'a framed Hub';
    const lost = async () => { throw new TypeError('Failed to fetch dynamically imported module'); };
    const pages = why === 'no page offers one' ? [files] : why === 'a framed Hub' ? [files, offers()] : [files, offers(lost as never)];
    const row = await draw(pages);
    await press(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    // At the foot of the open panel stands the way to the agent alone.
    const foot = document.querySelector('[data-questions-team]');
    expect(foot).not.toBeNull();
    expect([...foot!.children].map((el) => el.textContent)).toEqual(['Ask your agent']);
    expect(screen.queryByRole('button', { name: /Ask from/ })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    // The questions are whole without it.
    await press(screen.getByRole('button', { name: 'One?' }));
    expect(screen.getByText('Yes.')).toBeInTheDocument();
  });
  it('a manifest whose part cannot be loaded is refused at once', () => {
    expect(() => manifest('help', 'Help', { questionsAside: {} as never })).toThrow(/bad questionsAside/);
  });
});
