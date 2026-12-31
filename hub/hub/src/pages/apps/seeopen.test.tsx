// Vitest: "See open apps" (an app that found its address in use, or too many apps open) does what it says wherever it
// is drawn. On the Apps page the list shows only the apps open now, with no search left over it, from the row and from
// the open app. With no app open there is no such button. The small launcher (the Board's Add a tile) has no list
// behind it: there the row says Details, and a press shows the app's reason with a way back.
// drawn: which rows are left after the press, and which button a row gets, is only known once the list is drawn
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCurrentComputer, type Target } from '@core';
import type { PageManifest } from '@kit';
import { act, screen, userEvent, waitFor, within, renderPage as renderAny } from '@app/testing';
import { onMany } from './launch/renderMany';

const renderPage = onMany(renderAny);
import { fixtureStore } from '@app/fixtures';
import { AppLauncher } from './launch/AppLauncher';
import { harness } from './launch/harness';
import type { OpenApp } from './logic';
import { ops } from './parts/ops';
import strings from './strings.en.json';

const layout = vi.hoisted(() => ({ width: 1440 }));
const SLOW = { timeout: 4000 };

beforeEach(() => {
  layout.width = 1440;
  fixtureStore.set({ state: null, latency: 'instant' });
  ops.reset();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private cb: (entries: unknown[], o: unknown) => void) {}
      observe(el: Element) {
        this.cb([{ target: el, contentRect: { width: layout.width, height: 800 } }], this);
      }
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const OPEN_NOW = ['Firefox', 'JupyterLab', 'VS Code', 'htop'];
const REST = ['Shared folder', 'btop', 'sqlite-web', 'Open WebUI'];
const inUse = (o: Partial<OpenApp> = {}): OpenApp => ({
  key: 'f0f0f0', name: 'Grafana', app: 'grafana', opensIn: 'web', state: 'not_started', code: 'port_in_use', terminal: null, handle: 'h1', source: '', command: '', settings: [], urls: {}, startedAt: Date.now(), ...o,
});
const table = () => screen.getByRole('table', { name: strings['tab.open'] });
const shown = (names: readonly string[]) => names.filter((n) => within(table()).queryByText(n, { exact: true }) !== null).sort();
const rowIn = (all: HTMLElement[], name: string) => all.find((r) => within(r).queryByText(name, { exact: true }) !== null) as HTMLElement;
const row = (name: string) => rowIn(within(table()).getAllByRole('row'), name);

describe.each([['phone', 390], ['desktop', 1440]] as const)('See open apps on the Apps page, %s', (_, width) => {
  beforeEach(() => {
    layout.width = width;
  });

  it('from the row: only the apps open now are listed, and a search typed before is gone', async () => {
    await renderPage(harness, { path: '/apps?appq=webui' });
    await waitFor(() => expect(row('Open WebUI')).toBeTruthy(), SLOW);
    expect(shown(OPEN_NOW)).toEqual([]);
    await userEvent.setup().click(within(row('Open WebUI')).getByRole('button', { name: strings['act.apps'] }));
    await waitFor(() => expect(shown(OPEN_NOW)).toEqual(OPEN_NOW), SLOW);
    expect(shown(REST)).toEqual([]);
  });

  it('with no app open the row has no such button', async () => {
    ops.addLaunch(inUse());
    await renderPage(harness, { path: '/apps', state: 'no-open' });
    await waitFor(() => expect(row('Grafana')).toBeTruthy(), SLOW);
    expect(screen.queryByRole('button', { name: strings['act.apps'] })).toBeNull();
  });
});

it('from the open app: its details close and only the apps open now are listed', async () => {
  await renderPage(harness, { path: '/apps?appsel=b8c9d0' });
  const reason = strings['fail.portInUse'].replace('{{name}}', 'Open WebUI');
  await screen.findByText(reason, undefined, SLOW);
  const buttons = screen.getAllByRole('button', { name: strings['act.apps'] });
  await userEvent.setup().click(buttons.at(-1) as HTMLElement);
  await waitFor(() => expect(screen.queryByText(reason)).toBeNull(), SLOW);
  await waitFor(() => expect(shown(OPEN_NOW)).toEqual(OPEN_NOW), SLOW);
  expect(shown(REST)).toEqual([]);
});

describe('the small launcher, with no list behind it', () => {
  const Small = () => <AppLauncher target={useCurrentComputer() as Target} onPlaced={() => undefined} />;
  const page: PageManifest = { ...harness, load: () => Promise.resolve({ default: Small }) };

  // The second one has a copy that runs (JupyterLab): on the Apps page it says "Switch to it".
  it.each([
    ['Grafana', inUse()],
    ['JupyterLab again', inUse({ name: 'JupyterLab again', app: 'jupyterlab', catalogId: 'jupyterlab' })],
  ])('%s, whose address is in use, says Details, and a press shows why, with a way back', async (name, app) => {
    await renderPage(page, { path: '/apps' });
    act(() => ops.addLaunch(app));
    await screen.findByText(name, undefined, SLOW);
    expect(screen.queryByRole('button', { name: strings['act.apps'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['act.switch'] })).toBeNull();
    const user = userEvent.setup();
    await user.click(within(rowIn(screen.getAllByRole('row'), name)).getByRole('button', { name: strings['act.details'] }));
    await screen.findByText(strings['fail.portInUse'].replace('{{name}}', name), undefined, SLOW);
    await user.click(screen.getByRole('button', { name: strings['launcher.back'] }));
    await screen.findByText(name, undefined, SLOW);
  });
});
