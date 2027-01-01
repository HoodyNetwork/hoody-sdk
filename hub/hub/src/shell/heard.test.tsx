// What needs the person is known only when the chats, the notices and Billing have all answered: the bar's window waits for each of them.
import { render, renderHook, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const none = vi.hoisted(() => ({ unread: [] as string[], unasked: [] as string[], asking: false }));
const data = vi.hoisted(() => ({ now: {} as Record<string, unknown>, chats: none }));
vi.mock('./context', async (load) => ({ ...(await load<object>()), useShellData: () => data.now, useChatsUnheard: () => data.chats }));
import { Needs } from './bar/now/Lists';
import words from './bar/now/strings.en.json';
import { useAnswersHeard, useHeard, useWorkHeard } from './heard';
import top from './strings.en.json';

const computers = [{ id: 'a', name: 'atlas' }, { id: 'b', name: 'nova' }];
beforeEach(() => { data.now = { computers }; data.chats = none; });
const heard = () => renderHook(() => useHeard()).result.current;
const work = () => renderHook(() => useWorkHeard()).result.current;

it.each(['counting', 'bellCounting'])('while "%s" the window does not say that nothing needs the person', (key) => {
  data.now = { computers, [key]: true };
  render(<Needs rows={[]} close={() => {}} />);
  expect(screen.queryByText(words.none)).toBeNull();
});

it('it says so once all of it has answered', () => {
  render(<Needs rows={[]} close={() => {}} />);
  expect(screen.getByText(words.none)).toBeInTheDocument();
});

it('a computer, the notices and Billing that did not answer are named', () => {
  data.now = { computers, chatsAtLeast: true, noticesUnread: true, dueUnknown: true };
  data.chats = { ...none, unread: ['b'] };
  expect(heard()).toMatchObject({ reading: false, unread: ['nova', top['top.notifications']], dueUnread: true });
  render(<Needs rows={[]} close={() => {}} />);
  expect(screen.queryByText(words.none)).toBeNull();
  expect(screen.getByText(/nova/)).toBeInTheDocument();
});

it('of the computers themselves only who does not answer counts, not how many chats there are', () => {
  data.now = { computers, chatsAtLeast: true, noticesUnread: true };
  data.chats = { ...none, unread: ['b'] };
  expect(renderHook(() => useAnswersHeard()).result.current).toEqual({ reading: false, unread: ['nova'] });
});

it('the list of computers failed: that is said, never that there is nothing', () => {
  data.now = { computers: [], computersRead: 'unknown' };
  expect(work().unread).toEqual([top['bottom.computers']]);
  render(<Needs rows={[]} close={() => {}} />);
  expect(screen.queryByText(words.none)).toBeNull();
});

it('a list of computers that is on its way is read for as long as the shell waits, then it is named; a new try keeps the name', () => {
  data.now = { computers: [], computersRead: 'loading', counting: true };
  expect(heard()).toMatchObject({ reading: true, unread: [] });
  data.now = { computers: [], computersRead: 'loading', counting: false, chatsAtLeast: true };
  expect(heard()).toMatchObject({ reading: false, unread: [top['bottom.computers']] });
  expect(work().unread).toEqual([top['bottom.computers']]);
  render(<Needs rows={[]} close={() => {}} />);
  expect(screen.queryByText(words.none)).toBeNull();
  expect(screen.getByText(new RegExp(top['bottom.computers']))).toBeInTheDocument();
});

it('more computers than are read: nothing is said of what needs the person, and nothing is called unread', () => {
  data.now = { computers, chatsAtLeast: true };
  data.chats = { ...none, unasked: ['b'] };
  expect(heard()).toMatchObject({ reading: false, unread: [], unsure: true });
  data.now = { computers, computersMore: true };
  data.chats = none;
  expect(heard()).toMatchObject({ reading: false, unread: [], unsure: true });
});

it('a computer that is asked for the first time is waited for, not named', () => {
  data.now = { computers, chatsAtLeast: true };
  data.chats = { ...none, asking: true };
  expect(heard()).toMatchObject({ reading: true, unread: [] });
});

it('who works depends on the chats only, and names the computers that were not asked too', () => {
  data.now = { computers, bellCounting: true, dueUnknown: true, chatsAtLeast: true };
  data.chats = { unread: ['a'], unasked: ['b'], asking: false };
  expect(work()).toMatchObject({ reading: false, unread: ['atlas', 'nova'] });
  expect(work().dueUnread).toBeUndefined();
});
