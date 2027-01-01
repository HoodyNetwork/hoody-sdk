// "All is well" over the list of computers stands only when each has said its version and none waits for a restart.
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Heard } from '@kit/states/heardWords';
import type { Computer } from '../../types';

vi.mock('../useStripServers', () => ({ useStripServers: () => [] }));
import { WallLine } from './WallHead';

const computers = ['atlas', 'nova'].map((name, i) => ({ id: String(i).repeat(24), name, status: 'running' })) as unknown as Computer[];
const line = (heard: Heard, ready = false, shown = true) => <WallLine heard={heard} ready={ready} shown={shown} phone={false} computers={computers} whole servers={undefined} />;
const words = () => document.body.textContent ?? '';
const known: Heard = { reading: false, unread: [] };

it('says it when all is known', () => {
  render(line(known));
  expect(words()).toContain('All is well. 2 computers are running');
});

it('while a version is out it says how many run, and that count stays where it is afterwards', () => {
  const { rerender } = render(line({ reading: true, unread: [] }));
  expect(words()).not.toContain('All is well');
  const count = screen.getByRole('link', { name: /2 running/i });
  rerender(line(known));
  expect(count.isConnected).toBe(true);
  expect(words()).not.toContain('All is well');
});

it('a page that is kept behind another one asks nothing meanwhile, and says it again when it is shown again', () => {
  const { rerender } = render(line(known));
  rerender(line({ reading: true, unread: [] }, false, false));
  rerender(line(known));
  expect(words()).toContain('All is well');
});

it('coming back is a new visit: what was waited for before does not keep the sentence away', () => {
  const { rerender } = render(line({ reading: true, unread: [] }));
  rerender(line(known));
  rerender(line({ reading: true, unread: [] }, false, false));
  rerender(line(known));
  expect(words()).toContain('All is well');
});

it('not beside a restart that waits', () => {
  render(line(known, true));
  expect(words()).not.toContain('All is well');
  expect(screen.getByRole('link', { name: /2 running/i })).toBeInTheDocument();
});

it('names the computer that did not say its version', () => {
  render(line({ reading: false, unread: ['nova'] }));
  expect(words()).toContain('nova');
  expect(words()).not.toContain('All is well');
});
