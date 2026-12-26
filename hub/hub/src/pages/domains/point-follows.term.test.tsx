// Point in a terminal: another device points the domain elsewhere while the port field has the keyboard. With nothing typed the
// form shows the new port, so Enter cannot put the old target back; digits being typed stay (point.leave.test.tsx is the web side).
import { api, fixtureWorld } from '@core';
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import { routes } from './routes';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; resetFixtureServer(); });

const port = (p: PageSession): SemNode | undefined => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), 'textbox', { name: strings['point.port'] })[0];
};
/** The form with the keyboard in its port field. */
async function open(): Promise<PageSession> {
  const p = await renderPage({ page: 'domains', path: '/domains/ada.dev?tab=point', cols: 120, rows: 40 });
  s = p;
  for (let i = 0; i < 8 && !port(p); i++) await p.settle();
  expect(port(p)).toBeDefined();
  act(port(p)!, 'focus');
  await p.settle();
  return p;
}
async function pointElsewhere(p: PageSession, to: number): Promise<void> {
  await api(routes.point as never, { params: { domain: 'ada.dev' }, body: { computer_id: fixtureWorld.computer('atlas').id, program: 'http', port: to, apex: 'none' } } as never);
  await invalidate(['domain']);
  let frame = '';
  for (let i = 0; i < 8 && !frame.includes(String(to)); i++) frame = await p.settle();
  expect(frame).toContain(String(to));
}

/** The port the domain points to now, as the API says it. */
async function servedPort(): Promise<number | null | undefined> {
  const r = await api(routes.domain as never, { params: { domain: 'ada.dev' } } as never) as unknown as { point?: { port?: number | null }; data?: { point?: { port?: number | null } } };
  return (r.data ?? r).point?.port;
}

test('nothing typed: the field shows the new port', async () => {
  const p = await open();
  const was = port(p)!.value;
  await pointElsewhere(p, 9191);
  await p.settle();
  expect(was).not.toBe('9191');
  expect(port(p)!.value).toBe('9191');
}, 240_000);

test('a second change is shown too, and Enter does not put the target before it back', async () => {
  const p = await open();
  await pointElsewhere(p, 9191);
  await p.settle();
  await pointElsewhere(p, 9292);
  await p.settle();
  expect(port(p)!.value).toBe('9292');
  await p.keys.press('enter');
  for (let i = 0; i < 4; i++) await p.settle();
  expect(await servedPort()).toBe(9292);
}, 240_000);

test('a port saved with Enter: a later change from another device is shown, and Enter leaves it', async () => {
  const p = await open();
  const was = port(p)!.value ?? '';
  for (let i = 0; i < was.length; i++) await p.keys.press('backspace');
  await p.keys.type('8080');
  await p.settle();
  await p.keys.press('enter');
  for (let i = 0; i < 20 && (await servedPort()) !== 8080; i++) await p.settle();
  expect(await servedPort()).toBe(8080);
  await p.settle();
  await pointElsewhere(p, 9191);
  await p.settle();
  expect(port(p)!.value).toBe('9191');
  await p.keys.press('enter');
  for (let i = 0; i < 4; i++) await p.settle();
  expect(await servedPort()).toBe(9191);
}, 240_000);

test('digits being typed stay', async () => {
  const p = await open();
  const was = port(p)!.value ?? '';
  await p.keys.type('7');
  await p.settle();
  const typed = port(p)!.value ?? '';
  expect(typed).not.toBe(was);
  await pointElsewhere(p, 9191);
  await p.settle();
  expect(port(p)!.value).toBe(typed);
}, 240_000);
