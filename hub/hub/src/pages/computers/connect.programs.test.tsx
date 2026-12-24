// Connect lists every Hoody Kit program a person can use: the ones with a page under "Program links" (the row opens it,
// Copy beside it, the rest in its menu), the ones used from code folded under "Use from code" (copy and QR only), from the one list links.ts KIT_PROGRAMS
// that the Guide's Every link reads too (guide/links.catalogue.test.ts). SSH access is one section
// holding the `ssh` command and its key, then two parts, the command line and the public gateway (`ssh hoody.com`); its
// states are in connect.ssh.test.tsx. The gateway is worded as the docs word it: it names only hoody.com and
// ssh.hoody.com and never says it opens the agent.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { fixtureWorld } from '@core';
import { cliCommand, platformHosts } from '@kit';
import { KIT_PROGRAMS } from './links';
import page from './page';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas');
const cedar = fixtureWorld.computers.find((c) => c.name === 'cedar');
const OPEN = ['terminal', 'screen', 'files', 'browser', 'code', 'notes', 'workspaces', 'sqlite', 'pipe', 'cron', 'notifications'];
// The Connect tab shows the page programs without Workspaces (the catalogue keeps it for the other readers).
const SHOWN = OPEN.filter((k) => k !== 'workspaces');
const CODE = ['exec', 'curl', 'watch'];
const name = (k: string) => strings[`program.${k}` as keyof typeof strings];
const section = (id: string) => document.querySelector(`section#${id}`) as HTMLElement;
const sshSection = () => document.getElementById('connect-ssh') as HTMLElement;
/** One of the section's two parts, by its title. */
const part = (title: string) => within(sshSection()).getByRole('region', { name: title });

// The first render of a run also loads the detail view; on a busy host that alone can pass 8 s.
const COLD = { timeout: 30000 };
afterEach(() => vi.restoreAllMocks());

describe('the program catalogue', () => {
  it('lists the page programs, then the code ones; never the control plane or plumbing', () => {
    expect(KIT_PROGRAMS.filter((p) => p.use === 'open').map((p) => p.key)).toEqual(OPEN);
    expect(KIT_PROGRAMS.filter((p) => p.use === 'code').map((p) => p.key)).toEqual(CODE);
    const slugs = KIT_PROGRAMS.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const out of ['daemon', 'run', 'tunnel', 'logs', 'egress', 'cdp', 'd-tcp', 'desktop']) expect(slugs).not.toContain(out);
    expect(KIT_PROGRAMS.find((p) => p.key === 'screen')?.slug).toBe('display');
  });
});

/** The row's own press target: its name, then what pressing does. */
const rowOf = (k: string, word: string) => within(section('connect-links')).getByRole('button', { name: new RegExp(`^${name(k)}\\s*${word}$`) });
const menuOf = async (k: string) => {
  await userEvent.click(within(section('connect-links')).getByRole('button', { name: strings['menu.actions'].replace('{{name}}', name(k)) }));
  return within(await screen.findByRole('menu'));
};
const openCode = async () => userEvent.click(within(section('connect-api')).getByRole('button', { name: new RegExp(`^${strings['connect.api']}`) }));

describe('Connect: program links in two groups', () => {
  it('a running computer: every page program opens by its row, with Copy beside it; the code ones, folded, with Copy and QR only', async () => {
    if (!atlas) throw new Error('no atlas');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    await screen.findByRole('heading', { name: strings['connect.links'] }, COLD);
    const pages = within(section('connect-links'));
    for (const k of SHOWN) {
      expect(pages.getByRole('button', { name: `Copy ${name(k)}` })).toBeInTheDocument();
      expect(rowOf(k, strings['use.newTab'])).toBeEnabled();
    }
    // Two small buttons a row: Copy and the menu. The code, the Board and the drive are in the menu, by name.
    expect(pages.queryByRole('button', { name: 'QR code' })).toBeNull();
    expect(pages.getAllByRole('button')).toHaveLength(SHOWN.length * 3);
    // Nothing of the folded group is in the way until it is opened.
    expect(within(section('connect-api')).queryAllByRole('listitem')).toHaveLength(0);
    await openCode();
    for (const k of CODE) expect(pages.queryByRole('button', { name: `Copy ${name(k)}` })).toBeNull();
    expect(pages.queryByRole('button', { name: `Copy ${name('workspaces')}` })).toBeNull();
    expect(section('connect-links').textContent).not.toContain(name('workspaces'));
    expect(pages.getAllByRole('button', { name: /^Copy / })).toHaveLength(SHOWN.length);
    const code = within(section('connect-api'));
    expect(code.getByRole('heading', { name: new RegExp(`^${strings['connect.api']}.*${strings['connect.apiLede']}`) })).toBeInTheDocument();
    expect(code.getAllByRole('listitem')).toHaveLength(CODE.length);
    for (const k of CODE) expect(code.getByRole('button', { name: `Copy ${name(k)}` })).toBeInTheDocument();
    // The fold, and Copy and QR code of each program: nothing else to press.
    expect(code.getAllByRole('button')).toHaveLength(1 + CODE.length * 2);
    expect(code.getAllByRole('button', { name: 'QR code' })).toHaveLength(CODE.length);
    // No Open, and a click on the address opens nothing either (it is text, not a button): these programs have no page.
    expect(code.queryAllByRole('button', { name: /^https:\/\// })).toHaveLength(0);
    expect(section('connect-api').querySelectorAll('bdi').length).toBeGreaterThanOrEqual(CODE.length);
    for (const b of section('connect-api').querySelectorAll('bdi')) await userEvent.click(b);
    expect(open).not.toHaveBeenCalled();
    expect(section('connect-api').textContent).not.toContain(atlas.id);
    await userEvent.click(rowOf('notes', strings['use.newTab']));
    expect(open).toHaveBeenLastCalledWith(`https://${atlas.project_id}-${atlas.id}-notes-1.${atlas.server_name}.fixture.invalid`, '_blank', 'noopener,noreferrer');
  }, 60000);

  it('the menu of a row holds the QR code, Put on Board and, for Files, the network drive; the code opens at the row and its menu button takes the focus back', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    await screen.findByRole('heading', { name: strings['connect.links'] }, COLD);
    const items = (await menuOf('files')).getAllByRole('menuitem').map((i) => i.textContent);
    expect(items).toEqual([strings['use.qr'], 'Put on Board', 'Mount on your device…']);
    await userEvent.click(screen.getByRole('menuitem', { name: strings['use.qr'] }));
    const code = await screen.findByRole('dialog', {}, COLD);
    expect(code).toHaveAccessibleName(expect.stringContaining(name('files')));
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await vi.waitFor(() => expect(within(section('connect-links')).getByRole('button', { name: strings['menu.actions'].replace('{{name}}', name('files')) })).toHaveFocus());
    expect((await menuOf('cron')).getAllByRole('menuitem').map((i) => i.textContent)).toEqual([strings['use.qr']]);
  }, 60000);

  it('a stopped computer: no page program opens, its menu says why, and every address still copies', async () => {
    if (!cedar) throw new Error('no cedar');
    await renderPage(page, { path: '/computers?sel=cedar.00c3&tab=connect' });
    await screen.findByRole('heading', { name: strings['connect.links'] }, COLD);
    for (const k of SHOWN) {
      expect(rowOf(k, strings['state.stopped'])).toBeDisabled();
      expect(within(section('connect-links')).getByRole('button', { name: `Copy ${name(k)}` })).toBeEnabled();
    }
    const put = (await menuOf('files')).getByRole('menuitem', { name: /^Put on Board/ });
    expect(put).toHaveAttribute('aria-disabled', 'true');
    expect(put).toHaveAccessibleDescription(strings['connect.linksStopped'].replace('{{name}}', 'cedar'));
    await userEvent.keyboard('{Escape}');
    await openCode();
    for (const k of CODE) expect(within(section('connect-api')).getByRole('button', { name: `Copy ${name(k)}` })).toBeEnabled();
  }, 60000);

  it('an expired computer is not told to be started: the section and the menu say that it has expired', async () => {
    await renderPage(page, { state: 'detailExpired', path: '/computers?sel=atlas.00a1&tab=connect' });
    await screen.findByRole('heading', { name: strings['connect.links'] }, COLD);
    const expired = strings['ov.expiredBandNoDate'].replace('{{name}}', 'atlas');
    expect(section('connect-links')).toHaveTextContent(expired);
    expect(screen.queryByText(strings['connect.linksStopped'].replace('{{name}}', 'atlas'))).toBeNull();
    expect((await menuOf('files')).getByRole('menuitem', { name: /^Put on Board/ })).toHaveAccessibleDescription(expired);
  }, 60000);
});

describe('Connect: SSH through hoody.com', () => {
  it('a part: `ssh hoody.com`, the docs wording, a link to ssh.hoody.com, and no word of the agent', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    await screen.findByRole('heading', { name: strings['ssh.title'] }, { timeout: 8000 });
    const card = part(strings['ssh.gateway.title']);
    const text = card.textContent ?? '';
    expect(text).toContain('ssh hoody.com');
    expect(text).toContain(strings['ssh.gateway.body']);
    expect(strings['ssh.gateway.body']).toBe('Opens the Hoody CLI in a hosted session. Nothing to install on your device.');
    expect(within(card).getByRole('link', { name: strings['ssh.gateway.link'] })).toHaveAttribute('href', 'https://ssh.hoody.com');
    expect(text).not.toMatch(/agent/i);
    // Hosts it names: only hoody.com and ssh.hoody.com (text nodes read one by one, so no two run together).
    const words: string[] = [];
    const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) words.push(n.textContent ?? '');
    const hosts = words.join(' ').match(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\b/gi) ?? [];
    expect(new Set(hosts)).toEqual(new Set(['hoody.com', 'ssh.hoody.com']));
  });

  it('SSH is one section: the command, the key as a fact, the two other ways in, no cards and no browser-terminal repeat', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    await screen.findByRole('heading', { name: strings['ssh.title'] }, { timeout: 8000 });
    const ssh = within(sshSection());
    expect(sshSection().querySelector('pre, code')?.textContent ?? '').toMatch(/ssh \S+/);
    expect(ssh.getByText(strings['ssh.fact.key'], { selector: 'dt' })).toBeInTheDocument();
    expect(part(strings['ssh.cli.title'])).toBeInTheDocument();
    expect(part(strings['ssh.gateway.title'])).toBeInTheDocument();
    // The four cards of before are gone: no browser-terminal card (the Terminal row of Program links is it), no Direct SSH card.
    expect(ssh.queryByRole('heading', { name: /^(In your browser|Direct SSH)$/ })).toBeNull();
    expect(ssh.queryByRole('button', { name: /^Open terminal$/ })).toBeNull();
  });

  it("the command's Copy is always there, and the command line keeps the installer and the libraries for code", async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    await screen.findByRole('heading', { name: strings['ssh.title'] }, { timeout: 8000 });
    const ssh = within(sshSection());
    // The command is a code block with its own Copy button, never the kit's hover-only fact copy.
    const command = sshSection().querySelector('pre')!;
    expect(command.textContent).toMatch(/ssh \S+/);
    expect(within(command.closest('figure')!).getByRole('button', { name: /^Copy/ })).toBeVisible();
    // Each link says what it is: the installer, and the libraries for code.
    expect(await ssh.findByRole('link', { name: new RegExp(`^${strings['ssh.cli.from']}`) })).toHaveAttribute('href', 'https://install.hoody.com');
    expect(ssh.getByRole('link', { name: new RegExp(`^${strings['ssh.cli.sdk']}`) })).toHaveAttribute('href', 'https://sdk.hoody.com');
    // On hoody.com, the CLI's default, the sign-in is bare.
    expect(sshSection().textContent).toContain('hoody login');
    expect(sshSection().textContent).not.toContain('--base-url');
  });

  it('the command line follows the platform: its installer, libraries and a sign-in naming its API', async () => {
    vi.stubGlobal('location', { ...window.location, host: 'api.hoody.com', origin: 'https://api.hoody.com' });
    try {
      await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
      await screen.findByRole('heading', { name: strings['ssh.title'] }, { timeout: 8000 });
      const ssh = within(sshSection());
      expect(await ssh.findByRole('link', { name: new RegExp(`^${strings['ssh.cli.from']}`) })).toHaveAttribute('href', 'https://install.hoody.com');
      expect(ssh.getByRole('link', { name: new RegExp(`^${strings['ssh.cli.sdk']}`) })).toHaveAttribute('href', 'https://sdk.hoody.com');
      expect(sshSection().textContent).toContain('curl -fsSL https://install.hoody.com | sh');
      expect(sshSection().textContent).toContain(cliCommand('login', platformHosts('api.hoody.com')));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// Files has one Mount entry (its Use from your PC tab); the Connect row's Mount dialog links there,
// where the command line, sharing and the SDK are.
describe('Connect: Mount on your device', () => {
  it("the files row's Mount dialog links to that computer's Use from your PC tab in Files", async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    await screen.findByRole('heading', { name: strings['connect.links'] }, COLD);
    await userEvent.click((await menuOf('files')).getByRole('menuitem', { name: 'Mount on your device…' }));
    const d = await screen.findByRole('dialog', { name: 'Mount atlas on your device' });
    const link = within(d).getByRole('link', { name: 'Use from your PC' });
    expect(link.getAttribute('href')).toBe('#/files?computer=atlas.0000000000a1&tab=pc');
  });
});
