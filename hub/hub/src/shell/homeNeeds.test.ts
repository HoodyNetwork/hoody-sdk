// Home's number in the menu: what stands under "Needs you" on Home, never what is only new.
import { describe, expect, it } from 'vitest';
import type { ShellData } from './context';
import { homeNeeds } from './homeNeeds';

const data = (x: Partial<ShellData> = {}): ShellData => ({ realms: [], realmId: 'all', computers: [], ...x });
const chat = (sid: string) => ({ computer: 'atlas', id: 'c1', realm: 'r', sid, title: sid });

describe('homeNeeds', () => {
  it('unread notices and nothing that waits: no number', () => {
    expect(homeNeeds(data({ unread: 27 }), 0)?.all).toBe(0);
  });

  it('adds Bots and chats, failed computers and what is due, each once', () => {
    const n = homeNeeds(data({ unread: 27, botsWaiting: 2, waitingChats: [chat('a'), chat('b')], due: { text: 'Pay', href: '/billing' }, needsBeside: 2 }), 1);
    expect(n).toMatchObject({ chats: 4, computers: 1, payments: 1, notices: 0, all: 6, atLeast: false });
  });

  it('a server with a full disk is one more', () => {
    expect(homeNeeds(data({ botsWaiting: 1 }), 0, 1)).toMatchObject({ chats: 1, disks: 1, all: 2 });
  });

  it('a server without auto-renew is no payment', () => {
    const n = homeNeeds(data({ due: { text: 'Turn on auto-renew', href: '/billing', about: 'renew', also: { text: 'Pay', href: '/billing', about: 'payment' } } }), 0);
    expect(n).toMatchObject({ payments: 1, notices: 1, all: 2 });
  });

  it('no number while something has not answered; a lower bound says so', () => {
    expect(homeNeeds(data({ counting: true, botsWaiting: 2 }), 0)).toBeUndefined();
    expect(homeNeeds(data({ bellCounting: true, botsWaiting: 2 }), 0)).toBeUndefined();
    expect(homeNeeds(data({ botsWaiting: 2, chatsAtLeast: true }), 0)?.atLeast).toBe(true);
  });
});
