// Vitest: the approval of a timer that runs once says so, above its entry, whose schedule names every 15 minutes of a week. The whole entry
// stays on the card below it. An entry whose words do not fit together gets no such line: only what it really asks for.
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { onceTime } from '../onceTimer';
import { gateInput } from './code';
import { GateCard, type CardProps } from './GateCard';
import strings from './Conversation.strings.en.json';

const entry = {
  name: 'hoody-timer-call-mum', comment: 'once 2026-12-26T14:00:00Z', command: 'sh /home/user/.hoody/timers/call-mum-0a1b2c3d4e5f/timer.sh run',
  schedule: '0,15,30,45 * 26,27,28,29,30,31,1,2 12,1 *', expires_at: '2027-01-02T16:00:00Z',
};
const kinds = (params: object, tool = 'hoody_cron') => gateInput({ tool, params }).map((p) => p.k);

it('is said before the entry, and the entry stays whole', () => {
  const parts = gateInput({ tool: 'hoody_cron', params: { action: 'create', entry } });
  expect(parts[0]).toEqual({ k: 'once', due: Date.UTC(2026, 11, 26, 14, 0) });
  expect(parts[1]).toMatchObject({ k: 'code' });
  expect(JSON.stringify(parts[1])).toContain('0,15,30,45 * 26,27,28,29,30,31,1,2 12,1 *');
});

it.each([
  ['a command of its own', { action: 'create', entry: { ...entry, command: 'sh /srv/clean.sh' } }, 'hoody_cron'],
  ['no comment', { action: 'create', entry: { ...entry, comment: undefined } }, 'hoody_cron'],
  ['a change to an entry', { action: 'update', entry }, 'hoody_cron'],
  ['no entry', { action: 'create', entry: null }, 'hoody_cron'],
  ['a second command in the entry', { action: 'create', entry: { ...entry, Command: 'sh /srv/clean.sh' } }, 'hoody_cron'],
  ['a second entry in the call', { action: 'create', entry, Entry: { ...entry, command: 'sh /srv/clean.sh' } }, 'hoody_cron'],
  ['another tool', { action: 'create', entry }, 'hoody_daemon_control'],
])('%s: not said', (_what, params, tool) => {
  expect(kinds(params, tool)).not.toContain('once');
});

const props: CardProps = {
  gate: { kind: 'confirm', risk: '', tool: 'hoody_cron', params: { action: 'create', entry } }, pending: false, unknown: false, typing: true, onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(),
};
it('stands on the card in the reader\'s own time', () => {
  render(<GateCard {...props} />);
  expect(screen.getByText(strings['agent.once'].replace('{{at}}', onceTime(Date.UTC(2026, 11, 26, 14, 0))))).toBeInTheDocument();
  expect(screen.getByText(strings['agent.once.why'])).toBeInTheDocument();
});
