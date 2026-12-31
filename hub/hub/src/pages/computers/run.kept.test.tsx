// Vitest: a command typed in the Overview's field and not run is there again after a look at another place or another
// computer, where it never shows. One that ran is not: it is in the history.
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { computers, execSends } from './fixtures';
import page from './page';
import { keptForTests } from './parts/inside/overview/useRun';
import strings from './strings.en.json';

const WAIT = { timeout: 30000 };
const selOf = (name: string): string => `${name}.${computers.find((c) => c.name === name)!.id.slice(-4)}`;
const commandBox = () => screen.findByRole('textbox', { name: strings['run.label'] }, WAIT);

beforeEach(() => keptForTests.commands.clear());

async function open() {
  const r = await renderPage(page, { path: `/computers?sel=${selOf('atlas')}&tab=run` });
  const show = (name: string, tab: string) => act(async () => { await r.router.navigate({ to: page.path as never, search: { sel: selOf(name), tab } as never }); });
  const noBox = () => waitFor(() => expect(screen.queryByRole('textbox', { name: strings['run.label'] })).toBeNull(), WAIT);
  return { show, noBox };
}

describe('computers: a command typed and not run', () => {
  it('is there again after a look at another place', { timeout: 60000 }, async () => {
    const { show, noBox } = await open();
    await userEvent.type(await commandBox(), 'tar czf site.tgz site');
    await show('atlas', 'desktop');
    await noBox();
    await show('atlas', 'overview');
    expect(await commandBox()).toHaveValue('tar czf site.tgz site');
  });

  it('is there again after another computer, and never shows there', { timeout: 60000 }, async () => {
    const { show } = await open();
    await userEvent.type(await commandBox(), 'tar czf site.tgz site');
    await show('borealis', 'run');
    await waitFor(async () => expect(await commandBox()).toHaveValue(''), WAIT);
    await show('atlas', 'overview');
    await waitFor(async () => expect(await commandBox()).toHaveValue('tar czf site.tgz site'), WAIT);
  });

  it('once it ran, it does not come back', { timeout: 60000 }, async () => {
    const { show, noBox } = await open();
    const before = execSends.length;
    await userEvent.type(await commandBox(), 'uptime');
    await userEvent.click(screen.getByRole('button', { name: strings['run.go'] }));
    await waitFor(() => expect(execSends).toHaveLength(before + 1), WAIT);
    await show('atlas', 'desktop');
    await noBox();
    await show('atlas', 'run');
    expect(await commandBox()).toHaveValue('');
  });
});
