// The parts of this folder that are typed in the terminal (WhenPick.term, ColorPick.term): the label is drawn once, by the frame around
// them, and only a whole value is handed on. PressWords.term: a long line wraps, no word of it is cut.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { PressWords } from '../controls/PressWords';
import { ColorPick } from './ColorPick';
import { Pick } from './Pick';
import { PickField } from './PickField';
import { DatePick } from './WhenPick';

const W = { width: 60, height: 10 };

function Day({ got }: { got: string[] }) {
  const [v, setV] = useState('');
  return <FocusRoot><PickField label="Expires">{(field) => <DatePick {...field} value={v} onChange={(x) => { got.push(x); setV(x); }} maxValue="2026-12-31" />}</PickField></FocusRoot>;
}

test('a day: one label, not marked as required, handed on once it is whole and in range', async () => {
  const got: string[] = [];
  const t = await drawTest(<Day got={got} />, W);
  expect(t.captureCharFrame().split('Expires').length - 1).toBe(1);
  expect(t.captureCharFrame()).not.toContain('required');
  t.mockInput.pressTab();
  await t.mockInput.typeText('2026-03-0');
  await t.settle();
  expect(got).toEqual([]);
  await t.mockInput.typeText('5');
  expect(await t.settle()).toContain('2026-03-05');
  expect(got).toEqual(['2026-03-05']);
  t.mockInput.pressKey('u', { ctrl: true });
  await t.mockInput.typeText('2027-01-01');
  await t.settle();
  expect(got).toEqual(['2026-03-05']);
  t.renderer.destroy();
});

test('a colour: a code still being typed is not handed on', async () => {
  const got: string[] = [];
  const t = await drawTest(<FocusRoot><ColorPick label="Colour" value="" onChange={(x) => got.push(x)} presets={[]} /></FocusRoot>, W);
  t.mockInput.pressTab();
  await t.mockInput.typeText('#1');
  await t.settle();
  expect(got).toEqual([]);
  t.renderer.destroy();
});

test('a choice with an empty value is named in the field', async () => {
  const t = await drawTest(<FocusRoot><Pick label="Home chat" placeholder="Choose" value="" onChange={() => {}} rows={[{ id: '', name: 'Automatic' }, { id: 'a', name: 'Thing a' }]} /></FocusRoot>, W);
  expect(t.captureCharFrame()).toContain('Automatic');
  expect(t.captureCharFrame()).not.toContain('Choose');
  t.renderer.destroy();
});

// What the marked row names and has a page of its own (its server) stands as a link under the list; a fact without a page isn't drawn.
const named = (id: string, server: string) => ({ id, name: id, facts: [{ label: 'Server', value: server, href: `/computers/servers?server=${id}` }, { label: 'Project', value: `Plain ${server}` }] });

test('the ways of the marked row stand under the list', async () => {
  const t = await drawTest(<FocusRoot><Pick label="Left pane" value="atlas" onChange={() => {}} rows={[named('atlas', 'Vivid Hawk'), named('cedar', 'Swift Otter')]} /></FocusRoot>, { width: 60, height: 24 });
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  await t.settle();
  const first = await t.settle();
  expect(first).toMatch(/\bServer\s+Vivid Hawk/);
  expect(first).not.toContain('Swift Otter');
  expect(first).not.toContain('Plain');
  t.mockInput.pressArrow('down');
  await t.settle();
  t.mockInput.pressArrow('down');
  expect(await t.settle()).toMatch(/\bServer\s+Swift Otter/);
  t.renderer.destroy();
});

test('a search that may have hidden the marked row takes its ways away', async () => {
  const names = ['atlas', 'cedar', 'dune', 'ember', 'fjord', 'granite', 'harbor', 'iris', 'juniper', 'kelp', 'larch', 'maple'];
  const t = await drawTest(<FocusRoot><Pick label="Left pane" value="atlas" onChange={() => {}} rows={names.map((n) => named(n, `Host of ${n}`))} /></FocusRoot>, { width: 60, height: 30 });
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  await t.settle();
  expect(await t.settle()).toMatch(/\bServer\s+Host of atlas/);
  await t.mockInput.typeText('cedar');
  await t.settle();
  const searched = await t.settle();
  expect(searched).toContain('cedar');
  expect(searched).not.toContain('Host of');
  t.renderer.destroy();
});

test('a long line that is a press stands whole, over two lines', async () => {
  const t = await drawTest(<FocusRoot><PressWords onPress={() => {}}>Ask before changing a database migration, a deployment manifest or anything else</PressWords></FocusRoot>, W);
  const frame = t.captureCharFrame();
  expect(frame).toContain('Ask before changing');
  expect(frame).toContain('anything else');
  expect(frame).not.toContain('…');
  t.renderer.destroy();
});
