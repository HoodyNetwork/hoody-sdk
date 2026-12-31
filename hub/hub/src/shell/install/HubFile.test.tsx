// Vitest: the one-file Hub beside the app install (HubFile.tsx). On Home's install card a quiet "Download as one file"
// opens a kit Dialog: three short lines, the download (a real link with `download` to this Hoody's
// /auth/hoody-hub.html, core hubFileUrl), Star on GitHub and View the source (new tabs), and Close, which hands the
// focus back to the button that opened it. Account's app section has the same offer as a row. It is offered only where
// the served page says its Hoody has the file (<html data-hub-file="1">): never on the one-file Hub itself, never in
// the terminal Hub, never on a Hoody without the file.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@app/testing';
import { installHostEnv, resetHostEnvForTests, webHostEnv } from '@core/host-env';
import { installShared, shared } from '@core/session';
import { HUB_REPO, HUB_SOURCE, HubFileOffer } from './HubFile';
import { HUB_FILE_PATH } from '../publicLinks';
import { InstallApp } from './InstallApp';
import strings from './Install.strings.en.json';

// The browser's install state: a browser that shows install steps (no prompt), the card not dismissed. One snapshot
// object, as browser.ts keeps (useSyncExternalStore).
const { SNAPSHOT } = vi.hoisted(() => ({ SNAPSHOT: { path: { kind: 'steps' }, status: 'idle', dismissed: false } }));
vi.mock('./browser', () => ({
  readInstall: () => SNAPSHOT,
  subscribeInstall: () => () => undefined,
  instructions: () => 'chrome',
  requestInstall: async () => undefined,
  dismissCard: () => undefined,
}));

/** Drawn at an address, as in the Hub: the dialog is a window with an address of its own (kit/overlays/useWindow). */
async function show(ui: ReactElement): Promise<void> {
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory(), defaultNotFoundComponent: () => ui });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}

const offer = () => screen.queryByRole('button', { name: strings.file });
const dialog = () => screen.getByRole('dialog', { name: strings['file.title'] });

beforeEach(() => {
  document.documentElement.setAttribute('data-hub-file', '1');
});
afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-hub-file');
  resetHostEnvForTests();
});

describe('Home install card: the Hub as one file', () => {
  it('sits on the card beside the install action, quiet (not the card\'s primary)', async () => {
    await show(<InstallApp placement="home" />);
    const card = document.querySelector<HTMLElement>('[data-install="home"]')!;
    expect(card).not.toBeNull();
    const button = within(card).getByRole('button', { name: strings.file });
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button.getAttribute('data-variant')).toBe('ghost');
    expect(within(card).getByRole('button', { name: strings.how })).toBeTruthy();
  });

  it('opens a dialog with the three lines and its three actions; Close shuts it and gives the focus back', async () => {
    const user = userEvent.setup();
    await show(<InstallApp placement="home" />);
    const button = offer()!;
    await user.click(button);
    const d = dialog();
    // Focus opens on the footer's Close (the kit's rule; the header's x has the same name).
    const close = d.querySelector<HTMLElement>('[data-dialog-cancel]')!;
    expect(close).toHaveAccessibleName(strings.close);
    await waitFor(() => expect(document.activeElement).toBe(close));
    // It sits outside the install steps' popover trigger: the press opened this dialog only, never the steps.
    expect(screen.queryByRole('dialog', { name: strings['chrome.title'] })).toBeNull();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    // The three lines, in order, one per line, and they describe the dialog.
    const body = d.querySelector<HTMLElement>(`[id="${d.getAttribute('aria-describedby')}"]`)!;
    expect(body.textContent).toBe([strings['file.open'], strings['file.http'], strings['file.agent']].join('\n'));

    const download = within(d).getByRole('link', { name: strings['file.download'] });
    expect(download.getAttribute('href')).toBe('/auth/hoody-hub.html');
    expect(HUB_FILE_PATH, "the terminal's rows open the same file").toBe('/auth/hoody-hub.html');
    expect(download.getAttribute('download')).toBe('hoody-hub.html');
    expect(download.hasAttribute('target')).toBe(false);
    expect(download.getAttribute('data-variant')).toBe('primary');
    // Its own download icon leads the label: no end glyph in its place.
    expect(download.hasAttribute('data-glyph')).toBe(false);
    expect(download.querySelectorAll('svg').length).toBe(1);

    const star = within(d).getByRole('link', { name: strings['file.star'] });
    expect(star.getAttribute('href')).toBe('https://github.com/HoodyNetwork/hoody-sdk');
    expect(HUB_REPO).toBe('https://github.com/HoodyNetwork/hoody-sdk');
    const source = within(d).getByRole('link', { name: strings['file.source'] });
    expect(source.getAttribute('href')).toBe(HUB_SOURCE);
    expect(HUB_SOURCE).toBe('https://github.com/HoodyNetwork/hoody-sdk/tree/main/hub');
    for (const link of [star, source]) {
      expect(link.getAttribute('target')).toBe('_blank');
      const rel = (link.getAttribute('rel') ?? '').split(/\s+/);
      expect(rel).toContain('noopener');
      expect(rel).toContain('noreferrer');
      expect(link.hasAttribute('download')).toBe(false);
    }
    // One accent in the dialog: the download.
    expect(d.querySelectorAll('[data-variant="primary"]').length).toBe(1);

    await user.click(close);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  it('Escape closes it too, and the focus goes back to the button', async () => {
    const user = userEvent.setup();
    await show(<InstallApp placement="home" />);
    const button = offer()!;
    await user.click(button);
    dialog();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  it('a Hoody without the file: the card keeps only its install action', async () => {
    document.documentElement.removeAttribute('data-hub-file');
    await show(<InstallApp placement="home" />);
    expect(document.querySelector('[data-install="home"]')).not.toBeNull();
    expect(offer()).toBeNull();
  });
});

describe('Account app section: the same offer as a row', () => {
  it('a row with its help and the same dialog, in the install row\'s own group', async () => {
    const user = userEvent.setup();
    await show(<InstallApp placement="account" />);
    const help = screen.getByText(strings['file.help']);
    // One group holding both rows: the install row and the one-file row under it.
    const install = screen.getByText(strings.accountLabel);
    const groups = document.querySelectorAll('[data-setting-group]');
    expect(groups.length).toBe(1);
    expect(groups[0]!.contains(install)).toBe(true);
    expect(groups[0]!.contains(help)).toBe(true);
    expect(install.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const button = offer()!;
    expect(button.getAttribute('data-variant')).toBe('secondary');
    await user.click(button);
    expect(within(dialog()).getByRole('link', { name: strings['file.download'] }).getAttribute('download')).toBe('hoody-hub.html');
    // Not inside the install row's steps popover trigger: only this dialog opened.
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('a Hoody without the file: the section keeps only its install row', async () => {
    document.documentElement.removeAttribute('data-hub-file');
    await show(<InstallApp placement="account" />);
    expect(screen.getByText(strings.accountLabel)).toBeTruthy();
    expect(screen.getByRole('button', { name: strings.how })).toBeTruthy();
    expect(offer()).toBeNull();
    expect(screen.queryByText(strings['file.help'])).toBeNull();
    expect(screen.queryByText(strings['file.title'])).toBeNull();
  });
});

describe('never offered where the file is not a download', () => {
  it('the one-file Hub itself, whatever the page says', async () => {
    const real = shared();
    installShared({ ...real, hubStandalonePage: () => true });
    try {
      await show(<HubFileOffer placement="home" />);
      expect(offer()).toBeNull();
      cleanup();
      await show(<HubFileOffer placement="account" />);
      expect(offer()).toBeNull();
      expect(screen.queryByText(strings['file.help'])).toBeNull();
    } finally {
      installShared(real);
    }
  });

  it('the terminal Hub (a host that is not a web page)', async () => {
    resetHostEnvForTests({ unresolved: true });
    installHostEnv({ ...webHostEnv, browserPage: false });
    await show(<HubFileOffer placement="home" />);
    expect(offer()).toBeNull();
    cleanup();
    await show(<HubFileOffer placement="account" />);
    expect(offer()).toBeNull();
  });
});

describe('the words', () => {
  it('promise nothing for a star and name the file as .html', () => {
    expect(strings['file.star']).toBe('Star on GitHub');
    for (const key of ['file', 'file.title', 'file.open', 'file.http', 'file.agent', 'file.download', 'file.star', 'file.source', 'file.help'] as const) {
      expect(strings[key], key).toBeTruthy();
      expect(strings[key], key).not.toMatch(/[$€£¥]|reward|free credit/i);
    }
    expect(strings['file.download']).toContain('.html');
  });
});
