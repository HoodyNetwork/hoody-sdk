import { expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { firstPicture } from './FirstPicture';
import type { Stage } from './logic';
import page from './page';
import strings from './strings.en.json';

const drawn = (stage: unknown) => firstPicture(stage as Stage);

it.each([
  { kind: 'blocked', why: 'waiting' }, { kind: 'blocked', why: 'capacity' }, { kind: 'planSetup' }, { kind: 'looking' }, { kind: 'shared' },
  { kind: 'loading' }, { kind: 'unread' }, { kind: 'choose', mode: 'unavailable' }, { kind: 'reserved', paid: true },
  { kind: 'unknown', computer: {} }, { kind: 'elsewhere' },
])('draws nothing where no free server and no computer is known: %o', (stage) => {
  expect(drawn(stage)).toBeNull();
});

it('draws what the stage proves', () => {
  expect(drawn({ kind: 'reserved' })).toBe('firstreserved');
  expect(drawn({ kind: 'making', computer: { work: 'add' } })).toBe('firstadded');
  expect(drawn({ kind: 'making', computer: { work: 'start' } })).toBe('firststarting');
  expect(drawn({ kind: 'ready', computer: {} })).toBe('firstready');
  expect(drawn({ kind: 'stopped', computer: {} })).toBe('firststopped');
  expect(drawn({ kind: 'failed', computer: {} })).toBe('firstfailed');
});

it('stands once in the card, with nothing to read out', async () => {
  await renderPage(page, { state: 'ready', realm: 'all' });
  await screen.findByRole('link', { name: strings['action.open'] });
  const pictures = document.querySelectorAll('[data-pictured] [data-illus]');
  expect([...pictures].map((x) => [x.getAttribute('data-illus'), x.getAttribute('alt')])).toEqual([['firstready', '']]);
});
