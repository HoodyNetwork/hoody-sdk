// Vitest: the structure of a chat app's settings rows in a browser: closed rows with name and value; an opened one has the
// control and, for a value set here, the way back to the default.
import { render, screen, userEvent } from '@app/testing';
import { useState } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Change, Channel, ChannelChange, ChannelVars } from './data';
import { ChannelSettingsSection, emptyDraft } from './parts/ChatSettings';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const eff = (e: Record<string, [unknown, string]>) => Object.fromEntries(Object.entries(e).map(([k, [value, source]]) => [k, { value, source }]));
const channel: Channel = {
  id: 'ch-x', kind: 'telegram', label: 'X', enabled: true, state: 'running', needsOwner: false, people: 0, chats: 0, homeChat: null, reason: '', principals: [],
  chatRows: [],
  view: {
    settings: { gate_deciders: 'named' },
    effective: eff({
      dm_policy: ['owner', 'default'], group_mode: ['owner_approves', 'default'], gate_deciders: ['named', 'channel'], push_events: [['report'], 'default'], home_chat: [null, 'default'],
    }),
  },
  notes: [],
} as unknown as Channel;

const change = {
  run: async () => ({ outcome: 'done' as const }),
  outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
} as unknown as Change<ChannelChange, ChannelVars>;

function Section() {
  const [draft, setDraft] = useState(emptyDraft);
  return <ChannelSettingsSection channel={channel} change={change} draft={draft} onDraft={setDraft} />;
}

/** The closed rows, each as its name and its value. */
const rows = () => screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-expanded')).map((b) => [...b.querySelectorAll(':scope > span')].map((x) => x.textContent));
const rowOf = (name: string) => screen.getAllByRole('button').find((b) => b.querySelector(':scope > span')?.textContent === name) as HTMLElement;

describe('chat app settings: row structure', () => {
  it('every setting is one closed row, its name and its value, with no line under it on where the value comes from', () => {
    render(<Section />);
    expect(rows()).toContainEqual([strings['set.n.dm_policy'], strings['set.v.dm_policy.owner']]);
    expect(rows()).toContainEqual([strings['set.n.gate_deciders'], strings['set.v.gate_deciders.named']]);
    expect(screen.queryAllByRole('button', { expanded: true })).toHaveLength(0);
    for (const from of ['set.from.default', 'set.from.channel'] as const) expect(screen.queryByText(strings[from])).toBeNull();
  });

  it('the way back to the default stands in the opened row of a value set here, and in no other', async () => {
    render(<Section />);
    await userEvent.click(rowOf(strings['set.n.dm_policy']));
    expect(screen.queryByRole('button', { name: strings['set.reset'] })).toBeNull();
    await userEvent.click(rowOf(strings['set.n.gate_deciders']));
    expect(screen.getAllByRole('button', { name: strings['set.reset'] })).toHaveLength(1);
  });
});
