// The shared look in the terminal: every part draws its words, a row's press runs, and a state reads without its colour.
import { afterEach, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { semanticsOf, type SemNode } from '../../term/prim/semantics';
import { Button } from '../controls/Button';
import { routed } from '../layouts/termHarness';
import { Area, Areas, EmptyScene, LookPage, PageLead, Reading, Readings, Rows, StateWord, Surface, Term, ThingRow, ThingTiles } from './parts';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

async function draw(page: ReactNode, width = 120, height = 40): Promise<string> {
  const { element } = routed(() => <FocusRoot>{page}</FocusRoot>);
  t = await drawTest(element, { width, height });
  return t.settle();
}
const flat = (n: readonly SemNode[]): SemNode[] => n.flatMap((x) => [x, ...flat(x.children)]);
const roles = (role: string) => flat(semanticsOf(t!.renderer)).filter((s) => s.role === role).map((s) => s.name);

for (const [w, h] of [[120, 40], [80, 24]] as const) {
  test(`a whole page keeps all its words at ${w}x${h}`, async () => {
    const f = await draw(
      <LookPage>
        <PageLead title="Workflows" why="Steps you start with one press." scene="feed" more={<Button>Refresh</Button>} action={<Button variant="primary">New workflow</Button>} />
        <Areas>
          <Area title="Needs you" sign="bolt" count={1} note="Answer to go on." action={<Button>See all</Button>} foot="Last one an hour ago">
            <Rows label="Waiting">
              <ThingRow name="review-pr" sign="bolt" line="Waits at comment" state={{ tone: 'wait', label: 'Needs you' }} place={{ country: 'DE', name: 'Falkenstein' }} end="6 min" actions={<Button>Answer</Button>} />
            </Rows>
          </Area>
          <Area title="Cost"><Readings><Reading value="12" label="runs" means="this week" /><Reading value="$0.18" label="spent" tone="good" /></Readings></Area>
        </Areas>
        <Surface label="Email">One email</Surface>
      </LookPage>, w, h);
    for (const words of ['Workflows', 'Steps you start with one press.', 'Refresh', 'New workflow', 'Needs you', 'Answer to go on.', 'See all', 'review-pr', 'Waits at comment', 'Falkenstein', '6 min', 'Answer', 'Last one an hour ago', '12 runs', 'this week', '$0.18 spent', 'One email']) expect(f).toContain(words);
    expect(roles('heading')).toEqual(['Workflows', 'Needs you', 'Cost']);
  });
}

test('Tab reaches a row and Enter opens it once; its own button keeps its own press', async () => {
  const seen: string[] = [];
  await draw(<Rows><ThingRow name="fix-ci" onPress={() => seen.push('row')} actions={<Button onPress={() => seen.push('run')}>Run</Button>} /></Rows>);
  for (let i = 0; i < 2; i++) { t!.mockInput.pressTab(); await t!.settle(); t!.mockInput.pressEnter(); await t!.settle(); }
  expect(seen).toEqual(['row', 'run']);
});

test('each state has a shape of its own', async () => {
  const tones = ['on', 'wait', 'bad', 'off', 'soon', 'unsure'] as const;
  const f = await draw(<>{tones.map((x) => <StateWord key={x} tone={x} label={`is-${x}`} />)}</>);
  const marks = tones.map((x) => f.split('\n').find((l) => l.includes(`is-${x}`))!.trim()[0]);
  expect(new Set(marks).size).toBe(tones.length);
});

test('tiles, an explained word and an empty place keep their words and their press', async () => {
  let made = 0;
  const f = await draw(
    <>
      <ThingTiles label="Start" items={[{ id: 'a', name: 'From a folder', words: 'Your own code', href: '/files' }]} />
      <Term tip="A saved list of steps.">workflow</Term>
      <EmptyScene scene="feed" title="No workflows yet" why="Write the first one." action={<Button onPress={() => { made++; }}>New workflow</Button>} />
    </>);
  for (const words of ['From a folder', 'Your own code', 'workflow', 'No workflows yet', 'Write the first one.', 'New workflow']) expect(f).toContain(words);
  expect(roles('link')).toEqual(['From a folder']);
  for (let i = 0; i < 3; i++) { t!.mockInput.pressTab(); await t!.settle(); }
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(made).toBe(1);
});
