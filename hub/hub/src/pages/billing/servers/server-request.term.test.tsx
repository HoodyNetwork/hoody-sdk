// Exercise the real catalogue and Support fixtures. A toolbar action must cost no machine rows at 80×24.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role } from '../../../term/prim/semantics';
import { requestLog } from '../../support/fixtures.links';
import strings from './strings.en.json';

let s: PageSession | null = null;
beforeEach(() => { requestLog.length = 0; });
afterEach(() => { s?.close(); s = null; });

const writes = () => requestLog.filter((r) => r.route === 'create');
function controls(role: Role, name: string | RegExp) {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name });
}
// The drawer is a lazyPanel: settle does not count its import, so a cold first open can look settled on the catalogue.
// Give the import real time between settles (bounded) instead of a fixed number of settles.
async function frameWith(words: string) {
  let frame = await s!.settle();
  for (let i = 0; i < 40 && !frame.includes(words); i++) {
    await new Promise((r) => setTimeout(r, 50));
    frame = await s!.settle();
  }
  return frame;
}
async function press(role: Role, name: string | RegExp) {
  const control = controls(role, name)[0];
  expect(control, String(name)).toBeDefined();
  act(control!, 'press');
  return s!.settle();
}
async function tabTo(name: string) {
  for (let i = 0; i < 20; i++) {
    if (controls('button', name).some((n) => n.states.focused)) return;
    await s!.keys.press('tab');
  }
  throw new Error('Tab did not reach ' + name);
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  for (const fx of [null, 'quotaReached', 'sendUnknown'] as const) {
    test(`Share your specs at ${cols}×${rows} · ${fx ?? 'sent'}`, async () => {
      s = await renderPage({ page: 'billing', path: '/billing?view=servers', fx, cols, rows });
      const catalogue = await frameWith(strings['request.open']);
      expect(catalogue).toContain(strings['request.open']);
      for (const machine of ['AMD Ryzen 9 5950X', 'Intel Core i5-13500', 'AMD Ryzen 7 5700X']) {
        expect(catalogue).toContain(machine);
      }
      await press('button', strings['request.open']);
      const first = await frameWith('Server requirements');
      expect(first).toContain('Server requirements');
      expect(first).toContain('Write your message');
      expect(controls('textbox', 'Server requirements')[0]?.states.focused).toBe(true);
      await s.keys.type('64 GB RAM');
      await s.keys.press('enter');
      await s.keys.type('Frankfurt');
      const typed = await s.settle();
      expect(typed).toContain('64 GB RAM');
      expect(typed).toContain('Frankfurt');
      expect(writes()).toHaveLength(0);
      await tabTo('Send request');
      await s.keys.press('enter');
      const expected = fx === 'sendUnknown' ? 'Your message' : fx === 'quotaReached' ? 'most new' : 'Request sent';
      const result = (await frameWith(expected)).replace(/\s+/g, ' ');
      expect(writes()).toHaveLength(1);
      expect(writes()[0]?.body).toMatchObject({ category: 'sales', subject: 'Custom server request', body: '64 GB RAM\nFrankfurt' });
      if (fx === 'sendUnknown') {
        expect(result).toContain('Your message may have been sent');
        const before = requestLog.length;
        await press('button', 'Check again');
        expect(await frameWith('Not found')).toContain('Not found');
        const checks = requestLog.slice(before).map((r) => r.route);
        expect(checks).toContain('list');
        expect(checks.every((route) => route === 'list' || route === 'get')).toBe(true);
        expect(controls('textbox', 'Server requirements')[0]?.states.readonly).toBe(true);
      } else if (fx === 'quotaReached') {
        expect(result).toContain('most new tickets');
        expect(result).toContain('64 GB RAM');
      } else {
        expect(result).toContain('Request sent');
        await press('link', 'View ticket');
        expect(await frameWith('Custom server request')).toContain('Custom server request');
      }
      expect(writes()).toHaveLength(1);
      expect(s.failures).toEqual([]);
      expect(s.trapsAt).toEqual([]);
      expect(s.placeholders.rendered).toEqual([]);
    }, 180_000);
  }
}
