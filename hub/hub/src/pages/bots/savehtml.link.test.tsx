// Vitest: Save as HTML on the Link tab. The chat page's row of the Addresses table offers it in its menu right after "Open
// the chat page", and the chat page's "How to use it" drawer under its address; no other row or drawer does. It saves the
// chat page's own file without a key (launcher.pure.ts), named <label>.html, through core's save: a Blob behind an object
// URL, a link with `download`, the URL revoked after. A host that cannot save files (a terminal) offers none of it.
import { hostEnv } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import page from './page';
import { LAUNCHER_MAX_BYTES } from './parts/launcher';
import { buildLauncher, launcherFile } from './parts/launcher.pure';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const ORIGIN = 'https://chief-shop-bot.hoody.bot';
const SAVE = new RegExp(`^${strings['link.any.save.chat']}`);
type Kind = 'chat' | 'openai' | 'anthropic' | 'mcp' | 'skill';

/** Every file the page saves: what the object URL held, and the link that was clicked. */
function downloads() {
  const files: Array<{ blob: Blob; url: string }> = [];
  const clicks: Array<{ href: string; download: string }> = [];
  let n = 0;
  const create = vi.spyOn(URL, 'createObjectURL').mockImplementation((b: Blob | MediaSource) => {
    const url = `blob:hub-test/${++n}`;
    files.push({ blob: b as Blob, url });
    return url;
  });
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicks.push({ href: this.getAttribute('href') ?? '', download: this.download });
  });
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  return { files, clicks, create, revoke, click, open };
}

afterEach(() => {
  vi.restoreAllMocks();
});

const addresses = async (state?: string) => {
  await renderPage(page, { ...(state ? { state } : {}), path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link` });
  const head = await screen.findByRole('heading', { name: strings['addr.title'] });
  return within(head.closest('section') as HTMLElement);
};
const openMenu = async (sec: ReturnType<typeof within>, id: Kind) => {
  await userEvent.click(within(sec.getByRole('row', { name: new RegExp(strings[`addr.kind.${id}`]) })).getByRole('button', { name: 'Row actions' }));
  await screen.findAllByRole('menuitem');
};
const openDoor = async (sec: ReturnType<typeof within>, id: Kind) => {
  await openMenu(sec, id);
  const kind = strings[`addr.kind.${id}`];
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['addr.howName'].replace('{{kind}}', kind)}`) }));
  return screen.findByRole('dialog', { name: `${kind} address` });
};

describe('the chat page row: Save as HTML beside Open the chat page', () => {
  it('is in the chat page row\'s menu, right after Open the chat page, and says what it saves', async () => {
    const sec = await addresses();
    await openMenu(sec, 'chat');
    const items = screen.getAllByRole('menuitem');
    const names = items.map((i) => i.textContent ?? '');
    const open = names.findIndex((x) => x.startsWith(strings['link.any.open.chat']));
    expect(open).toBeGreaterThanOrEqual(0);
    expect(names[open + 1]).toMatch(SAVE);
    const save = items[open + 1]!;
    expect(save).toHaveTextContent(strings['link.any.save.chatDesc']);
    // Its name holds the words it draws (label in name).
    expect(save).toHaveAccessibleName(expect.stringContaining(strings['link.any.save.chat']));
  });

  it.each(['openai', 'anthropic', 'mcp', 'skill'] as const)('is not in the %s row\'s menu', async (id) => {
    const sec = await addresses();
    await openMenu(sec, id);
    expect(screen.queryByRole('menuitem', { name: SAVE })).toBeNull();
    // The skill file keeps its own Open: Save as HTML goes where the chat page is opened, nowhere else.
    if (id === 'skill') expect(screen.getByRole('menuitem', { name: strings['link.any.open.skill'] })).toBeInTheDocument();
  });

  it('saves <label>.html: the chat page\'s own file for its address, with no key in it, never by navigating', async () => {
    const sec = await addresses();
    const d = downloads();
    await openMenu(sec, 'chat');
    await userEvent.click(screen.getByRole('menuitem', { name: SAVE }));
    expect(d.files).toHaveLength(1);
    expect(d.clicks).toEqual([{ href: d.files[0]!.url, download: 'chief-shop-bot.html' }]);
    const text = await d.files[0]!.blob.text();
    expect(text).toBe(buildLauncher(ORIGIN, 'chief-shop-bot', null, null));
    expect(d.files[0]!.blob.type).toBe('text/html');
    expect(text).not.toContain('#key=');
    expect(text).toContain(`<a href="${ORIGIN}/" rel="noopener noreferrer">Open chief-shop-bot</a>`);
    expect(d.open).not.toHaveBeenCalled();
    // The link it clicked is gone again, and its object URL is let go.
    expect(document.querySelector('a[download]')).toBeNull();
    await waitFor(() => expect(d.revoke).toHaveBeenCalledWith(d.files[0]!.url), { timeout: 3000 });
  });

  it('a host that cannot save files (a terminal) has no Save as HTML; Open the chat page stays', async () => {
    vi.spyOn(hostEnv(), 'browserPage', 'get').mockReturnValue(false);
    const sec = await addresses();
    await openMenu(sec, 'chat');
    expect(screen.getByRole('menuitem', { name: strings['link.any.open.chat'] })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: SAVE })).toBeNull();
  });

  it('a link with no address has no table, so nothing to save', async () => {
    const sec = await addresses('linkNoZone');
    expect(sec.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('button', { name: SAVE })).toBeNull();
  });
});

describe('the chat page\'s "How to use it" drawer', () => {
  it('says the file exists, and saves the same file from under the address', async () => {
    const sec = await addresses();
    const d = downloads();
    const drawer = await openDoor(sec, 'chat');
    expect(within(drawer).getByText(strings['door.desc.chatSave'])).toBeInTheDocument();
    expect(strings['door.desc.chatSave']).toMatch(/save a file that opens it/);
    expect(within(drawer).queryByText(strings['door.desc.chat'])).toBeNull();
    const save = within(drawer).getByRole('button', { name: SAVE });
    expect(save).toHaveAccessibleName(expect.stringContaining(save.textContent ?? '\u0000'));
    await userEvent.click(save);
    expect(d.clicks.map((c) => c.download)).toEqual(['chief-shop-bot.html']);
    expect(await d.files[0]!.blob.text()).toBe(launcherFile(ORIGIN, null).html);
  });

  it.each(['openai', 'skill'] as const)('the %s drawer has none', async (id) => {
    const sec = await addresses();
    const drawer = await openDoor(sec, id);
    expect(within(drawer).queryByRole('button', { name: SAVE })).toBeNull();
  });

  it('none on a host that cannot save files, and its line names no file', async () => {
    vi.spyOn(hostEnv(), 'browserPage', 'get').mockReturnValue(false);
    const sec = await addresses();
    const drawer = await openDoor(sec, 'chat');
    expect(within(drawer).queryByRole('button', { name: SAVE })).toBeNull();
    expect(within(drawer).getByText(strings['door.desc.chat'])).toBeInTheDocument();
    expect(strings['door.desc.chat']).toBe('Open it in a browser, or scan the code with a phone.');
    expect(within(drawer).queryByText(strings['door.desc.chatSave'])).toBeNull();
  });
});

describe('the size cap', () => {
  it('is far above the largest file the chat page can make (a 253-character host, with a key)', () => {
    const host = ['a'.repeat(63), 'b'.repeat(63), 'c'.repeat(63), 'd'.repeat(61)].join('.');
    expect(host).toHaveLength(253);
    const biggest = new TextEncoder().encode(launcherFile(`https://${host}`, `hbk_${'k'.repeat(43)}`).html).length;
    expect(biggest).toBeLessThan(LAUNCHER_MAX_BYTES / 4);
  });
});
