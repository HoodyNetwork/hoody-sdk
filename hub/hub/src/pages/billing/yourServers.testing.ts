// For the tests of "Your servers" on Wallet & usage as a list (up to nine servers): each server's name is a button that opens
// it, and its auto-renew switch stands in the opened part. Only one server is open at a time.
import { isOff, screen, userEvent, waitFor, within } from '@app/testing';
import strings from './strings.en.json';

const T = { timeout: 20_000 };
/** The names of the list, top to bottom, once it is read. */
const heads = async (): Promise<HTMLElement[]> => {
  const box = await screen.findByRole('region', { name: strings['subs.heading'] }, T);
  let out: HTMLElement[] = [];
  await waitFor(() => {
    out = within(box).getAllByRole('heading', { level: 3 }).map((h) => within(h).getByRole('button'));
    if (out.length === 0) throw new Error('no server in the list yet');
  }, T);
  return out;
};
const nameOf = (head: HTMLElement) => head.textContent?.trim() ?? '';

/** The server's row: what is seen of it while it is closed. */
export async function rowOf(name: string): Promise<HTMLElement> {
  const head = await screen.findByRole('button', { name }, T);
  return head.closest('li') as HTMLElement;
}

/** The opened part of one server; opens it when it is closed. */
export async function openedOf(name: string): Promise<HTMLElement> {
  const head = (await heads()).find((h) => nameOf(h) === name);
  if (!head) throw new Error(`no server ${name} in the list`);
  if (head.getAttribute('aria-expanded') !== 'true') await userEvent.click(head);
  let part: HTMLElement | null = null;
  await waitFor(() => {
    const now = screen.getByRole('button', { name });
    part = document.getElementById(now.getAttribute('aria-controls') ?? '');
    if (now.getAttribute('aria-expanded') !== 'true' || !part) throw new Error(`${name} is not open yet`);
  }, T);
  return part as unknown as HTMLElement;
}

export interface Renew {
  /** null: words stand in place of the switch, its change is not known. */
  isOn: boolean | null;
  /** Nothing can be pressed. */
  locked: boolean;
  /** Why, in the page's words. */
  says: string;
}
const switchIn = (part: HTMLElement) => within(part).queryByRole('switch', { name: new RegExp(`^${strings['subs.autoRenewFor'].replace('{{name}}', '')}`) });

function readRenew(part: HTMLElement): Renew | null {
  const el = switchIn(part) as HTMLInputElement | null;
  if (el) {
    const said = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
    return { isOn: el.checked, locked: el.disabled || el.getAttribute('aria-disabled') === 'true' || isOff(el), says: said };
  }
  return part.textContent?.includes(strings['servers.unconfirmed']) ? { isOn: null, locked: true, says: strings['servers.unconfirmed'] } : null;
}

export async function renewOf(name: string): Promise<Renew> {
  const x = readRenew(await openedOf(name));
  if (!x) throw new Error(`${name} has no auto-renew setting`);
  return x;
}

/** The servers with an auto-renew setting, by name, in the order of the list. */
export async function renewable(): Promise<string[]> {
  const out: string[] = [];
  for (const name of (await heads()).map(nameOf)) if (readRenew(await openedOf(name))) out.push(name);
  return out;
}

export async function pressRenew(name: string): Promise<void> {
  const el = switchIn(await openedOf(name));
  if (!el) throw new Error(`${name} has no auto-renew switch to press`);
  await userEvent.click(el);
}
