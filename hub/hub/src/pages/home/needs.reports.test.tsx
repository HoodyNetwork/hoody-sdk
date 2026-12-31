// drawn: the line's words and where it leads are the drawn strip's.
// Reports nobody has looked at, as one line on Home: after what waits for the person, named when it is one Bot, counted when several,
// and a failed run said as one. News alone is not called "Needs you".
import type { PageManifest } from '@kit/page';
// eslint-disable-next-line no-restricted-imports -- test harness for served links
import { PagesProvider } from '@shell/pageLinks';
import { render, screen } from '@app/testing';
import type { UnseenReport } from '@core';
import { expect, it } from 'vitest';

import { chatLink } from '../ai/links';

const notifications = { id: 'notifications', path: '/notifications' } as unknown as PageManifest;
const ai = { id: 'ai', path: '/ai' } as unknown as PageManifest;
const bots = { id: 'bots', path: '/bots' } as unknown as PageManifest;
import { needsItems, needsSignature } from './logic';
import { NeedsYou } from './parts/NeedsYou';
import strings from './strings.en.json';

const realm = { name: 'Personal', all: false };
const one = (name: string, failed = false): UnseenReport => ({ key: `c1~global~${name.toLowerCase()}`, name, report: { seq: 5, at: 1, title: 'Check', firstLine: 'Done.', failed } });
const items = (reports: UnseenReport[] | undefined, botsWaiting?: number) => needsItems({ botsWaiting, computers: [], held: [], sending: 0, reports });
const draw = (reports: UnseenReport[], waiting?: number) => render(<PagesProvider pages={[bots, notifications]}><NeedsYou items={items(reports, waiting)} realm={realm} /></PagesProvider>);

it('none, or not known, is no line', () => {
  expect(items([])).toEqual([]);
  expect(items(undefined)).toEqual([]);
});

it('one Bot is named, and its line opens its chat', () => {
  draw([one('Digest')]);
  expect(screen.getAllByText('Digest has a new report.').length).toBeGreaterThan(0);
  expect(screen.getByRole('link').getAttribute('href')).toBe(`/bots?sel=${encodeURIComponent('c1~global~digest')}`);
  expect(screen.getByRole('heading', { name: 'New from your Bots' })).toBeTruthy();
  expect(screen.queryByText(strings['needs.title'])).toBeNull();
});

it('several are counted in one line that says how many failed, and lead to the bell\'s page', () => {
  draw([one('Scout', true), one('Digest'), one('Notes')]);
  expect(screen.getAllByText('3 Bots have new reports. 1 run failed.').length).toBeGreaterThan(0);
  expect(screen.getByRole('link').getAttribute('href')).toBe('/notifications');
  expect(screen.getByRole('heading', { name: strings['needs.title'] })).toBeTruthy();
});

it('it stands after what waits for the person, and a later report of the same Bot is said again', () => {
  expect(items([one('Digest')], 2).map((i) => i.key)).toEqual(['bots', 'reports']);
  const later = one('Digest');
  expect(needsSignature(items([one('Digest')]))).not.toBe(needsSignature(items([{ ...later, report: { ...later.report, seq: 6 } }])));
});

it('a resting chat opens directly before the report line', () => {
  const href = chatLink({ computer: 'atlas.1234', realm: 'global', sid: 'saved' });
  const needs = needsItems({ computers: [], held: [], sending: 0, botsWaiting: undefined, chats: [href], reports: [one('Scout')] });
  render(<PagesProvider pages={[ai, bots]}><NeedsYou items={needs} realm={realm} /></PagesProvider>);
  expect(screen.getAllByText('1 chat is waiting for you').length).toBeGreaterThan(0);
  expect(screen.getAllByRole('link')[0]?.getAttribute('href')).toBe(href);
});
