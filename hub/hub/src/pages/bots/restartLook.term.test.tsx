// The terminal: a computer whose agent is too old for a Bot's model, restarted from another browser meanwhile. The page notices it by
// itself, and an answer to the question that comes too late restarts nothing (core/restart.ts offerRestart, beginRestart).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { answers, bootFixtureCore, computerLifecycleRoute, reply, resetRestarts, versionRoute } from '../../core';
import restart from '../../kit/states/RestartComputer.strings.en.json';
import { act, queryAllByRole, semanticsOf } from '../../term/prim/semantics';

const RESTART = restart.restart.replace('{{name}}', 'atlas');
let s: PageSession | null = null;
let sent: string[] = [];
/** Whether the agent can do by now what the place waits for. */
let current = false;
afterEach(() => { s?.close(); s = null; resetRestarts(); });

const button = (name: string) => queryAllByRole(semanticsOf(s!.renderer as never), 'button').filter((n) => n.name === name).at(-1);
async function until(what: string, is: () => boolean): Promise<void> {
  for (let i = 0; i < 60 && !is(); i++) { await new Promise((done) => { setTimeout(done, 100); }); await s!.settle(); }
  expect(is(), `${what}\n${s!.frame}`).toBe(true);
}
async function press(name: string): Promise<void> {
  await until(name, () => button(name) !== undefined);
  act(button(name)!, 'press');
  await s!.settle();
}
const open = async (): Promise<void> => {
  sent = [];
  s = await renderPage({
    page: 'bots', fx: 'runsOld', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&settings=model', cols: 120, rows: 50,
    afterBoot: async () => {
      await bootFixtureCore({
        keepStorage: true,
        rules: [
          reply(versionRoute, () => answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: current ? [{ name: 'bot_backend', supported: true, available: true }] : [] })),
          reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answers.ok({ status: 'success', data: {} }); }),
        ],
      });
    },
  });
};
const ask = async (): Promise<void> => {
  await press(RESTART);
  await until('the question', () => button(restart['ask.later']) !== undefined);
};

test('the page looks by itself: the restart is no longer offered, without a press', async () => {
  // The Bot's own page says "too old" (its sample does), and while its agent is, the restart stands there.
  current = false;
  await open();
  await until('the restart is offered', () => button(RESTART) !== undefined);
  s!.close();
  resetRestarts();
  // The same page, and the agent itself is current already.
  current = true;
  await open();
  // Nobody pressed anything: these words come only from the look.
  await until('the look found it current', () => s!.frame.includes(restart['now.checking'].replace('{{name}}', 'atlas')));
  expect(button(RESTART), s!.frame).toBeUndefined();
  expect(sent).toEqual([]);
}, 180_000);

test('the question is answered after somebody else restarted it: nothing is restarted again', async () => {
  current = false;
  await open();
  await ask();
  current = true;
  await press(restart['ask.go']);
  await until('the question is over', () => button(restart['ask.later']) === undefined);
  // A restart that is sent goes out right after the look.
  await new Promise((done) => { setTimeout(done, 1_000); });
  await s!.settle();
  expect(sent, s!.frame).toEqual([]);
}, 180_000);

test('still too old: the restart is sent, once', async () => {
  current = false;
  await open();
  await ask();
  await press(restart['ask.go']);
  await until('the restart was sent', () => sent.length > 0);
  expect(sent, s!.frame).toHaveLength(1);
}, 180_000);
