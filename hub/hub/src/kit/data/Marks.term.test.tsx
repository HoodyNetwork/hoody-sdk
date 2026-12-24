// The row marks in the terminal (Marks.term.tsx).
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | An unread row starts with "•", named by its words and never printing them; a read row keeps that cell blank | 'unread …' |
// | 2 | A small tile is 3 blank cells, its badge stands in it; a header's tile draws nothing | 'tiles …' |
// | 3 | The needs-you mark is a "■" that is hidden from the semantics tree | 'needs …' |
import { expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { semanticsOf, semText } from '../../term/prim/semantics';
import { IconMark, NeedsMark, UnreadMark } from './Marks';

const Row = ({ mark, name }: { mark: ReactNode; name: string }) => <Box dir="row">{mark}<Text>{name}</Text></Box>;
async function draw(el: ReactNode): Promise<{ lines: string[]; tree: string }> {
  const t = await drawTest(<FocusRoot>{el}</FocusRoot>, { width: 40, height: 6 });
  const f = await t.settle();
  const tree = semText(semanticsOf(t.renderer as never));
  t.renderer.destroy();
  return { lines: f.split('\n').map((l) => l.trimEnd()), tree };
}

test('unread and read rows start on one column; the word is a name, never printed', async () => {
  const { lines, tree } = await draw(<><Row mark={<UnreadMark unread />} name="Ada" /><Row mark={<UnreadMark unread={false} />} name="Ada" /><Row mark={<UnreadMark unread label="New reply" />} name="Ada" /></>);
  expect(lines.slice(0, 3)).toEqual(['•Ada', ' Ada', '•Ada']);
  expect(tree).toContain('Unread');
  expect(tree).toContain('New reply');
});

test('tiles: a small one is blank cells or its badge, a header\'s is nothing', async () => {
  const { lines } = await draw(<><Row mark={<IconMark icon="files" tone="warn" />} name="a" /><Row mark={<IconMark icon="files" badge={<UnreadMark unread />} />} name="b" /><Row mark={<IconMark icon="files" size="md" />} name="c" /></>);
  expect(lines.slice(0, 3)).toEqual(['   a', '•  b', 'c']);
});

test('needs you: a square, hidden from the semantics tree', async () => {
  const { lines, tree } = await draw(<Row mark={<NeedsMark />} name="Chief" />);
  expect(lines[0]).toBe('■Chief');
  expect(tree).toContain('Chief');
  expect(tree).not.toContain('■');
});
