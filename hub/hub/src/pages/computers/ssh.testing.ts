// For tests: the SSH window of an opened computer (parts/Drawers.tsx SshDrawer), opened from the computer's head, which stands
// over every place.
import { within } from '@testing-library/react';
import { screen, userEvent } from '@app/testing';
import { interpolate } from '@kit';
import strings from './strings.en.json';

/** The head's press beside the SSH address: Change, or Add a key. */
export async function pressKey(name: string, wait: { timeout: number } = { timeout: 8000 }): Promise<void> {
  const says = [strings['ssh.head.changeName'], strings['ssh.head.addName']].map((x) => interpolate(x, { name }));
  await userEvent.click(await screen.findByRole('button', { name: (said) => says.includes(said) }, wait));
}

/** The window of `name`, with its key field shown: a computer that has a key shows the field behind Change key. */
export async function openKeyWindow(name: string, wait?: { timeout: number }): Promise<HTMLElement> {
  await pressKey(name, wait);
  const d = await screen.findByRole('dialog', { name: interpolate(strings['sshd.title'], { name }) });
  const change = within(d).queryByRole('button', { name: strings['ssh.key.replace'] });
  if (change) await userEvent.click(change);
  return d;
}

const WAYS = { cli: 'Hoody CLI', key: strings['ssh.fact.key'], gateway: strings['ssh.gateway.title'] };

/** Access, with its SSH row opened: the section of SSH, on the key (`way`: on another one, or null as it opens by itself). */
export async function openSshSection(wait: { timeout: number } = { timeout: 20000 }, way: keyof typeof WAYS | null = 'key'): Promise<HTMLElement> {
  // The head's own presses about SSH start with other words.
  const row = await screen.findByRole('button', { name: /^SSH\b/ }, wait);
  if (row.getAttribute('aria-expanded') !== 'true') await userEvent.click(row);
  const section = document.getElementById('connect-ssh');
  if (!section) throw new Error('the SSH row of Access opened no section');
  if (way) await userEvent.click(within(section).getByRole('radio', { name: WAYS[way] }));
  return section;
}

/** Chooses one of the two ways that need no key; its block of commands. */
export async function openSshWay(section: HTMLElement, way: 'cli' | 'gateway'): Promise<HTMLElement> {
  await userEvent.click(within(section).getByRole('radio', { name: WAYS[way] }));
  return within(section).findByRole('figure');
}
