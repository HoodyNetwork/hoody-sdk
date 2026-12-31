// "Connect" in the top bar: the window opens by a press or by an address, a tool is picked with the arrow keys, every step has one
// thing to copy or one button, and no key is made or shown by opening it. GitHub stands beside it with a name for screen readers.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-aria-components';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage } from '@app/testing';
import { buyerFixtures, fixtureWorld, setupFixtures } from '@core';
import { HOODY_32_MARK_PATH } from '@kit/data/BrandMark';
import { definePage } from '@kit/page';
import guide from '../../pages/guide/strings.en.json';
import words from '../../pages/guide/quick/strings.en.json';
import shell from '../strings.en.json';
import { Bar } from './Bar';
import { ConnectPart } from './ConnectPart';
import strings from './connect.strings.en.json';

const hidden = vi.hoisted(() => new Set<string>());
vi.mock('../pageLinks', async (load) => ({ ...(await load<object>()), usePageLink: (id: string) => (hidden.has(id) ? null : { kind: 'hub', href: `/${id}` }) }));

const page = definePage({ id: 'guide', path: '/guide', title: 'title', layout: 'custom', load: async () => ({ default: ConnectPart }), status: 'ready', sensitive: false, strings: { title: 'Guide' } });
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const dialog = () => screen.findByRole('dialog', { name: strings.title }, { timeout: 20_000 });
/** The steps themselves: a block of code holds a list of its own. */
const steps = async (box: HTMLElement) => [...(await within(box).findByRole('list', { name: /^Connect / }, { timeout: 20_000 })).children];
const radio = (box: HTMLElement, id: 'claudeCode' | 'codex' | 'ssh' | 'cli') => within(box).findByRole('radio', { name: words[`tool.${id}`] }, { timeout: 20_000 });

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); hidden.clear(); vi.unstubAllGlobals(); });

describe('Connect in the top bar', () => {
  it('is a button with its word, and GitHub a link with a name, in a new tab', async () => {
    await renderPage(page);
    expect(await screen.findByRole('button', { name: strings.connect })).toHaveTextContent(strings.connect);
    const mark = screen.getByRole('link', { name: shell['social.github'] });
    expect(mark).toHaveAttribute('href', 'https://github.com/HoodyNetwork/hoody-sdk');
    expect(mark).toHaveAttribute('target', '_blank');
  });

  it('a press opens the window: Claude Code first, three steps, and the way to all ways', async () => {
    await renderPage(page);
    await userEvent.click(await screen.findByRole('button', { name: strings.connect }));
    const box = await dialog();
    expect(await radio(box, 'claudeCode')).toBeChecked();
    expect(await steps(box)).toHaveLength(3);
    expect(box).toHaveTextContent('-a claude-code -y');
    expect(within(box).getByText(guide['skills.prompt'])).toBeInTheDocument();
    expect(within(box).getByRole('link', { name: strings.all }).getAttribute('href')).toContain('/guide#connect');
  });

  it('says what a key can do, and only leads to where one is made', async () => {
    await renderPage(page, { path: '/guide?win=connect' });
    const box = await dialog();
    expect(await within(box).findByText(words['key.note'], undefined, { timeout: 20_000 })).toBeInTheDocument();
    // The line holds a placeholder, so it cannot be copied here: only the window of a key just made copies it with the key.
    const line = within(box).getByRole('figure', { name: words['key.line'] });
    expect(line).toHaveTextContent(`export HOODY_TOKEN=${guide['build.yourKey']}`);
    expect(line).toHaveTextContent(words['key.first']);
    for (const b of within(line).getAllByRole('button')) expect(b).toHaveAttribute('aria-disabled', 'true');
    expect(within(box).getByRole('link', { name: words['key.do'] }).getAttribute('href')).toContain('/keys?new=1');
  });

  it('the arrow keys pick a tool; the commands follow, with the computer of the bar', async () => {
    await renderPage(page, { path: '/guide?win=connect' });
    const box = await dialog();
    const first = await radio(box, 'claudeCode');
    first.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(await radio(box, 'codex')).toBeChecked();
    expect(box).toHaveTextContent('-a codex -y');
    fireEvent.click(await radio(box, 'ssh'));
    await waitFor(() => expect(within(box).getByText(words.sshComputer.replace('{{name}}', atlas.name))).toBeInTheDocument());
    expect(await steps(box)).toHaveLength(2);
  });

  it('the head shows Hoody joined to the tool picked, in the sign the list gives it', async () => {
    await renderPage(page, { path: '/guide?win=connect' });
    const box = await dialog();
    await radio(box, 'claudeCode');
    // The head stands before the list, so its sign is the first of the window.
    const signs = () => [...box.querySelectorAll('[data-tool-sign]')].map((e) => e.getAttribute('data-tool-sign'));
    const listed = ['claudeCode', 'codex', 'cursor', 'chat', 'cli', 'sdk', 'ssh', 'http'];
    await waitFor(() => expect(signs()).toEqual(['claudeCode', ...listed]));
    // Hoody's own H, not the Hub's h.
    expect([...box.querySelectorAll('path')].map((e) => e.getAttribute('d'))).toContain(HOODY_32_MARK_PATH);
    fireEvent.click(await radio(box, 'ssh'));
    await waitFor(() => expect(signs()).toEqual(['ssh', ...listed]));
  });

  it.each([
    ['no server', buyerFixtures('eligible'), true],
    ['its server is there', setupFixtures('owned', { full: true }), false],
    ['its paid server is being set up', setupFixtures('paidSetup', { full: true }), false],
    ['the read failed', buyerFixtures('availabilityUnread'), false],
  ] as const)('%s: "you need a server" stands only where there is none', async (_name, rules, said) => {
    await renderPage(page, { path: '/guide?win=connect', rules: [...rules], realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
    const box = await dialog();
    await radio(box, 'claudeCode');
    if (said) expect(await within(box).findByText(words.noServer, {}, { timeout: 20_000 })).toBeInTheDocument();
    // Long enough for the account's read to have answered.
    else { await new Promise((r) => { setTimeout(r, 800); }); expect(within(box).queryByText(words.noServer)).toBeNull(); }
  }, 60_000);

  it("one's own GitHub account is one row under the steps, for every tool, and leads to the AI settings", async () => {
    await renderPage(page, { path: '/guide?win=connect' });
    const box = await dialog();
    fireEvent.click(await radio(box, 'cli'));
    expect(within(box).getByRole('heading', { name: words.github })).toBeInTheDocument();
    expect(within(box).getByRole('link', { name: words['github.do'] }).getAttribute('href')).toContain('/ai/connections');
  });

  it.each([390, 700])('at %i px, where the bar has no Connect button, a link to the window opens it; it closes and opens again', async (width) => {
    vi.stubGlobal('matchMedia', (q: string) => {
      const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
      return { matches: m ? (m[1] === '<' ? width < Number(m[2]) : width >= Number(m[2])) : false, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false };
    });
    const Phone = () => <><Bar onOpenPalette={() => {}} onOpenShortcuts={() => {}} /><Link href="/guide?win=connect">to the window</Link><Link href="/guide">away</Link></>;
    await renderPage(definePage({ ...page, load: async () => ({ default: Phone }) }));
    const link = await screen.findByRole('link', { name: 'to the window' });
    expect(screen.queryByRole('button', { name: strings.connect })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    for (const _ of [1, 2]) {
      await userEvent.click(link);
      const box = await dialog();
      fireEvent.click(await radio(box, 'cli'));
      await waitFor(() => expect(box).toHaveTextContent('install.hoody.com | sh'));
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await userEvent.click(screen.getByRole('link', { name: 'away' }));
    }
  }, 60_000);

  it('a load without the Guide keeps GitHub and no dead Connect', async () => {
    hidden.add('guide');
    await renderPage(page);
    expect(await screen.findByRole('link', { name: shell['social.github'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.connect })).toBeNull();
  });
});
