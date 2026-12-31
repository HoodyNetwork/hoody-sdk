// Vitest: a disc of a stopped VM is changed by sending the list of all its drives, so the VM is read again at the press and
// the list is built from that answer: what somebody else changed in another drive stays. A drive that holds another disc than
// the one the person was asked about is left alone, and so is a VM that cannot be read.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { pressOffline } from '@app/testing.offline';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { interpolate } from '@kit';
import forms from '@kit/forms/forms.strings.en.json';
// fixtures.ts first: it imports the VM fixture files and calls their states().
import { world } from './fixtures';
import { changeLog, freshVms, resetChangeFixtures, updateRule } from './fixtures.ports';
import { vmQ } from './data';
import page from './page';
import strings from './strings.en.json';
import { chooseFile } from './testing.file';

vi.setConfig({ testTimeout: 45000 });
const WAIT = { timeout: 10000 };
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}): string =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key]);
const pause = (ms = 500) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const FIRST = '/isos/first.iso', SECOND = '/isos/second.iso', NEWER = '/isos/newer.iso';

let spec: { cdroms: (string | null)[] };
beforeAll(async () => { await import('./view'); }, 180000);
beforeEach(async () => {
  resetChangeFixtures();
  const vms = freshVms();
  spec = vms.find((v) => v.name === 'win11')!.spec as typeof spec;
  spec.cdroms = [FIRST, SECOND];
  await renderPage(page, { path: '/vms/win11?tab=storage', rules: [updateRule(vms), ...world({ vms })] });
});

/** Opens the menu of drive `n` and chooses `item`. */
async function choose(n: number, item: 'storage.disc.eject' | 'storage.disc.change') {
  const list = await screen.findByRole('list', { name: say('storage.discs.label', { vm: 'win11' }) }, WAIT);
  const row = within(list).getByText(new RegExp(`^${say('storage.slot', { n })}`)).closest('li') as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: /more actions/i }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings[item]}`) }, WAIT));
}
const askEject = async () => {
  await choose(1, 'storage.disc.eject');
  const q = await screen.findByRole('alertdialog', undefined, WAIT).catch(() => screen.findByRole('dialog', undefined, WAIT));
  return within(q).getByRole('button', { name: strings['storage.disc.eject'] });
};
const noQuestion = () => waitFor(() => expect(screen.queryByText(strings['storage.disc.ejectBodyStopped'])).toBeNull(), WAIT);

it('Eject keeps the disc somebody else put into another drive meanwhile', async () => {
  const yes = await askEject();
  spec.cdroms = [FIRST, NEWER];
  await userEvent.click(yes);
  await waitFor(() => expect(changeLog).toHaveLength(1), WAIT);
  expect(changeLog[0]!.body).toEqual({ cdroms: [null, NEWER] });
});

it('Eject of a drive that holds another disc by now sends nothing and says so', async () => {
  const yes = await askEject();
  spec.cdroms = [NEWER, SECOND];
  await userEvent.click(yes);
  await noQuestion();
  await pause();
  expect(changeLog).toEqual([]);
  expect(screen.getAllByText(new RegExp(forms['outcome.staleShort'])).length).toBeGreaterThan(0);
});

it('the open question closes when the page reads another disc in that drive', async () => {
  await askEject();
  spec.cdroms = [NEWER, SECOND];
  await act(async () => void (await vmQ.invalidate()));
  await noQuestion();
  expect(changeLog).toEqual([]);
});

it('a disc put into one drive keeps what somebody else changed in the other', async () => {
  await choose(1, 'storage.disc.change');
  const d = await screen.findByRole('dialog', { name: say('storage.disc.title', { n: 1, vm: 'win11' }) }, WAIT);
  expect(d).toHaveTextContent(interpolate(strings['storage.disc.path.help'], { name: 'atlas' }));
  await chooseFile(d, strings['storage.disc.path'], '/isos/mine.iso');
  spec.cdroms = [FIRST, NEWER];
  await userEvent.click(within(d).getByRole('button', { name: strings['storage.disc.go'] }));
  await waitFor(() => expect(changeLog).toHaveLength(1), WAIT);
  expect(changeLog[0]!.body).toEqual({ cdroms: ['/isos/mine.iso', NEWER] });
});

it('pressed without a connection: refused at once, and nothing goes out when the connection is back', async () => {
  const yes = await askEject();
  const said = await pressOffline(() => userEvent.click(yes), () => screen.queryAllByText(new RegExp(forms['outcome.notSent'])).length);
  expect(changeLog).toEqual([]);
  expect(said).toBeGreaterThan(0);
});
