// Vitest: each message on the Activity log says who sent it and through which door when the agent recorded that. The door and the
// sender's name come from the log row's `sender` (set by the agent's door, never by the page); text from outside is shown plain.
import { renderPage, screen, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { logOf } from './data';
import { DOORS, doorOf, senderWho } from './logic';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = () => renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
const log = async () => within(await screen.findByRole('list', { name: strings['activity.title'] }));

describe('door and sender', () => {
  it('knows the doors the agent names, calls another one "other" and none "direct"', () => {
    expect([...DOORS]).toEqual(['tui', 'openai', 'anthropic', 'mcp', 'voice', 'twilio', 'telegram', 'slack', 'discord']);
    for (const d of DOORS) expect(doorOf(d)).toBe(d);
    expect(doorOf('')).toBe('direct');
    expect(doorOf('carrier-pigeon')).toBe('other');
  });
  it('a key sender is named by the key, a chat app sender by its display name', () => {
    expect(senderWho('key:website widget')).toEqual({ key: true, name: 'website widget' });
    expect(senderWho('Sam')).toEqual({ key: false, name: 'Sam' });
    expect(senderWho('  ')).toEqual({ key: false, name: '' });
    expect(senderWho('key:')).toEqual({ key: false, name: '' });
  });
  it('the key marker is read from the recorded value itself, never from what cleaning leaves', () => {
    // A display name that only looks like the marker once invisible characters or spaces are dropped is a plain name.
    expect(senderWho('\u200bkey:Owner')).toEqual({ key: false, name: 'key:Owner' });
    expect(senderWho('  key:Owner')).toEqual({ key: false, name: 'key:Owner' });
    expect(senderWho('Key:Owner')).toEqual({ key: false, name: 'Key:Owner' });
  });
  it('outside text is made plain, scrubbed of secrets and cut', () => {
    expect(senderWho('a\u0000b\nc\u202ed').name).toBe('a b c d');
    expect(senderWho('key:' + 'x'.repeat(200)).name).toHaveLength(60);
    expect(senderWho('Sam sk-abcdefghijklmnop1234').name).toBe('Sam [hidden]');
    expect(senderWho('key:sk-abcdefghijklmnop1234').name).toBe('[hidden]');
  });
});

describe('the Activity log names who sent each message', () => {
  const rowOf = (el: HTMLElement) => el.closest('li') as HTMLElement;
  it('a chat app message shows the name, and the app as its sign with the sentence', async () => {
    await open();
    const row = rowOf((await (await log()).findAllByText('Sam'))[0]!);
    expect(within(row).getByRole('button', { name: 'Sam wrote this in Telegram' })).toBeTruthy();
    expect(row.querySelectorAll('[data-from="telegram"] svg')).toHaveLength(1);
  });
  it('a message through a key shows the key, and says a program sent it', async () => {
    await open();
    const row = rowOf((await (await log()).findAllByText('Key “my-app chat”'))[0]!);
    expect(within(row).getByRole('button', { name: 'A program sent this with the key “my-app chat”' })).toBeTruthy();
  });
  it("the reader's own message from the Hub has no sign, and \"You\" is there for a screen reader", async () => {
    await open();
    const you = (await (await log()).findAllByText('You'))[0]!;
    expect(you.className).toMatch(/sr/i);
    expect(rowOf(you).querySelector('[data-from]')).toBeNull();
  });
  it("the Bot's reply to a message with no recorded id says nothing of a door", async () => {
    await open();
    const l = await log();
    const reply = rowOf((await l.findAllByText(/I opened a task to read the deploy log/))[0]!);
    expect(reply.querySelector('[data-from]')).toBeNull();
    expect(reply.textContent).not.toMatch(/ · /);
  });
});

describe('reading the sender off the agent\'s log rows', () => {
  const rows = (items: unknown[]) => logOf({ items, has_more: false }).rows;
  it('a user row keeps its door and sender, the name when only that is recorded', () => {
    const [a, b] = rows([
      { seq: 1, role: 'user', text: 'hi', at: 'x', sender: { via: 'telegram', who: 'Sam', ref: { channel: 'c1', chat: '42' } } },
      { seq: 2, role: 'user', text: 'hi', at: 'x', sender: { via: 'slack', name: 'Ana' } },
    ]);
    expect(a?.sender).toEqual({ via: 'telegram', who: 'Sam' });
    expect(b?.sender).toEqual({ via: 'slack', who: 'Ana' });
  });
  it('a stop written in the owner\'s name is a runtime line, not a message: no sender, and the log shows it as a stop', () => {
    const [stop] = rows([{ seq: 1, role: 'user', kind: 'stop', text: '[stop] The owner stopped the Bot.', at: 'x', sender: { via: 'tui', who: '' } }]);
    expect(stop?.kind).toBe('stop');
    expect(stop?.sender).toBeNull();
  });
  it('a plain post, a reply and a runtime row carry no sender, and nothing else of the sender is kept', () => {
    const out = rows([
      { seq: 1, role: 'user', text: 'hi', at: 'x' },
      { seq: 2, role: 'bot', text: 'ok', at: 'x', sender: { via: 'telegram', who: 'Sam' } },
      { seq: 3, role: 'event', text: '[report] done', at: 'x' },
    ]);
    expect(out.map((r) => r.sender)).toEqual([null, null, null]);
    const [kept] = rows([{ seq: 1, role: 'user', text: 'hi', at: 'x', sender: { via: 'openai', who: 'key:w', auth: { secret: 1 }, public: { ip: '203.0.113.5' } } }]);
    expect(Object.keys(kept?.sender ?? {}).sort()).toEqual(['via', 'who']);
  });
});
