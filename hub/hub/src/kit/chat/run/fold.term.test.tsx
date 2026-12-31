// FoldCommand in the terminal: a command wider than a narrow column opens whole on a press, a commit in it is shown as it is, and in the
// one-line name of a list row it is words alone.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { Box } from '@term/prim';
import { routed } from '../../layouts/termHarness';
import { FoldCommand } from './FoldCommand';

let term: TestTerm | null = null;
afterEach(() => { term?.renderer.destroy(); term = null; });

const draw = (text: string, inList = false) =>
  drawTest(routed(() => <Box dir="column" width={24} height={6}><FoldCommand text={text} inList={inList} /></Box>).element, { width: 24, height: 6 });

test('a command of several lines shows the first, and all of them on Enter', async () => {
  term = await draw('set -e\nnpm test');
  let f = await term.settle();
  expect(f).toContain('▸ set -e …');
  expect(f).not.toContain('npm test');
  term.mockInput.pressTab();
  term.mockInput.pressEnter();
  f = await term.settle();
  expect(f).toContain('▾ set -e');
  expect(f).toContain('npm test');
}, 60_000);

test('a command too wide for a narrow column is a press, a short one is words', async () => {
  term = await draw('npm run lint -- --fix src');
  expect(await term.settle()).toContain('▸ npm run lint');
  term.renderer.destroy();
  term = await draw('npm run lint');
  const f = await term.settle();
  expect(f).toContain('npm run lint');
  expect(f).not.toContain('▸');
}, 60_000);

test('a commit in it is shown, not hidden', async () => {
  term = await draw('git show\n41ffb8de17aa41ffb8de17aa');
  await term.settle();
  term.mockInput.pressTab();
  term.mockInput.pressEnter();
  const f = await term.settle();
  expect(f).toContain('41ffb8de17aa41ffb8de17aa');
  expect(f).not.toContain('••••');
}, 60_000);

test('in the name of a list row nothing is pressed', async () => {
  term = await draw('set -e\nnpm test', true);
  const f = await term.settle();
  expect(f).toContain('set -e …');
  expect(f).not.toContain('▸');
}, 60_000);
