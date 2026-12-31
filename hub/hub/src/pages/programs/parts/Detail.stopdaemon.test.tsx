// The question before a system program stops promises a start from this page only where the page can do it: the page
// itself runs through the daemon, so the daemon's own question says that this page can't start it again.
import { describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, queryClient } from '@core';
import { render, screen, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- a test harness (fixture core render, query provider), not page code
import { QueryClientProvider } from '@tanstack/react-query';
import type * as Nav from '@kit/nav';
import type { Row as ProgramRow } from '../logic';
import { Detail, type Confirm } from './Detail';
import { interpolate } from '@kit';
import strings from '../strings.en.json';

// The table's URL state needs a router this harness does not mount.
vi.mock('@kit/nav', async (orig) => ({ ...(await orig<typeof Nav>()), useSearchParam: () => [undefined, () => undefined], useGo: () => () => undefined }));

const system = (kit: string): ProgramRow => ({
  key: 'prog:9', id: '9', scope: 'system', name: kit, kit, state: 'running', exitCode: null, enabled: true, lazy: false, boot: true, policy: null,
  up: 60, port: null, range: null, partsUp: 0, stop: null, ends: null, known: true, attention: false, bucket: 0,
  can: { start: true, stop: true, restart: true, boot: false, portStart: false }, parts: [],
});

async function question(kit: string, act: Confirm['act']): Promise<HTMLElement> {
  bootFixtureCore();
  queryClient.clear();
  render(
    <QueryClientProvider client={queryClient}>
      <Detail computer="atlas"
        row={system(kit)} op={undefined} confirm={{ part: 'p', key: 'prog:9', act, port: null, range: false }}
        onAct={vi.fn()} onConfirm={vi.fn()} onCancelConfirm={vi.fn()} onCheck={vi.fn()} onDismiss={async () => false}
      />
    </QueryClientProvider>,
  );
  const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
  expect(within(dialog).getByText(interpolate(strings['ask.body'], { name: kit, computer: 'atlas' }))).toBeInTheDocument();
  return dialog;
}

describe('the question before a system program stops', () => {
  it('the daemon: says what depends on it and that this page cannot start it again', async () => {
    const box = within(await question('daemon', 'stop'));
    expect(box.getByText(strings['dep.daemon'])).toBeInTheDocument();
    expect(box.getByText(strings['ask.footDaemon'])).toBeInTheDocument();
    expect(box.queryByText(strings['ask.foot'])).toBeNull();
  });

  it('another system program can be started again from this page', async () => {
    const box = within(await question('notes', 'stop'));
    expect(box.getByText(strings['dep.notes'])).toBeInTheDocument();
    expect(box.getByText(strings['ask.foot'])).toBeInTheDocument();
  });

  it('a restart of the daemon says what depends on it, not how to start it again', async () => {
    const box = within(await question('daemon', 'restart'));
    expect(box.getByText(strings['dep.daemon'])).toBeInTheDocument();
    expect(box.queryByText(strings['ask.restartFoot'])).toBeNull();
    expect(box.queryByText(strings['ask.foot'])).toBeNull();
  });
});
