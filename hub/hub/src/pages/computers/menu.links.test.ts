// A copy-link entry whose link is unknown (no server or proxy domain) is off with its own reason, never a bare disabled
// item. The terminal's is the only one: the agent has no address in the menu (a conversation is the Hub's own).
import { describe, expect, it, vi } from 'vitest';
import type { Translate } from '@kit';
import { fixtureWorld } from '@core';
import { computerMenu } from './parts/menu';
import strings from './strings.en.json';
import type { Computer } from './types';

vi.mock('./urls', () => ({ programUrl: () => '' }));

const tt = ((k: keyof typeof strings) => strings[k]) as Translate<typeof strings>;

describe('computers: copy-link entries without their link', () => {
  it('Copy terminal URL is off with its reason, and no entry copies an agent address', () => {
    const entries = computerMenu(fixtureWorld.computers[0] as unknown as Computer, { has: () => true } as never, true, tt, () => {});
    const e = entries.find((x) => x !== '-' && x.id === 'copyTerminal') as { isDisabled?: boolean; disabledReason?: string };
    expect(e.isDisabled).toBe(true);
    expect(e.disabledReason).toBe(strings['menu.noTerminal']);
    expect(entries.some((x) => x !== '-' && /agent/i.test(String(x.id)))).toBe(false);
  });
});
