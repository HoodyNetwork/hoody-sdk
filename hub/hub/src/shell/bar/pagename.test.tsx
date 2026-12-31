// The last word of the bar's path: what is open, only while its own title is scrolled out of sight. It is that title (a note, a chat),
// on a computer's page the open part, because the path has the computer's name already. A press brings the title back.
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage } from '@app/testing';
import { definePage } from '@kit/page';
import areas from '../areas.strings.en.json';
import { Bar } from './Bar';
import strings from './strings.en.json';

const LONG = 'What we agreed on for the second release, with every open question and who answers it by when';
let title = 'Release plan', bottom = 200;
const back = vi.fn();
const Page = () => <><Bar onOpenPalette={() => {}} onOpenShortcuts={() => {}} /><main><h1>{title}</h1></main></>;
const page = (id: string) => definePage({ id, path: `/${id}`, title: 'title', layout: 'custom', load: async () => ({ default: Page }), status: 'ready', sensitive: false, strings: { title: 'The page itself' } });
vi.mock('../pageLinks', async (load) => ({ ...(await load<object>()), useServedPages: () => ['notes', 'computers'].map(page) }));

const nameOf = (name: string) => strings['path.top'].replace('{{name}}', name);
async function scrollTo(b: number) {
  bottom = b;
  await act(async () => { document.dispatchEvent(new Event('scroll')); await new Promise((r) => requestAnimationFrame(() => r(null))); });
}

beforeEach(() => {
  title = 'Release plan';
  bottom = 200;
  back.mockReset();
  HTMLElement.prototype.scrollIntoView = back;
  const rect = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.tagName === 'H1') return new DOMRect(0, bottom - 40, 300, 40);
    if (this.tagName === 'HEADER') return new DOMRect(0, 0, 1400, 60);
    return rect.call(this);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("the open thing's title in the path of the bar", () => {
  it('comes when the title is out of sight, goes when it is back, and a press leads up to it', async () => {
    await renderPage(page('notes'), { path: '/notes' });
    await screen.findByRole('heading', { name: 'Release plan' });
    await scrollTo(200);
    expect(screen.queryByRole('button', { name: nameOf('Release plan') })).toBeNull();
    await scrollTo(-10);
    const word = await screen.findByRole('button', { name: nameOf('Release plan') });
    expect(word).toHaveTextContent('Release plan');
    await userEvent.click(word);
    expect(back).toHaveBeenCalledTimes(1);
    await scrollTo(200);
    await waitFor(() => expect(screen.queryByRole('button', { name: nameOf('Release plan') })).toBeNull());
  });

  it('a long title is whole for a screen reader and cut on the screen', async () => {
    title = LONG;
    await renderPage(page('notes'), { path: '/notes' });
    await screen.findByRole('heading', { name: LONG });
    await scrollTo(-10);
    const word = await screen.findByRole('button', { name: nameOf(LONG) });
    expect(word.querySelector('bdi')).toHaveTextContent(LONG);
    const css = readFileSync(join(__dirname, 'bar.module.css'), 'utf8');
    expect(/\.pageName > bdi \{([^}]*)\}/.exec(css)?.[1]).toMatch(/max-inline-size:[\s\S]*text-overflow: ellipsis/);
  });

  it("on a computer's page it is the open part, and nothing on its first page", async () => {
    title = 'atlas';
    await renderPage(page('computers'), { path: '/computers?sel=atlas&tab=access' });
    await screen.findByRole('heading', { name: 'atlas' });
    await scrollTo(-10);
    expect(await screen.findByRole('button', { name: nameOf(areas.accessOf) })).toBeInTheDocument();
    cleanup();
    await renderPage(page('computers'), { path: '/computers?sel=atlas' });
    await screen.findByRole('heading', { name: 'atlas' });
    await scrollTo(-10);
    expect(screen.queryByRole('button', { name: nameOf('atlas') })).toBeNull();
  });
});
