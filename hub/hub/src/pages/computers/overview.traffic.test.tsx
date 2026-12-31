// What moves on a computer right now: speeds from two reads of growing counters, and none where a speed would be a guess.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import page from './page';
import { countedOf, trafficOf } from './parts/inside/overview/traffic';
import own from './parts/inside/overview/strings.en.json';

const body = (rx: number, tx: number, read: number, write: number) => ({
  network: [{ name: 'lo', rx_bytes: rx * 9, tx_bytes: tx * 9 }, { name: 'docker0', rx_bytes: rx, tx_bytes: tx }, { name: 'eth0', rx_bytes: rx, tx_bytes: tx }],
  disk: [{ device: '253:0', read_sectors: read, write_sectors: write }, { device: '259:0', read_sectors: read, write_sectors: write }],
});

describe('the speeds', () => {
  it('count the network card and one of two stacked disks, by the time between the reads', () => {
    const got = trafficOf(countedOf(body(1000, 100, 10, 20)), countedOf(body(7000, 400, 16, 80)), 3000);
    expect(got).toEqual({ net: [2000, 100], disk: [1024, 10240] });
  });

  it('are not given after a restart, nor where the computer gives no counters', () => {
    expect(trafficOf(countedOf(body(1000, 100, 10, 20)), countedOf(body(50, 5, 1, 2)), 3000)).toEqual({ net: null, disk: null });
    expect(countedOf({ network: [{ name: 'lo', rx_bytes: 1, tx_bytes: 1 }] })).toEqual({ net: null, disk: null });
    expect(countedOf(null)).toEqual({ net: null, disk: null });
  });
});

it('stand under Show usage, first as measuring, then as figures', async () => {
  await renderPage(page, { path: '/computers?sel=atlas.00a1' });
  await userEvent.click(await screen.findByRole('button', { name: own['where.usage'] }, { timeout: 8000 }));
  expect(await screen.findByText(own['where.net'])).toBeInTheDocument();
  expect(await screen.findByText(/\/s in, .+\/s out$/, undefined, { timeout: 10000 })).toBeInTheDocument();
  expect(screen.getByText(/\/s read, .+\/s written$/)).toBeInTheDocument();
}, 40000);
