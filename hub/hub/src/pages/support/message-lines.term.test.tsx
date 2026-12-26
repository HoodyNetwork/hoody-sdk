// A message and a ticket's status in a terminal, drawn alone:
// - the body is read whole, as on the web: an id that a line break splits is masked, never drawn as two halves;
// - a link stays in its sentence on each line;
// - beside a long title the status keeps its one line (the title gives way), as the kit's status pill does.
import { afterEach, expect, test } from 'bun:test';
import { autolink } from '@kit';
import { Box, Text } from '@term/prim';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import type { Message, Ticket } from './logic';
import { MessageItem } from './parts/Message.term';
import { TicketStatus } from './parts/Status.term';

let t: TestTerm | null = null;
afterEach(async () => {
  await (t as unknown as { dispose?: () => Promise<void> } | null)?.dispose?.();
  t = null;
});
const m = (body: string): Message => ({ id: 'aaaaaaaaaaaaaaaaaaaaaaaa', seq: 1, from: 'you', body, createdAt: '2026-11-02T14:00:00.000Z' }) as Message;

test('an id that a line break splits is masked whole, as the web masks it', async () => {
  const body = 'My key is 0123456789ab\ncdef01234567 please check';
  expect(autolink(body)).toBe('••••');
  t = await drawTest(<MessageItem m={m(body)} />, { width: 80, height: 10 });
  const frame = await t.settle();
  expect(frame, frame).not.toContain('0123456789ab');
  expect(frame, frame).not.toContain('cdef01234567');
});

test('an id written in one piece is cut short, and the rest of the message stays readable', async () => {
  t = await drawTest(<MessageItem m={m('Computer 0123456789abcdef01234567 does not start.')} />, { width: 80, height: 10 });
  const frame = await t.settle();
  expect(frame, frame).toContain('Computer 0123…4567 does not start.');
  expect(frame, frame).not.toContain('0123456789ab');
});

test('a body with a link: each line in order, the link inside its sentence', async () => {
  t = await drawTest(<MessageItem m={m('First line.\nOpen https://docs.hoody.com/domains to read more.\n\nLast line.')} />, { width: 80, height: 10 });
  const lines = (await t.settle()).split('\n').map((l) => l.trimEnd());
  const at = (x: string) => lines.findIndex((l) => l.includes(x));
  expect(at('First line.'), lines.join('\n')).toBeGreaterThan(-1);
  expect(lines[at('First line.') + 1], lines.join('\n')).toContain('Open https://docs.hoody.com/domains ⇗ to read more.');
  expect(at('Last line.'), lines.join('\n')).toBe(at('First line.') + 3);
});

const TICKET = { id: 'bbbbbbbbbbbbbbbbbbbbbbbb', subject: 'x', category: 'computers', status: 'open', terminal: false, unread: false, createdAt: '2026-11-01T00:00:00Z', lastMessageAt: '2026-11-01T00:00:00Z', closedAt: null, reopenable: false } as unknown as Ticket;
const TITLE = 'Computer will not start after the resize to four gigabytes and the console shows nothing at all';

test('beside a long title the status stays on one line', async () => {
  t = await drawTest(
    <Box dir="column" width={60}>
      <Box dir="row" gap={2} shrink={1}>
        <Text bold>{TITLE}</Text>
        <TicketStatus ticket={TICKET} />
      </Box>
    </Box>,
    { width: 60, height: 8 },
  );
  const frame = await t.settle();
  expect(frame, frame).toContain('◷ Waiting for support');
});
