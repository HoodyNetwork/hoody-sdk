// Storage & snapshots, the disk: the place formats bytes, so it gets the disk reading in bytes and shows the same size the
// read sends (never a gigabyte count read as bytes). Whoever opens the place asks for it: no usage switch first.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { formatBinaryBytes, interpolate } from '@kit';
import { computers } from './fixtures';
import { handleOf } from './logic';
import page from './page';
import own from './parts/inside/storage/strings.en.json';

const GB = 1024 ** 3; // the fixture sends the computer's disk bytes in 1024s (fixtures.ts DISK_GB)
const LONG = { timeout: 20000 };
const at = (c: (typeof computers)[number]) => `/computers?sel=${encodeURIComponent(handleOf(c))}&tab=storage`;

describe('computers: the disk in Storage & snapshots', () => {
  it('names the disk in real sizes, as the stats read sends them', async () => {
    const i = computers.findIndex((x) => x.status === 'running');
    await renderPage(page, { path: at(computers[i]!) });
    // The page's sample answer for this computer: (12.4 + its place) GB used of its own disk (the size every place shows), in bytes.
    const used = (12.4 + i) * GB;
    const total = computers[i]!.server!.specs!.disk_gb! * GB;
    // A size keeps its number and its unit together with a space that does not break; the search reads plain spaces.
    const plain = (words: string) => words.replace(/\s/g, ' ');
    expect(await screen.findByText(plain(interpolate(own['disk.of'], { used: formatBinaryBytes(used), total: formatBinaryBytes(total) })), undefined, LONG)).toBeInTheDocument();
    expect(screen.getByText(plain(interpolate(own['disk.left'], { size: formatBinaryBytes(total - used) })))).toBeInTheDocument();
  }, 60000);

  it('a stopped computer has no reading: it says how to get one, and no figure of use', async () => {
    const cedar = computers.find((x) => x.name === 'cedar')!;
    await renderPage(page, { path: at(cedar) });
    expect(await screen.findByText(interpolate(own['disk.off'], { name: 'cedar' }), undefined, LONG)).toBeInTheDocument();
    expect(screen.queryByText(/ of .* used$/)).toBeNull();
  }, 60000);
});
