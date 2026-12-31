// Vitest: an app nobody named and a chat without a title get a name a person knows, never a blank or a bare number when one is known.
import { describe, expect, it } from 'vitest';
import { channelOf, givenName, renameOf } from './data';

const wire = (more: Record<string, unknown> = {}) => ({
  id: 'ch-1', kind: 'telegram', label: '', state: 'running', effective: {}, identity: { name: 'Atlas helper', username: 'atlas_bot' },
  principals: [{ id: 'p1', platform_user: '5151001', name: 'Ana', rights: ['chat'], owner: true }, { id: 'p2', platform_user: '5151002', name: '', rights: ['chat'] }],
  chats: [], ...more,
});
const chat = (more: Record<string, unknown>) => channelOf(wire({ chats: [{ id: 'c1', kind: 'dm', platform_chat: '5151001', title: '', state: 'approved', ...more }] })).chatRows[0]?.title;

describe('the name of an app', () => {
  it('is the one given, else its bot\'s name, its address, or the app', () => {
    expect(channelOf(wire({ label: 'Support' })).label).toBe('Support');
    expect(channelOf(wire()).label).toBe('Atlas helper');
    expect(channelOf(wire({ identity: { name: '', username: 'atlas_bot' } })).label).toBe('@atlas_bot');
    expect(channelOf(wire({ kind: 'slack', identity: undefined })).label).toBe('Slack');
  });
});

describe('a rename', () => {
  it('is asked for only by typing, never by a name that stands in for a blank one, also when that name arrives later', () => {
    const before = channelOf(wire({ identity: undefined })), after = channelOf(wire());
    expect([before.label, after.label]).toEqual(['Telegram', 'Atlas helper']);
    expect([givenName(before), givenName(after)]).toEqual(['', '']);
    for (const c of [before, after]) expect([renameOf(c, null), renameOf(c, ''), renameOf(c, ' ')]).toEqual([null, null, null]);
    expect(renameOf(after, ' Help desk ')).toBe('Help desk');
    const spaced = channelOf(wire({ label: 'Support ' }));
    expect([renameOf(spaced, 'Support'), renameOf(spaced, 'Help')]).toEqual([null, 'Help']);
  });
});

describe('the name of a direct message', () => {
  it('is its title, else the person it is with', () => {
    expect(chat({ title: 'Ana B.' })).toBe('Ana B.');
    expect(chat({})).toBe('Ana');
    expect(chat({ title: '5151001' })).toBe('Ana');
    expect(chat({ platform_chat: 'D0X', requested_by: 'p1' })).toBe('Ana');
  });

  it('stays without one when the person has no name or is not known, and a group is never named after a person', () => {
    expect(chat({ platform_chat: '5151002' })).toBe('');
    expect(chat({ platform_chat: '999' })).toBe('');
    expect(chat({ kind: 'group' })).toBe('');
  });
});
