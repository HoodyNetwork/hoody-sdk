// A notice's picture in the terminal Hub is its words: one muted line "Picture: <alt>", a blank line, then the message, wrapped on a
// narrow screen; nothing is fetched (the terminal never asks core for a picture's address). A notice without one is as before.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, queryAllByText, semanticsOf } from '../../term/prim/semantics';
import { CAMPAIGN } from './fixtures';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const ALT = 'Hoody is on X: follow @Hoody_AI for new releases and server stock';

test('the picture is its words, above the message, and both buttons follow', async () => {
  s = await renderPage({ page: 'notifications', fx: 'campaign', path: `/notifications?sel=${CAMPAIGN.both}`, cols: 120, rows: 40 });
  const frame = await s.settle();
  const r = s.renderer as unknown as { root: never; stdin: never };
  const tree = semanticsOf({ root: r.root, stdin: r.stdin });
  expect(queryAllByText(tree, `Picture: ${ALT}`).length).toBe(1);
  const pictureAt = frame.indexOf('Picture: ');
  expect(pictureAt).toBeGreaterThan(-1);
  // The message comes after it ("soft-launch" is only in the message), with a blank line between.
  expect(frame.indexOf('soft-launch')).toBeGreaterThan(pictureAt);
  const lines = frame.split('\n');
  const at = lines.findIndex((l) => l.includes('Picture: '));
  expect(lines[at + 1]!.replace(/^.*│/, '').trim()).toBe('');
  expect(lines[at + 2]).toContain('Follow @Hoody_AI for new releases');
  expect(queryAllByRole(tree, 'link', { name: 'Follow @Hoody_AI' }).length).toBe(1);
  expect(queryAllByRole(tree, 'link', { name: 'Join us on Telegram' }).length).toBe(1);
  expect(s.failures).toEqual([]);
}, 240_000);

test('at 80x24 the words wrap and the notice stays whole', async () => {
  s = await renderPage({ page: 'notifications', fx: 'campaign', path: `/notifications?sel=${CAMPAIGN.both}`, cols: 80, rows: 24 });
  await s.settle();
  const r = s.renderer as unknown as { root: never; stdin: never };
  const tree = semanticsOf({ root: r.root, stdin: r.stdin });
  expect(queryAllByText(tree, `Picture: ${ALT}`).length).toBe(1);
  expect(s.failures).toEqual([]);
}, 240_000);

// Words long enough to wrap at 80 columns: the picture's (200 code points at most), and both buttons' (the first 60,
// the second 40, the most each may have).
const LONG_ALT = 'A wide banner of the Hoody mark over a dotted map of the world, with the words Hoody is on X and the handle @Hoody_AI below them';
const LONG_FIRST = 'Follow @Hoody_AI on X for releases and server stock';
const LONG_SECOND = 'Join the Hoody chat on Telegram today';

test('at 80x24 long picture words and long button words wrap, and every word is on screen', async () => {
  s = await renderPage({
    page: 'notifications', fx: 'campaign', path: `/notifications?sel=${CAMPAIGN.both}`, cols: 80, rows: 24,
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      const answer = await inner(method, url, body, opts, meta);
      const rows = (answer as { data?: unknown } | undefined)?.data;
      if (method.toUpperCase() !== 'GET' || !/\/notifications(\?|$)/.test(url) || !Array.isArray(rows)) return answer;
      const long = rows.map((r: Record<string, unknown>) =>
        r.id === CAMPAIGN.both ? { ...r, image: { ...(r.image as object), alt: LONG_ALT }, link_label: LONG_FIRST, secondary_link_label: LONG_SECOND } : r,
      );
      return { ...(answer as object), data: long };
    },
  });
  const frame = await s.settle();
  const text = frame.split('\n').map((l) => l.trim()).join(' ').replace(/\s+/g, ' ');
  // Every word of the picture's words is drawn, in order, over more than one line.
  const lines = frame.split('\n');
  const first = lines.findIndex((l) => l.includes('Picture: A wide banner'));
  expect(first).toBeGreaterThan(-1);
  expect(lines[first]!.length).toBeLessThanOrEqual(80);
  expect(text).toContain(`Picture: ${LONG_ALT}`);
  expect(lines[first + 1]).toContain('below them');
  // Both buttons' words are on screen whole, the frame no wider than the terminal.
  for (const label of [LONG_FIRST, LONG_SECOND]) expect(text, label).toContain(label);
  for (const l of lines) expect(l.length).toBeLessThanOrEqual(80);
  expect(s.failures).toEqual([]);
}, 240_000);

test('a notice without a picture draws no picture line (as before)', async () => {
  s = await renderPage({ page: 'notifications', fx: 'campaign', path: `/notifications?sel=${CAMPAIGN.plain}`, cols: 120, rows: 40 });
  const frame = await s.settle();
  expect(frame).not.toContain('Picture: ');
  expect(frame).toContain('Hoody SDK and CLI 1.0.2');
  expect(s.failures).toEqual([]);
}, 240_000);
