// A plan's sign-in in the terminal, as the connect window and the model chooser draw it, once it waits for the person: the way to the
// sign-in page, the field for the code with Send right at it, and all of it on one screen of 80 by 24.
import { plan, type Target } from '@core';
import { resetCore } from '@core/ctx';
import { startFixtureMode } from '@core/transport';
import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { beginTermSession } from '../../term/env/session';
import { FocusRoot, PaneSize } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { PlanSignIn } from './PlanSignIn';
import strings from './PlanSignIn.strings.en.json';

const target: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const view = { at: 'link', why: null, doing: null, url: `https://claude.ai/oauth/authorize?state=${'x'.repeat(300)}`, term: 7, code: 'open', note: null, doneAt: null };
const sent: string[] = [];
const job = { watch: () => () => undefined, subscribe: () => () => undefined, view: () => view, start: () => undefined, reset: () => undefined, drawn: () => undefined, heard: () => undefined, check: () => undefined, send: async (code: string) => { sent.push(code); return 'taken'; } };

let t: TestTerm | null = null;
let host: ReturnType<typeof beginTermSession> | null = null;
beforeEach(() => { sent.length = 0; startFixtureMode(); host = beginTermSession({ openExternal: () => undefined }); });
afterEach(() => { t?.renderer.destroy(); t = null; host?.end(); host = null; resetCore(); });

test.each([[120, 40], [80, 24]])('at %ix%i: the page to sign in on, the code field and Send stand on one screen; the code goes out once', async (width, height) => {
  const made = spyOn(plan, 'planJob').mockImplementation(() => job as never);
  try {
    t = await drawTest(<FocusRoot><OverlayHost><PaneSize><PlanSignIn member="claude" target={target} realm="global" computer="atlas" /></PaneSize></OverlayHost></FocusRoot>, { width, height });
    const f = await t.settle();
    const nodes = (role: 'button' | 'link' | 'textbox', name: string) => queryAllByRole(semanticsOf(t!.renderer as unknown as SemRoot), role, { name });
    expect(nodes('link', strings['open.claude']), f).toHaveLength(1);
    const [field] = nodes('textbox', strings['code.claude']);
    const [send] = nodes('button', strings.send);
    expect(field, f).toBeDefined();
    expect(send, f).toBeDefined();
    expect(send!.box[1] - field!.box[1], f).toBeLessThanOrEqual(1);
    expect(send!.box[1], f).toBeLessThan(height);
    expect(send!.box[0] + send!.box[2], f).toBeLessThanOrEqual(width);
    act(field!, 'focus');
    await t.settle();
    await t.mockInput.typeText('abc123');
    await t.settle();
    act(nodes('button', strings.send)[0]!, 'press');
    await t.settle();
    expect(sent).toEqual(['abc123']);
  } finally { made.mockRestore(); }
}, 60_000);
