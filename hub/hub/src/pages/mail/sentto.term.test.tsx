// The Sent list in a terminal: its first column is To, as on the web. 80x24 and 120x40 both draw the table: beside the
// rail, 120 columns leave room for To, Subject and When. The first recipient shows bare under the To header, "+4" stays
// after it when more went (the address is cut, the count never), and "Bcc:" marks a Bcc-only email. Delivery (Bounced,
// Failed, Held) has no room at either size; its filter and the opened email say it.
// Fixture: m0012 one recipient, m0023 three of five, m0034 Bcc only, m0045 not known.
// Words are read from the files on disk: the terminal app writes its own wording into the imported string tables.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';

const SRC = path.resolve(import.meta.dir, '../..');
const web = JSON.parse(readFileSync(path.join(SRC, 'pages/mail/strings.en.json'), 'utf8')) as Record<string, string>;

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 10 && !ok(); i++) await s!.settle();
}
const linesWith = (text: string): string[] => s!.frame.split('\n').filter((l) => l.includes(text));

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`Sent at ${cols}x${rows}: To first, +N kept, Bcc: said`, async () => {
    s = await renderPage({ page: 'mail', cols, rows, path: '/mail?box=sent' });
    await until(() => s!.frame.includes('billing@acme'));
    expect(linesWith(web['col.subject']!).some((l) => l.includes(` ${web['col.to']!} `) && !l.includes(` ${web['col.from']!} `)), s.frame).toBe(true);
    expect(linesWith('team@acme').some((l) => l.includes(web['list.others']!.replace('{{others}}', '4'))), s.frame).toBe(true);
    // Under the To header the cell is bare; only a list row, which has no header, says "To …".
    const said = web['reader.sentTo']!.replace('{{who}}', 'billing@acme');
    expect(linesWith('billing@acme').some((l) => l.includes(said)), s.frame).toBe(false);
    expect(s.frame, s.frame).toContain(web['list.bccFirst']!.replace('{{first}}', '').trim());
  }, 240_000);
}
