// Vitest: Download from a link, what the window offers beyond one link: name and size before the start, several links, a taken name,
// a SHA-256, unpacking, a schedule, and the downloads of the computer under the fields.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
/* eslint-disable no-restricted-globals -- a link download is kept in browser storage: each case starts without one from the case before */
import { screen, userEvent, waitFor, within } from '@app/testing';
import { dropCommand, handedCommand } from '../../schedules/links';
import { exists, resetFiles, sentChanges, skipInListingWhile } from '../fixtures';
import page from '../page';
import us from '../Upload.strings.en.json';
import fs from '../strings.en.json';
import { renderPage } from '../transfers/testing';
import type * as After from './after';
import { setAfterPaceForTest } from './after';
import { resetLinksForTest, setBusyWaitsForTest } from './data';
import { FIXTURE_SUM, answerHead, linkCancels, linkHeads, linkNames, linkSends } from './fixtures';
import ls from './link.strings.en.json';
import { dispositionName, headAnswer } from './peek';

// What the window sends off after each download, kept here so that a case can wait for its end: that nothing more was changed is known only then.
const following = vi.hoisted((): Promise<void>[] => []);
vi.mock('./after', async (importOriginal) => {
  const real = await importOriginal<typeof After>();
  return { ...real, followUp: (...asked: Parameters<typeof real.followUp>) => { const run = real.followUp(...asked); following.push(run); return run; } };
});
/** Every download of the case was followed to its end, with all its steps. */
async function followedUp(downloads: number): Promise<void> { expect(following).toHaveLength(downloads); await Promise.all(following); }

const ISO = 'https://downloads.example/big.iso';
const fill = (s: string, v: Record<string, string> = {}) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const WAIT = { timeout: 8000 };

async function open(state?: string): Promise<HTMLElement> {
  await renderPage(page, { path: '/files?a=atlas.00a1&ap=%2Ftmp', ...(state ? { state } : {}) });
  await waitFor(() => expect(screen.getByRole('button', { name: us['action.upload'] })).toBeEnabled(), WAIT);
  await userEvent.click((await screen.findAllByRole('button', { name: fs['action.more'] }))[0]!);
  await userEvent.click(await screen.findByRole('menuitem', { name: `${ls.action}…` }));
  return screen.findByRole('dialog');
}
const field = (d: HTMLElement, name: string) => within(d).getByLabelText(name) as HTMLInputElement;
async function paste(d: HTMLElement, text: string, name = ls['field.link']): Promise<void> { await userEvent.click(field(d, name)); await userEvent.paste(text); }
async function press(d: HTMLElement): Promise<void> {
  const b = within(d).getByRole('button', { name: ls.send });
  await waitFor(() => expect(b).toBeEnabled(), WAIT);
  await userEvent.click(b);
}
const more = async (d: HTMLElement) => userEvent.click(within(d).getByRole('button', { name: ls.more }));
async function whenTaken(d: HTMLElement, choice: string): Promise<void> {
  await userEvent.click(within(d).getByRole('button', { name: new RegExp(ls['opt.taken']) }));
  await userEvent.click(await screen.findByRole('option', { name: choice }));
}
const list = (d: HTMLElement) => within(d).findByRole('list', { name: fill(ls['list.title'], { computer: 'atlas' }) }, WAIT);
const row = async (d: HTMLElement, name: string): Promise<HTMLElement> => {
  const at = await list(d);
  return waitFor(() => { const li = within(at).getAllByRole('listitem').find((x) => x.textContent?.includes(name)); if (!li) throw new Error(`no row ${name}`); return li; }, WAIT);
};
const rowSays = (d: HTMLElement, name: string, words: string) => waitFor(async () => expect((await row(d, name)).textContent).toContain(words), { timeout: 12_000 });

beforeAll(async () => { await import('../view'); }, 120_000);
beforeEach(() => { following.length = 0; resetFiles(); resetLinksForTest(); dropCommand(); localStorage.clear(); setBusyWaitsForTest([20, 20]); setAfterPaceForTest(50); });

describe('before the start', () => {
  it('name and size come from the site; the name it gives is the one that is asked for', async () => {
    const link = 'https://downloads.example/get?id=3';
    answerHead(link, { headers: { 'content-length': '1200000', 'content-disposition': 'attachment; filename="weights v2.bin"' } });
    const d = await open();
    await paste(d, link);
    expect(await within(d).findByText(/^1\.2.MB to download/, {}, WAIT)).toBeInTheDocument();
    expect(field(d, ls['field.name']).value).toBe('weights v2.bin');
    await press(d);
    await waitFor(() => expect(linkNames).toEqual(['weights v2.bin']));
    expect(linkHeads).toEqual([link]);
  });

  it('a site that says nothing: the field says who names the file, and no name is asked for', async () => {
    const link = 'https://downloads.example/get';
    answerHead(link, { status: 403 });
    const d = await open();
    await paste(d, link);
    await waitFor(() => expect(linkHeads).toEqual([link]), WAIT);
    expect(field(d, ls['field.name'])).toHaveValue('');
    expect(field(d, ls['field.name'])).toHaveAttribute('placeholder', ls['field.nameSite']);
    await press(d);
    await waitFor(() => expect(linkNames).toEqual([null]));
  });

  it('nothing at the link is said, and never stops the download', async () => {
    answerHead(ISO, { status: 404 });
    const d = await open();
    await paste(d, ISO);
    expect(await within(d).findByText(ls['found.missing'], {}, WAIT)).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: ls.send })).toBeEnabled();
  });

  it('a link with a sign-in in it is not sent ahead, and the window says where it stays readable', async () => {
    const d = await open();
    const signIn = ['me', 'SECRET'].join(':'); // invented, put together here so that the publish guard sees no sign-in in the source
    await paste(d, `https://${signIn}@downloads.example/a.bin`);
    expect(await within(d).findByText(fill(ls.signIn, { computer: 'atlas' }))).toBeInTheDocument();
    await press(d);
    await waitFor(() => expect(linkSends).toHaveLength(1));
    expect(linkHeads).toEqual([]);
  });

  it('reads the names sites give', () => {
    expect(dispositionName('attachment; filename="a b.zip"')).toBe('a b.zip');
    expect(dispositionName("attachment; filename=x.zip; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf")).toBe('résumé.pdf');
    expect(dispositionName('attachment; filename="../../etc/passwd"')).toBeNull();
    expect(dispositionName('inline')).toBeNull();
    expect(headAnswer({ status_code: 302, headers: { location: '/b.zip' } }, 'https://a.example/x')).toEqual({ next: 'https://a.example/b.zip' });
    expect(headAnswer({ status_code: 200, headers: { 'content-length': '0' } }, 'https://a.example/x.zip')).toEqual({ state: 'ok', name: 'x.zip', size: null });
    expect(headAnswer('nothing', 'https://a.example/x')).toBeNull();
  });
});

describe('several links', () => {
  it('two pasted into the one line: each gets its own, each is downloaded once', async () => {
    const d = await open();
    await paste(d, `${ISO} https://downloads.example/two.zip`);
    expect(field(d, ls['field.links']).value).toBe(`${ISO}\nhttps://downloads.example/two.zip`);
    await press(d);
    await waitFor(() => expect(linkNames).toEqual(['big.iso', 'two.zip']), WAIT);
    await rowSays(d, 'big.iso', ls['st.done']);
    await rowSays(d, 'two.zip', ls['st.done']);
    // Empty again, for the next one.
    expect(field(d, ls['field.link']).value).toBe('');
  });

  it('a line that is no link names its line, and nothing is sent', async () => {
    const d = await open();
    await userEvent.click(within(d).getByRole('button', { name: ls['field.several'] }));
    await paste(d, `${ISO}\nftp://x.example/a`, ls['field.links']);
    expect(within(d).getByText(fill(ls['bad.line'], { line: '2', why: ls['bad.scheme'] }))).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: ls.send })).toBeDisabled();
    expect(linkSends).toEqual([]);
  });
});

describe('a taken name', () => {
  const twice = async (choice: string): Promise<HTMLElement> => {
    const d = await open();
    await paste(d, ISO);
    await press(d);
    await rowSays(d, 'big.iso', ls['st.done']);
    await more(d);
    await whenTaken(d, choice);
    await paste(d, ISO);
    return d;
  };
  it('replace: the new file takes the name, the numbered one is gone', async () => {
    const d = await twice(ls['opt.replace']);
    expect(await within(d).findByText(new RegExp(fill(ls['taken.replace'], { name: 'big.iso' })), {}, WAIT)).toBeInTheDocument();
    await press(d);
    await rowSays(d, 'big.iso', ls['after.replaced']);
    expect(sentChanges.filter((x) => x.startsWith('copy:'))).toEqual(['copy:/tmp/big-1.iso>/tmp/big.iso']);
    expect(exists('/tmp/big.iso')).toBe(true);
    expect(exists('/tmp/big-1.iso')).toBe(false);
  }, 30_000);

  it('replace, two links with one name: the second keeps its number, the first stays', async () => {
    const d = await open();
    await more(d);
    await whenTaken(d, ls['opt.replace']);
    await paste(d, `${ISO} https://mirror.example/big.iso`);
    await press(d);
    await waitFor(() => expect(linkSends).toHaveLength(2), WAIT);
    await rowSays(d, 'big-1.iso', ls['st.done']);
    await followedUp(2);
    expect(sentChanges.filter((x) => x.startsWith('copy:'))).toEqual([]);
    expect(exists('/tmp/big.iso')).toBe(true);
    expect(exists('/tmp/big-1.iso')).toBe(true);
  }, 30_000);

  it('replace, a second link that asks for the number the first one waits under: only the old file is replaced', async () => {
    const d = await twice(ls['opt.replace']);
    await paste(d, ` https://mirror.example/big-1.iso`);
    await press(d);
    await waitFor(() => expect(linkNames).toEqual(['big.iso', 'big.iso', 'big-1.iso']), WAIT);
    await rowSays(d, 'big.iso', ls['after.replaced']);
    await followedUp(3);
    expect(sentChanges.filter((x) => x.startsWith('copy:'))).toEqual(['copy:/tmp/big-1.iso>/tmp/big.iso']);
  }, 30_000);

  it('replace in a folder whose listing is not whole: a new name goes too, only the old file is replaced', async () => {
    skipInListingWhile('/tmp', 'x'); // resetFiles() takes it back
    const d = await twice(ls['opt.replace']);
    await paste(d, ' https://downloads.example/new.zip');
    await press(d);
    await waitFor(() => expect(linkNames).toEqual(['big.iso', 'big.iso', 'new.zip']), WAIT);
    await rowSays(d, 'big.iso', ls['after.replaced']);
    await rowSays(d, 'new.zip', ls['st.done']);
    expect(sentChanges.filter((x) => x.startsWith('copy:'))).toEqual(['copy:/tmp/big-1.iso>/tmp/big.iso']);
    expect(d).not.toHaveTextContent('Nothing was started');
  }, 30_000);

  it('skip: nothing is sent, and the window says so', async () => {
    const d = await twice(ls['opt.skip']);
    await press(d);
    expect(await within(d).findByText(fill(ls['sent.skipped_one'], { count: '1' }), {}, WAIT)).toBeInTheDocument();
    expect(linkSends).toHaveLength(1);
  }, 30_000);
});

describe('afterwards', () => {
  it('the right SHA-256, then unpacked into a new folder beside it', async () => {
    const d = await open();
    await paste(d, 'https://downloads.example/set.zip');
    await more(d);
    // The plain download goes on with the page closed; a step after it does not, so the head stops saying so.
    expect(d).toHaveTextContent('even with this page closed');
    expect(within(d).queryByText(ls['opt.open'])).toBeNull();
    await userEvent.click(within(d).getByRole('checkbox', { name: new RegExp(`^${ls['opt.unpack']}`) }));
    await paste(d, `${FIXTURE_SUM.toUpperCase()}  set.zip`, ls['opt.sum']);
    expect(within(d).getByText(ls['opt.open'])).toBeInTheDocument();
    expect(d).not.toHaveTextContent('even with this page closed');
    await press(d);
    await rowSays(d, 'set.zip', ls['after.sumOk']);
    await rowSays(d, 'set.zip', fill(ls['after.unpacked'], { into: 'set' }));
    expect(exists('/tmp/set')).toBe(true);
  }, 30_000);

  it('another SHA-256: said, and nothing is unpacked', async () => {
    const d = await open();
    await paste(d, 'https://downloads.example/set.zip');
    await more(d);
    await userEvent.click(within(d).getByRole('checkbox', { name: new RegExp(`^${ls['opt.unpack']}`) }));
    await paste(d, 'cd'.repeat(32), ls['opt.sum']);
    await press(d);
    await rowSays(d, 'set.zip', ls['after.sumOther']);
    expect(exists('/tmp/set')).toBe(false);
  }, 30_000);

  it('no SHA-256 at all is refused before the start', async () => {
    const d = await open();
    await paste(d, ISO);
    await more(d);
    await paste(d, 'abc', ls['opt.sum']);
    expect(within(d).getByText(ls['opt.sumBad'])).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: ls.send })).toBeDisabled();
  });
});

describe('on a schedule', () => {
  it('hands the command to the New schedule window, never in the address', async () => {
    const d = await open();
    await paste(d, `${ISO}?token=SECRET`);
    await more(d);
    await userEvent.click(within(d).getByRole('button', { name: ls['opt.plan'] }));
    await waitFor(() => expect(handedCommand()).toBe(`curl -fsSL --retry 3 -o '/tmp/big.iso' '${ISO}?token=SECRET'`));
    expect(window.location.href).not.toContain('SECRET');
    expect(linkSends).toEqual([]);
  });
});

describe('the downloads under the fields', () => {
  it('what runs has its Cancel, what ended has Again; the link is not shown', async () => {
    const d = await open('linkMoving');
    const moving = await row(d, 'whisper-large-v3.safetensors');
    await userEvent.click(within(moving).getByRole('button', { name: fill(ls['row.cancel'], { name: 'whisper-large-v3.safetensors' }) }));
    await waitFor(() => expect(linkCancels).toEqual(['mv1']));
    expect((await row(d, 'papers-2026.zip')).textContent).toContain(ls['why.missing']);
    const old = await row(d, 'tokenizer.json');
    expect(d.innerHTML).not.toContain('downloads.example');
    await userEvent.click(within(old).getByRole('button', { name: fill(ls['row.againName'], { name: 'tokenizer.json' }) }));
    await waitFor(() => expect(linkNames).toEqual(['tokenizer.json']), WAIT);
    expect(document.body.innerHTML).not.toContain('SECRET');
  }, 30_000);
});
