// The question before a link to a computer without access rules is copied: once for each computer, never where rules stand, and nothing
// is on the clipboard before the yes.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { ActionMenu } from '../overlays/Overlays';
import { LinkAsk, useLinkAsk } from './LinkAsk';
import strings from './path.strings.en.json';

const go = vi.hoisted(() => vi.fn());
vi.mock('../nav', async (whole) => ({ ...await whole<typeof import('../nav')>(), useGo: () => go }));

beforeEach(() => { boot(); go.mockClear(); });

function Place({ id, who }: { id: string; who: 'open' | 'rules' | null }) {
  const q = useLinkAsk({ id, name: 'atlas' }, who);
  return <><ActionMenu label="More" items={[q.guard({ id: 'link', label: 'Copy link', copy: `https://x.invalid/${id}`, onAction: () => undefined })]} />{q.asks && <LinkAsk {...q.asks} />}</>;
}
const press = async (user: ReturnType<typeof userEvent.setup>) => { await user.click(screen.getByRole('button', { name: 'More' })); await user.click(await screen.findByRole('menuitem', { name: /^Copy link/ })); };
const clip = () => navigator.clipboard.readText();

it('asks first, copies on the yes, and does not ask for that computer again', async () => {
  const user = userEvent.setup();
  render(<Place id={'a'.repeat(24)} who="open" />);
  await press(user);
  expect((await screen.findByRole('alertdialog')).textContent).toContain('read, change and delete all files on atlas');
  expect(screen.getByRole('button', { name: strings['link.ask.rules'] }).hasAttribute('data-dialog-primary')).toBe(true);
  expect(await clip()).toBe('');
  await user.click(screen.getByRole('button', { name: strings['link.ask.yes'] }));
  await waitFor(async () => expect(await clip()).toBe(`https://x.invalid/${'a'.repeat(24)}`));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  await press(user);
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

it('a no copies nothing and is asked again', async () => {
  const user = userEvent.setup();
  render(<Place id={'b'.repeat(24)} who="open" />);
  await press(user);
  await user.click(await screen.findByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(await clip()).toBe('');
  await press(user);
  expect(await screen.findByRole('alertdialog')).toBeTruthy();
});

it('the main button leads to the access rules and copies nothing', async () => {
  const user = userEvent.setup();
  render(<Place id={'d'.repeat(24)} who="open" />);
  await press(user);
  await user.click(await screen.findByRole('button', { name: strings['link.ask.rules'] }));
  expect(go).toHaveBeenCalledExactlyOnceWith(`/computers?sel=${encodeURIComponent(`atlas.${'d'.repeat(12)}`)}&tab=permissions`);
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(await clip()).toBe('');
});

it('asks too where it is not known who can open it, in words that say so, and a yes to that is none to an open computer', async () => {
  const user = userEvent.setup(), id = 'e'.repeat(24);
  const place = render(<Place id={id} who={null} />);
  await press(user);
  expect((await screen.findByRole('alertdialog')).textContent).toContain("can't tell who can open atlas now");
  expect(await clip()).toBe('');
  await user.click(screen.getByRole('button', { name: strings['link.ask.yes'] }));
  await waitFor(async () => expect(await clip()).toBe(`https://x.invalid/${id}`));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  await press(user);
  expect(screen.queryByRole('alertdialog')).toBeNull();
  // The entry said "Copied" in the menu, which stays open for it.
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  place.rerender(<Place id={id} who="open" />);
  await press(user);
  expect((await screen.findByRole('alertdialog')).textContent).toContain('read, change and delete all files on atlas');
});

it('asks nothing where rules stand', async () => {
  const user = userEvent.setup();
  render(<Place id={'c'.repeat(24)} who="rules" />);
  await press(user);
  await waitFor(async () => expect(await clip()).toBe(`https://x.invalid/${'c'.repeat(24)}`));
  expect(screen.queryByRole('alertdialog')).toBeNull();
});
