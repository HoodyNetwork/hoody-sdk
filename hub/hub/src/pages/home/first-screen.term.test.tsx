// What Home's first screen says in a terminal.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A new account sees First steps right after Your computer, before the other cards; at 120x40 both are on the first screen | '120x40: …', '… first steps come right after Your computer …' |
// | 2 | The Ask card says why asking has to wait while the computer is stopped or starting, and does not offer "What is running" | 'the Ask card says …' |
// | 3 | On a paused or failed computer the note does not say "start it first" (there is no Start there) | 'the Ask card on a … computer …' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import computers from '../computers/strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

function clean(): void {
  expect(s!.failures).toEqual([]);
  expect(s!.trapsAt).toEqual([]);
  expect(s!.frame).not.toContain('{{');
}
const rowOf = (frame: string, text: string): number => frame.split('\n').findIndex((l) => l.includes(text));

// The first screen at its real size: at 120x40 a new account sees both cards without scrolling.
test('120x40: Your computer and First steps are both on the first screen', async () => {
  s = await renderPage({ page: 'home', fx: 'newAccount', cols: 120, rows: 40 });
  const frame = await s.settle();
  const computer = rowOf(frame, computers['widget.title']);
  const steps = rowOf(frame, strings['steps.title']);
  expect(computer).toBeGreaterThan(-1);
  expect(steps).toBeGreaterThan(computer);
  clean();
}, 180_000);

// The order, on a frame tall enough to hold every card (80 columns is one card a line, so First steps is below the
// first 24 rows there; what holds at every width is that it comes right after Your computer).
for (const cols of [80, 120] as const) {
  test(`${cols} columns: first steps come right after Your computer, before the other cards`, async () => {
    s = await renderPage({ page: 'home', fx: 'newAccount', cols, rows: 120 });
    const frame = await s.settle();
    const computer = rowOf(frame, computers['widget.title']);
    const steps = rowOf(frame, strings['steps.title']);
    expect(computer).toBeGreaterThan(-1);
    expect(steps).toBeGreaterThan(computer);
    for (const later of ['Bots', 'Billing', 'Notifications']) {
      // A card's title stands after its left edge, in its top border, or in its titled rule.
      const at = frame.split('\n').findIndex((l) => new RegExp(`(?:[│┃║]|┌─*|──) ${later}\\b`).test(l));
      expect(at, later).toBeGreaterThan(-1);
      expect(at, later).toBeGreaterThan(steps);
    }
    clean();
  }, 180_000);
}

for (const [fixture, key] of [['stopped', 'ask.state.stopped'], ['firstMaking', 'ask.state.starting']] as const) {
  test(`the Ask card says why asking waits (${fixture})`, async () => {
    s = await renderPage({ page: 'home', fx: fixture, cols: 120, rows: 40 });
    const frame = await s.settle();
    expect(frame).toContain(strings[key].replace('{{name}}', 'atlas'));
    expect(frame).not.toContain('What is running on atlas?');
    clean();
  }, 180_000);
}

// A paused or failed computer has no Start to press: the note does not tell the person to start it.
for (const status of ['paused', 'failed'] as const) {
  test(`the Ask card on a ${status} computer does not say "start it first"`, async () => {
    s = await renderPage({
      page: 'home', cols: 120, rows: 40,
      wrapHoody: (inner) => async (method, url, body, opts, meta) => {
        const answer = await inner(method, url, body, opts, meta);
        const list = (answer as { data?: { computers?: Record<string, unknown>[] } } | undefined)?.data?.computers;
        if (method.toUpperCase() === 'GET' && /\/computers(\?|$)/.test(url) && Array.isArray(list)) {
          return { ...(answer as object), data: { ...(answer as { data: object }).data, computers: list.map((c) => (c.name === 'atlas' ? { ...c, status } : c)) } };
        }
        return answer;
      },
    });
    const frame = await s.settle();
    expect(frame).toContain(strings['ask.state.down'].replace('{{name}}', 'atlas'));
    expect(frame).not.toContain(strings['ask.state.stopped'].replace('{{name}}', 'atlas'));
    expect(frame).not.toContain('What is running on atlas?');
    expect(s.failures).toEqual([]);
  }, 180_000);
}

test('a running computer: the Ask card has no waiting note', async () => {
  s = await renderPage({ page: 'home', cols: 120, rows: 40 });
  const frame = await s.settle();
  expect(frame).not.toContain(strings['ask.state.stopped'].replace('{{name}}', 'atlas'));
  expect(frame).toContain('What is running on atlas?');
  clean();
}, 180_000);
