// Vitest: the Desktop tab. A computer's desktop shows inside the Hub from the address the Hub builds
// itself (urls.ts desktopUrl, core portAddress, the proxy's `desktop` service), in a frame whose sandbox and allow list
// are the deliberate ones in desktop.ts; beside it "Open in a new tab", Put on Board (the display the desktop opens,
// 1600 + N) and, once the desktops are read, a switcher with New desktop as its last row. A stopped computer shows no frame.
import { describe, expect, it } from 'vitest';
import { fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { tileHostFits } from '../board/links';
import { DESKTOP_FRAME_FEATURES, DESKTOP_FRAME_SANDBOX, DESKTOP_MAX, desktopDisplay, desktopFrameAllow, desktopsOf, desktopsTaken } from './desktop';
import { fixtureWorld, queryClient } from '@core';
import { computers, ownedBy } from './fixtures';
import { links } from './links';
import { openedPlace } from './opened.testing';
import page from './page';
import desk from './parts/inside/desktop/strings.en.json';
import strings from './strings.en.json';
import { desktopUrl, desktopViewerUrl } from './urls';

const atlas = computers.find((c) => c.name === 'atlas');
if (!atlas) throw new Error('fixture computer atlas');

const frameOf = async () => {
  const f = await screen.findByTitle(strings['desktop.frame'].replace('{{name}}', 'atlas').replace('{{n}}', '1'), undefined, { timeout: 8000 });
  return f as HTMLIFrameElement;
};

describe('computers: desktop numbers', () => {
  it('keeps only desktop sessions in range, desktop 1 always first, nothing else of a row', () => {
    expect(desktopsOf([
      { terminal_id: '1', desktop_mode: false },
      { terminal_id: '1603', desktop_mode: true, command_history: ['x'] },
      { terminal_id: 1602, desktop_mode: true },
      { terminal_id: '1602', desktop_mode: true },
      { terminal_id: '1600', desktop_mode: true },
      { terminal_id: '10000', desktop_mode: true },
      // The proxy answers desktop addresses up to terminal 4500 only.
      { terminal_id: '4501', desktop_mode: true },
      { terminal_id: '1604', desktop_mode: 'true' },
      { terminal_id: '16a5', desktop_mode: true },
      null,
      [],
    ])).toEqual([1, 2, 3]);
    expect(desktopsOf([{ terminal_id: '4500', desktop_mode: true }])).toEqual([1, 2900]);
    expect(desktopsOf({ data: [] })).toEqual([1]);
    expect(desktopsOf(undefined)).toEqual([1]);
  });

  it('names the numbers a plain shell or a program holds: no new desktop takes one', () => {
    expect(desktopsTaken([{ terminal_id: '1601', desktop_mode: true }, { terminal_id: '1602', desktop_mode: false }, { terminal_id: 1605 }, { terminal_id: '1' }, { terminal_id: '4501' }, null])).toEqual([2, 5]);
    expect(desktopsTaken({ data: [] })).toEqual([]);
  });

  it('builds the desktop address from the computer alone: desktop-N, no query, nothing out of range', () => {
    const u = desktopUrl(atlas, 3);
    expect(u).toMatch(/^https:\/\/[0-9a-f]+-c0a7150000000000000000a1-desktop-3\./);
    expect(u).not.toContain('?');
    expect(u).not.toContain('#');
    expect(desktopUrl(atlas, 0)).toBe('');
    expect(desktopUrl(atlas, 2900)).toContain('-desktop-2900.');
    expect(desktopUrl(atlas, 2901)).toBe('');
    expect(desktopUrl(atlas, 1.5)).toBe('');
  });

  it('pins the frame’s sandbox and allow list exactly', () => {
    expect(DESKTOP_FRAME_SANDBOX).toBe('allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-pointer-lock');
    expect(DESKTOP_FRAME_FEATURES).toEqual(['clipboard-read', 'clipboard-write', 'fullscreen', 'keyboard-map']);
  });

  it('grants the features to exactly the desktop’s origin and its display’s (the redirect target), nothing else', () => {
    const desk = new URL(desktopUrl(atlas, 3)).origin;
    const disp = new URL(desktopViewerUrl(atlas, 3)).origin;
    expect(disp).toMatch(/^https:\/\/[0-9a-f]+-c0a7150000000000000000a1-display-1603\./);
    expect(desktopFrameAllow([desktopUrl(atlas, 3), desktopViewerUrl(atlas, 3)], { clipboardRead: true })).toBe(
      `clipboard-read ${desk} ${disp}; clipboard-write ${desk} ${disp}; fullscreen ${desk} ${disp}; keyboard-map ${desk} ${disp}`,
    );
    // Not the account's own computer: everything but clipboard-read.
    expect(desktopFrameAllow([desktopUrl(atlas, 3), desktopViewerUrl(atlas, 3)], { clipboardRead: false })).toBe(
      `clipboard-write ${desk} ${disp}; fullscreen ${desk} ${disp}; keyboard-map ${desk} ${disp}`,
    );
    expect(desktopFrameAllow(['', 'http://plain.example', 'javascript:alert(1)', 'not a url'], { clipboardRead: true })).toBe('');
    expect(desktopFrameAllow([desktopUrl(atlas, 1), desktopUrl(atlas, 1)], { clipboardRead: true })).toBe(DESKTOP_FRAME_FEATURES.map((f) => `${f} ${new URL(desktopUrl(atlas, 1)).origin}`).join('; '));
  });

  it('the Board can address every desktop’s display (1600 + N, up to 4500) on this computer', () => {
    const host = { id: atlas.id, project_id: atlas.project_id, server_name: atlas.server?.name ?? atlas.server_name };
    expect(DESKTOP_MAX).toBe(2900);
    expect(desktopDisplay(DESKTOP_MAX)).toBe(4500);
    for (const n of [1, 3, DESKTOP_MAX]) expect(tileHostFits('display', desktopDisplay(n), host)).toBe(true);
  });

  it('links to a computer’s Desktop tab', () => {
    expect(links.desktop('atlas.00a1')).toBe('/computers?sel=atlas.00a1&tab=desktop');
  });
});

describe('computers: Desktop tab', () => {
  it('is a tab of the detail, reached by pointer and by keyboard', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=ports' });
    const tab = await screen.findByRole('tab', { name: strings['tab.desktop'] }, { timeout: 8000 });
    await userEvent.click(tab);
    expect(tab).toHaveAttribute('aria-selected', 'true');
    await frameOf();
    const overview = screen.getByRole('tab', { name: strings['tab.overview'] });
    await userEvent.click(overview);
    expect(screen.queryByTitle(/desktop 1$/)).toBeNull();
    overview.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: strings['tab.desktop'] })).toHaveFocus();
  }, 30000);

  it('frames desktop 1 from the Hub’s own address with the deliberate sandbox and allow list', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop' });
    // atlas's project is the signed-in account's own (the fixtures' projects list names it the owner): clipboard-read
    // too, once that list is read (the frame is new then).
    await waitFor(() => expect(document.querySelector('iframe')?.getAttribute('allow')).toBe(desktopFrameAllow([desktopUrl(atlas, 1), desktopViewerUrl(atlas, 1)], { clipboardRead: true })), { timeout: 8000 });
    const f = await frameOf();
    expect(f.getAttribute('src')).toBe(desktopUrl(atlas, 1));
    expect(f.getAttribute('sandbox')).toBe(DESKTOP_FRAME_SANDBOX);
    expect(f.getAttribute('referrerpolicy')).toBe('no-referrer');
    for (const w of ['allow-top-navigation', 'allow-modals', 'allow-downloads']) expect(DESKTOP_FRAME_SANDBOX).not.toContain(w);
    for (const w of ['microphone', 'camera', 'autoplay', 'geolocation', '*', "'src'"]) expect(f.getAttribute('allow')).not.toContain(w);
    const open = screen.getByRole('link', { name: strings['desktop.open'] });
    expect(open).toHaveAttribute('href', desktopUrl(atlas, 1));
    expect(open).toHaveAttribute('target', '_blank');
    expect(open.getAttribute('rel')).toContain('noopener');
  }, 30000);

  it('a computer in a project another account shares: its desktop never gets clipboard-read', async () => {
    const at = fixtureWorld.projects.findIndex((p) => p.id === atlas.project_id);
    expect(at).toBeGreaterThanOrEqual(0);
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop', rules: [ownedBy('f'.repeat(24), at)] });
    const want = desktopFrameAllow([desktopUrl(atlas, 1), desktopViewerUrl(atlas, 1)], { clipboardRead: false });
    // The projects list is read (no line of this place names the project), and the frame still has everything but clipboard-read.
    const name = fixtureWorld.projects[at]!.name;
    await waitFor(() => expect(JSON.stringify(queryClient.getQueriesData({}))).toContain(name), { timeout: 8000 });
    await waitFor(() => expect(document.querySelector('iframe')?.getAttribute('allow')).toBe(want), { timeout: 8000 });
    await new Promise((r) => setTimeout(r, 100));
    const allow = (await frameOf()).getAttribute('allow') ?? '';
    expect(allow).toBe(want);
    expect(allow).not.toContain('clipboard-read');
    expect(allow).toContain('clipboard-write');
  }, 30000);

  it('says it is loading until the frame loads, never a bare frame as working', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop' });
    const f = await frameOf();
    const box = f.closest('[data-desktop]');
    if (!box) throw new Error('no desktop box');
    expect(box).toHaveAttribute('data-desktop', 'loading');
    fireEvent.load(f);
    await waitFor(() => expect(box).toHaveAttribute('data-desktop', 'loaded'));
  }, 30000);

  it('offers the desktops the terminal program lists, and switching frames that desktop', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop' });
    await frameOf();
    const pick = await screen.findByRole('button', { name: new RegExp(`^${strings['desktop.pick']}`) }, { timeout: 8000 });
    await userEvent.click(pick);
    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option')).toHaveLength(2);
    // What is open on each, and who looks at it.
    await waitFor(() => expect(within(list).getByRole('option', { name: /^Desktop 1/ })).toHaveTextContent(/signup\.test\.ts - my-app.*1 viewer/));
    expect(within(list).getByRole('option', { name: /^Desktop 3/ })).toHaveTextContent(desk.nothing);
    await userEvent.click(within(list).getByRole('option', { name: /^Desktop 3/ }));
    const f3 = await screen.findByTitle('atlas, desktop 3');
    expect(f3.getAttribute('src')).toBe(desktopUrl(atlas, 3));
    expect(screen.getByRole('link', { name: strings['desktop.open'] })).toHaveAttribute('href', desktopUrl(atlas, 3));
  }, 30000);

  it('New desktop asks for the environment of the lowest free number, says that it is being made until it loads, and it stays in the list', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop' });
    await frameOf();
    const field = () => screen.getByRole('button', { name: new RegExp(`^${strings['desktop.pick']}`) });
    await waitFor(field, { timeout: 8000 });
    await userEvent.click(field());
    await userEvent.click(await screen.findByRole('button', { name: desk.new }));
    // 1 and 3 are there: the new one is 2.
    expect(await screen.findByText(desk.first.replace('{{n}}', '2'))).toBeInTheDocument();
    expect(screen.queryByTitle('atlas, desktop 2')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Xfce' }));
    const f2 = await screen.findByTitle('atlas, desktop 2');
    expect(f2.getAttribute('src')).toBe(desktopUrl(atlas, 2, 'xfce'));
    const says = desk.making.replace('{{n}}', '2').replace('{{name}}', 'atlas');
    expect(screen.getByText(says)).toBeInTheDocument();
    fireEvent.load(f2);
    await waitFor(() => expect(screen.queryByText(says)).toBeNull());
    await userEvent.click(field());
    expect(within(await screen.findByRole('listbox')).getAllByRole('option')).toHaveLength(3);
  }, 30000);

  it('keeps desktop 1, with no switcher, when the list does not answer', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop', state: 'desktopsDown' });
    await frameOf();
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByRole('button', { name: new RegExp(`^${strings['desktop.pick']}`) })).toBeNull();
  }, 30000);

  it('puts the display the desktop opens (1600 + N) on the Board', async () => {
    const r = await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop' });
    await frameOf();
    const panel = openedPlace();
    await userEvent.click(within(panel).getByRole('button', { name: 'Put on Board' }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/board'));
    const q = new URLSearchParams(r.router.state.location.searchStr);
    expect(q.get('add')).toBe('display-1601');
    expect(q.get('cid')).toBe(atlas.id);
  }, 30000);

  it('a stopped computer shows no frame and offers its Start', async () => {
    await renderPage(page, { path: '/computers?sel=cedar.00c3&tab=desktop' });
    await screen.findByText(strings['desktop.stopped'].replace('{{name}}', 'cedar'), undefined, { timeout: 8000 });
    const panel = openedPlace();
    expect(within(panel).getByRole('button', { name: strings['menu.start'] })).toBeInTheDocument();
    expect(panel.querySelector('iframe')).toBeNull();
    expect(within(panel).queryByRole('link', { name: strings['desktop.open'] })).toBeNull();
  }, 30000);

  it('the Leave desktop button takes focus out of the frame', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop' });
    const f = await frameOf();
    f.focus();
    await userEvent.click(screen.getByRole('button', { name: strings['desktop.leave'] }));
    expect(document.activeElement).not.toBe(f);
    expect(openedPlace().contains(document.activeElement)).toBe(true);
  }, 30000);
});
