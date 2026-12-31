// The window of a link to one file: nothing is made by opening it, it says who can open the link and until when, a lost answer is never sent
// again, and a link can be taken back.
import { fixtureWorld, type FixtureRule } from '@core';
import { isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type { PageManifest } from '@kit/page';
import { CanOneFile } from '@kit/path/oneFile';
import { closeOneFile, openOneFile } from '@kit/path/oneFileAsk';
import { useState } from 'react';
import { beforeEach, expect, it } from 'vitest';
import { OneFileSlot } from '@shell/OneFileSlot';
import { linkWhoStrings as whoWords, openToAll, privateRules } from '../../computers/fixtures.links';
import files from '../page';
import { oneFileRules, oneFileSends, oneFileTakes, resetOneFile } from './fixtures';
import strings from './oneFile.strings.en.json';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };

function Place() {
  const [can, setCan] = useState<boolean | null>(null);
  return <><CanOneFile target={target} onCan={setCan} /><p>can: {String(can)}</p><OneFileSlot /></>;
}
const page = { ...files, load: () => Promise.resolve({ default: Place }) } as PageManifest;
const draw = (...rules: FixtureRule[]) => renderPage(page, { rules });
const open = async (path = '/srv/report.pdf') => { openOneFile({ target, name: 'atlas', path }); return screen.findByRole('dialog', { name: strings.title }); };
const make = (d: HTMLElement) => within(d).getByRole('button', { name: strings.make });

// What the test before asked for is closed first: else its window stands there when the next one draws.
beforeEach(() => { closeOneFile(); resetOneFile(); });

it('says who can open it, makes the link on the press alone, and shows its address and its end', async () => {
  await draw(...oneFileRules(), ...openToAll);
  const d = await open();
  expect(await within(d).findByText(whoWords.anyone)).toBeInTheDocument();
  await waitFor(() => expect(isOff(make(d))).toBe(false));
  expect(oneFileSends).toEqual([]);
  await userEvent.click(within(d).getByRole('radio', { name: strings['lasts.hour'] }));
  const before = Date.now();
  await userEvent.click(make(d));
  const mine = await within(d).findByRole('region', { name: strings.mine });
  expect(within(mine).getAllByRole('button', { name: 'Take back the link to report.pdf' })).toHaveLength(1);
  expect(within(mine).getByText(strings.new)).toBeInTheDocument();
  expect(within(mine).getByRole('button', { name: strings.copy })).toHaveTextContent(strings.copy);
  expect(mine.textContent).toContain('quiet-otter-k2m9.sg-1.computers.example.test');
  expect(oneFileSends).toHaveLength(1);
  const sent = oneFileSends[0] as { file_path: string; file_id: string; expires_at: string };
  expect(sent).toMatchObject({ computer_id: atlas.id, program: 'file-link', file_path: '/srv/report.pdf', file_id: 'id-of-/srv/report.pdf' });
  expect(Math.abs(Date.parse(sent.expires_at) - before - 3_600_000)).toBeLessThan(60_000);
});

it('on a private computer it says that nobody can open it, and leads to the rules', async () => {
  await draw(...oneFileRules(), ...privateRules);
  const d = await open();
  expect(await within(d).findByText(whoWords.nobody)).toBeInTheDocument();
  expect(within(d).getByRole('link', { name: strings.rules }).getAttribute('href')).toContain('tab=permissions');
});

it('a link is taken back, and links to other files stand apart', async () => {
  await draw(...oneFileRules('ok', ['/srv/report.pdf', '/srv/plan.docx']), ...openToAll);
  const d = await open();
  expect(await within(d).findByRole('list', { name: 'Links to other files on atlas' })).toBeInTheDocument();
  await userEvent.click(within(d).getByRole('button', { name: 'Take back the link to report.pdf' }));
  await waitFor(() => expect(within(d).queryByRole('region', { name: strings.mine })).toBeNull());
  expect(within(d).getByRole('button', { name: 'Take back the link to plan.docx' })).toBeInTheDocument();
});

it('a make whose answer got lost is not sent again: Check again finds the link', async () => {
  await draw(...oneFileRules('lost'), ...openToAll);
  const d = await open();
  await waitFor(() => expect(isOff(make(d))).toBe(false));
  await userEvent.click(make(d));
  expect(await within(d).findByText(strings['unsure.make'])).toBeInTheDocument();
  expect(isOff(make(d))).toBe(true);
  await userEvent.click(within(d).getByRole('button', { name: /check again/i }));
  await waitFor(() => expect(within(d).queryByText(strings['unsure.make'])).toBeNull());
  expect(within(d).getByRole('region', { name: strings.mine })).toBeInTheDocument();
  expect(oneFileSends).toHaveLength(1);
});

it('a make that never arrived: a window opened later still says so, and after the warned Stop tracking the link can be made', async () => {
  await draw(...oneFileRules('lostNone'), ...openToAll);
  const first = await open();
  await waitFor(() => expect(isOff(make(first))).toBe(false));
  await userEvent.click(make(first));
  await within(first).findByText(strings['unsure.make']);
  await userEvent.click(within(first).getAllByRole('button', { name: strings.close }).at(-1)!);
  await waitFor(() => expect(screen.queryByRole('dialog', { name: strings.title })).toBeNull());
  const d = await open();
  expect(await within(d).findByText(strings['unsure.make'])).toBeInTheDocument();
  expect(isOff(make(d))).toBe(true);
  await userEvent.click(within(d).getByRole('button', { name: /stop tracking/i }));
  await userEvent.click(await screen.findByRole('button', { name: /stop tracking anyway/i }));
  await waitFor(() => expect(within(d).queryByText(strings['unsure.make'])).toBeNull());
  expect(oneFileSends).toHaveLength(1);
  await waitFor(() => expect(isOff(make(d))).toBe(false));
  await userEvent.click(make(d));
  expect(await within(d).findByRole('region', { name: strings.mine })).toBeInTheDocument();
  expect(oneFileSends).toHaveLength(2);
});

it('a take-back that never arrived: Check again proves nothing, then it can be sent anew', async () => {
  await draw(...oneFileRules('lostTake', ['/srv/report.pdf']), ...openToAll);
  const d = await open();
  const take = () => within(d).getByRole('button', { name: 'Take back the link to report.pdf' });
  await within(d).findByRole('region', { name: strings.mine });
  await userEvent.click(take());
  const said = strings['unsure.take'].replace('{{file}}', 'report.pdf');
  expect(await within(d).findByText(said)).toBeInTheDocument();
  expect(isOff(take())).toBe(true);
  expect(within(d).queryByRole('button', { name: strings['take.again'] })).toBeNull();
  await userEvent.click(within(d).getByRole('button', { name: /check again/i }));
  await userEvent.click(await within(d).findByRole('button', { name: strings['take.again'] }));
  await waitFor(() => expect(within(d).queryByRole('region', { name: strings.mine })).toBeNull());
  expect(within(d).queryByText(said)).toBeNull();
  expect(oneFileTakes).toHaveLength(2);
  expect(oneFileTakes[1]).toBe(oneFileTakes[0]);
});

it('the limit is said in plain words', async () => {
  await draw(...oneFileRules('full'), ...openToAll);
  const d = await open();
  await waitFor(() => expect(isOff(make(d))).toBe(false));
  await userEvent.click(make(d));
  expect(await within(d).findByText(strings.full)).toBeInTheDocument();
});

it('a file that can have no link says why, and there is nothing to press', async () => {
  await draw(...oneFileRules(), ...openToAll);
  const d = await open('/home/ada/hosts-link');
  await waitFor(() => expect(d.textContent).toContain(strings['no.kind']));
  expect(within(d).queryByRole('button', { name: strings.make })).toBeNull();
});

it.each([['ok', 'true'], ['off', 'false'], ['oldFiles', 'false']] as const)('server and Files: %s, offered: %s', async (mode, can) => {
  await draw(...oneFileRules(mode));
  await waitFor(() => expect(screen.getByText(/^can:/).textContent).toBe(`can: ${can}`));
});
