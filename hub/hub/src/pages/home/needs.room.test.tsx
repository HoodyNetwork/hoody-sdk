// Needs you: a server whose disk is almost full is one line, with the way to a computer on it.
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@app/testing';
import { needsItems, needsSignature, type NeedsInput } from './logic';
import { NeedsYou } from './parts/NeedsYou';

vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, usePageLink: (id: string) => ({ kind: 'hub', href: `/${id}` }) };
});

const items = (rooms: NeedsInput['rooms']) => needsItems({ botsWaiting: undefined, computers: [], held: [], sending: 0, rooms });
const realm = { id: 'all', name: '', all: true };

describe('needs you: the room left on a server', () => {
  it('nothing low or not known: no line', () => {
    expect(items(undefined)).toEqual([]);
    expect(items([])).toEqual([]);
  });

  it('one server: named, with the way to a computer on it', () => {
    render(<NeedsYou realm={realm} items={items([{ level: 'low', server: 'Bright Lynx', handle: 'borealis.00b2' }])} />);
    expect(screen.getByText('Disk almost full on Bright Lynx')).toBeVisible();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/computers?sel=borealis.00b2');
  });

  it('several: one line that counts them', () => {
    const all = items([{ level: 'low', server: 'A' }, { level: 'full', server: 'B' }]);
    expect(all).toHaveLength(1);
    render(<NeedsYou realm={realm} items={all} />);
    expect(screen.getByText('2 servers have little or no disk space left')).toBeVisible();
  });

  it('is said again when low becomes full', () => {
    expect(needsSignature(items([{ level: 'low', server: 'A' }]))).not.toBe(needsSignature(items([{ level: 'full', server: 'A' }])));
  });
});
