// Vitest on the Ask drawer's guards, with the ask, the sign-in and the check replaced so each state is set by hand:
// - Use this change is off once the editor holds another text than the one the proposal was asked against, and while
//   another ask is on its way (a repeat Send, its sign-in first, or another tab's ask here).
// - Close, × and Esc ask first over a proposal nobody used, and over words the person typed; a fix's prefill nobody
//   edited closes without a question, and words thrown away by Discard are gone when the drawer opens again.
// - While an ask is out the primary is the busy Send, and Stop is a quiet action beside it.
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import kitOverlay from '@kit/overlays/strings.en.json';
import strings from './strings.en.json';
import type { CompScripts, Failure, ScriptItem } from './types';
import type * as DataModule from './data';
import type * as AskModule from './parts/useAsk';

const st = vi.hoisted(() => ({ busy: false, locked: false, signInBusy: false, asked: [] as string[] }));
vi.mock('./parts/useAsk', async (orig) => {
  const real = await orig<typeof AskModule>();
  return {
    ...real,
    useAsk: () => ({
      out: null, busy: st.busy, locked: st.locked, settle() {}, hold() {}, force() {}, stop: async () => {}, check: async () => null,
      // The answer keeps the asked text's placeholders and changes one line, as the assistant does.
      ask: async (prompt: string, m: { text: string; map: unknown[] }) => {
        st.asked.push(prompt);
        return { outcome: 'done', reply: `Adds a line.\n\n\`\`\`ts\n${m.text}export const more = 1;\n\`\`\``, values: m, joined: false };
      },
    }),
  };
});
vi.mock('./parts/AgentSignIn', () => ({
  AgentSignIn: () => null,
  useAgentSignIn: (_c: unknown, onReady: () => void) => ({ press: async () => onReady(), busy: st.signInBusy, canPress: true }),
}));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof DataModule>();
  return { ...real, useValidate: () => ({ mutateAsync: async () => ({ data: { publishable: true, results: {} } }) }) };
});

import { AiDrawer } from './parts/AiDrawer';

const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', agent: { writerOwner: 'fp1' }, agentRealm: 'global' } as unknown as CompScripts;
const itemOf = (failing: boolean) => ({ id: 'atlas.1111~a.ts', path: 'default/1/a.ts', name: 'a.ts', status: failing ? 'failing' : 'working' }) as unknown as ScriptItem;
// A secret-like literal in the script: it is masked before sending and put back in the answer.
const V1 = 'const apiKey = "abcdefghijklmnopqrstuv";\nexport default 1;\n';
const V2 = 'const apiKey = "abcdefghijklmnopqrstuv";\nexport default 2;\n';

interface Props { isOpen?: boolean; current?: string; failing?: boolean; onClose?: () => void }
const el = (p: Props) => (
  <AiDrawer isOpen={p.isOpen ?? true} onClose={p.onClose ?? (() => {})} item={itemOf(!!p.failing)} comp={comp} current={p.current ?? V1}
    failure={p.failing ? ({ error: 'boom at line 3' } as unknown as Failure) : undefined} onUse={() => {}} />
);
const dialog = () => screen.getByRole('dialog');
const foot = () => dialog().querySelector('footer') as HTMLElement;
const btn = (name: string) => within(foot()).getByRole('button', { name });
const primaryOf = () => [...foot().querySelectorAll('[data-variant="primary"]')].map((b) => b.textContent?.trim());
const box = () => within(dialog()).getByRole('textbox', { name: strings['ai.ask'] }) as HTMLTextAreaElement;
const asks = () => screen.queryByText(kitOverlay.discardAsk) !== null;

async function withProposal(p: Props = {}) {
  const r = render(el(p));
  await userEvent.type(box(), 'add a line');
  await userEvent.click(btn(strings['ai.send']));
  await within(dialog()).findByRole('heading', { name: strings['ai.proposal'] });
  await waitFor(() => expect(btn(strings['ai.use'])).toBeEnabled());
  return r;
}

beforeEach(() => { st.busy = false; st.locked = false; st.signInBusy = false; st.asked.length = 0; });
afterEach(() => vi.clearAllMocks());

describe('Use this change', () => {
  it('is usable on the script it was asked against (a masked secret put back byte for byte)', async () => {
    await withProposal();
    expect(st.asked[0]).not.toContain('abcdefghijklmnopqrstuv');
    expect(btn(strings['ai.use'])).toBeEnabled();
  });

  it('is off once the editor holds another text (a refresh brought a newer version in)', async () => {
    const r = await withProposal();
    r.rerender(el({ current: V2 }));
    await waitFor(() => expect(btn(strings['ai.use'])).toBeDisabled());
    // Back on the asked text, it is usable again.
    r.rerender(el({ current: V1 }));
    await waitFor(() => expect(btn(strings['ai.use'])).toBeEnabled());
  });

  it.each([
    ['another tab\'s ask is out here', () => { st.locked = true; }],
    ['a repeat Send is signing the assistant in first', () => { st.signInBusy = true; }],
    ['a repeat ask is on its way', () => { st.busy = true; }],
  ])('is off while %s', async (_, set) => {
    const r = await withProposal();
    act(() => { set(); r.rerender(el({})); });
    await waitFor(() => expect(btn(strings['ai.use'])).toBeDisabled());
  });
});

describe('closing the Ask drawer', () => {
  it.each(['Close', '×', 'Esc'] as const)('over a proposal nobody used, %s asks first', async (how) => {
    const onClose = vi.fn();
    await withProposal({ onClose });
    if (how === 'Close') await userEvent.click(btn(strings['ai.close']));
    else if (how === '×') await userEvent.click(within(dialog()).getAllByRole('button', { name: kitOverlay.close })[0]!);
    else { btn(strings['ai.use']).focus(); await userEvent.keyboard('{Escape}'); }
    await waitFor(() => expect(asks()).toBe(true));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a fix\'s prefill nobody edited closes without a question; once edited, Close asks', async () => {
    const onClose = vi.fn();
    const r = render(el({ failing: true, onClose }));
    await waitFor(() => expect(box().value).toBe(strings['ai.fixPrefill'].replace('{{error}}', 'boom at line 3')));
    await userEvent.click(btn(strings['ai.close']));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(asks()).toBe(false);
    r.unmount();
    render(el({ failing: true, onClose }));
    await waitFor(() => expect(box().value).not.toBe(''));
    await userEvent.type(box(), ' Keep the log line.');
    await userEvent.click(btn(strings['ai.close']));
    await waitFor(() => expect(asks()).toBe(true));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('words thrown away by Discard are gone when the drawer opens again', async () => {
    const onClose = vi.fn();
    const r = render(el({ onClose }));
    await userEvent.type(box(), 'rename the city field');
    await userEvent.click(btn(strings['ai.close']));
    await userEvent.click(await screen.findByRole('button', { name: kitOverlay.discard }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    r.rerender(el({ isOpen: false, onClose }));
    r.rerender(el({ isOpen: true, onClose }));
    await waitFor(() => expect(box().value).toBe(''));
  });
});

describe('the footer while an ask is out', () => {
  it('the primary is the busy Send; Stop is beside it and not a primary', async () => {
    st.busy = true;
    render(el({}));
    expect(within(foot()).getAllByRole('button').map((b) => b.textContent?.trim())).toEqual([strings['ai.stop'], strings['ai.close'], strings['ai.send']]);
    expect(primaryOf()).toEqual([strings['ai.send']]);
    expect(btn(strings['ai.stop']).getAttribute('data-variant')).not.toBe('primary');
  });
});
