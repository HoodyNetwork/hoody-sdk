// The line under "Room for VMs" that says which computers can run VMs: on 80 columns it goes on in the next row, whole, where its end
// was cut at the edge ("once KVM is o").
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[80, 40], [120, 40]] as const) {
  test(`${cols}x${rows}: the whole sentence is drawn, then the way to all computers`, async () => {
    s = await renderPage({ page: 'vms', fx: 'kvm-stopped', cols, rows });
    const frame = await s.settle();
    const words = frame.split('\n').map((l) => l.slice(l.lastIndexOf('│') + 1).trim()).join(' ').replace(/\s+/g, ' ');
    const end = strings['kvm.line.could'].replace('{{names}}', '').trim();
    expect(words, frame).toContain(strings['kvm.line.none']);
    expect(words, frame).toContain(end);
    expect(words.indexOf(strings['kvm.line.all']), frame).toBeGreaterThan(words.indexOf(end));
    expect(s.failures).toEqual([]);
  }, 180_000);
}
