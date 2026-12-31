// Vitest: words typed on a waiting card belong to that one request. They are there again after the arrows, another tab, another Bot and a
// new reading of the list, never on another request's card, and gone with their request.
import K from '@kit/agent/Conversation.strings.en.json';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { queryClient } from '@core';
import { withGateArm } from '@kit/agent/gateArm';
import { SourceGate } from '@kit/agent/SourceGate';
import { GateCard, GateDraftKey, GateDrafts, type ActiveSource, type ConvSnapshot, type GateDraftStore, type GateEntry, type GateView } from '@kit';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openMoreChoices } from './gate.testkit';
import page from './page';
import S from './strings.en.json';

let restore: () => void;
beforeAll(async () => { await import('./view'); }, 30000);
beforeEach(() => { restore = withGateArm(0); });
afterEach(() => { restore(); });

const at = (tab = '') => `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}${tab && `&tab=${tab}`}`;
const card = () => document.querySelector<HTMLElement>('[data-ask-gate]');
const box = () => within(card()!).getByRole('textbox') as HTMLTextAreaElement;

describe('words typed on the Bot\'s own question', () => {
  it('next and back: the words are still there', async () => {
    await renderPage(page, { state: 'waitingAnswer', path: at() });
    await waitFor(() => expect(card()).not.toBeNull());
    await userEvent.type(box(), 'release, after the tests');
    expect(box().value).toBe('release, after the tests');
    await userEvent.click(within(card()!).getByRole('button', { name: K['agent.asker.next'] }));
    await waitFor(() => expect(within(card()!).queryByRole('textbox')).toBeNull());
    await userEvent.click(within(card()!).getByRole('button', { name: K['agent.asker.previous'] }));
    await waitFor(() => expect(within(card()!).queryByRole('textbox')).not.toBeNull());
    expect(box().value).toBe('release, after the tests');
  });

  it('another tab and back: the words are still there', async () => {
    await renderPage(page, { state: 'waitingAnswer', path: at() });
    await waitFor(() => expect(card()).not.toBeNull());
    await userEvent.type(box(), 'release, after the tests');
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(`^${S['tab.apps']}`) }));
    await waitFor(() => expect(card()).toBeNull());
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(`^${S['tab.activity']}`) }));
    await waitFor(() => expect(card()).not.toBeNull());
    expect(box().value).toBe('release, after the tests');
  });

  it('the conversation starts anew and its first question has the same number: the field is empty', async () => {
    const [was, next] = ['Which branch should I deploy from: main or release?', 'What is the name of the new customer?'];
    await renderPage(page, { state: 'waitingAnswer', path: at() });
    await waitFor(() => expect(card()).not.toBeNull());
    expect(card()!.textContent).toContain(was);
    await userEvent.type(box(), 'release, after the tests');
    // The next read of the Bot: the same number, another question.
    act(() => {
      for (const q of queryClient.getQueryCache().getAll()) {
        const text = JSON.stringify(q.state.data);
        if (text?.includes(was)) queryClient.setQueryData(q.queryKey, JSON.parse(text.replaceAll(was, next)));
      }
    });
    await waitFor(() => expect(card()!.textContent).toContain(next));
    expect(box().value).toBe('');
  });
});

describe('another Bot and back', () => {
  it('the words are still there', async () => {
    const { router } = await renderPage(page, { state: 'waitingAnswer', path: at() });
    const go = (path: string) => act(async () => { router.history.push(path); await router.load(); });
    await waitFor(() => expect(card()).not.toBeNull());
    await userEvent.type(box(), 'release, after the tests');
    await go(at().replace('~chief', '~support'));
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Chief/ })).toBeNull());
    expect(card()).toBeNull();
    await go(at());
    await waitFor(() => expect(card()).not.toBeNull());
    await waitFor(() => expect(box().value).toBe('release, after the tests'));
  });
});

describe('a card that comes back by itself', () => {
  it('with its reason field open: the words are there and the keyboard stays where the person writes', async () => {
    const drafts: GateDraftStore = new Map();
    const gate: GateView = { kind: 'confirm', risk: '', tool: 'bash', text: 'npm test', offerSession: false } as unknown as GateView;
    const draw = (on: boolean) => (
      <GateDrafts.Provider value={drafts}>
        <GateDraftKey.Provider value="c:g1:1">
          <textarea aria-label="message" />
          {on && <GateCard gate={gate} pending={false} unknown={false} typing onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} />}
        </GateDraftKey.Provider>
      </GateDrafts.Provider>
    );
    const v = render(draw(true));
    await openMoreChoices(card()!);
    await userEvent.click(within(card()!).getByRole('button', { name: K['agent.addReason'] }));
    expect(document.activeElement).toBe(box());
    await userEvent.type(box(), 'too early');
    v.rerender(draw(false));
    const message = screen.getByRole('textbox', { name: 'message' });
    await userEvent.type(message, 'hello');
    v.rerender(draw(true));
    expect(box().value).toBe('too early');
    expect(document.activeElement).toBe(message);
  });
});

describe('one request goes and the next of the same conversation takes its place', () => {
  const q = (id: string, question: string): GateEntry => ({
    key: id, ref: { id, generation: 1 }, gate: { kind: 'question', risk: '', tool: '', question, options: [], offerSession: false },
    helper: false, addressing: false, held: null, decision: null,
  }) as unknown as GateEntry;
  const snap = (g: GateEntry) => ({ facts: {}, blocks: [], gates: [g], title: null }) as unknown as ConvSnapshot;
  it('words typed for the first are not in the field of the second', async () => {
    const source = {
      kind: 'session', ref: { computer: 'c', realm: 'r', sid: 's' }, can: () => ({ ok: true }), canDismiss: () => false,
      subscribe: () => () => {}, snapshot: () => snap(q('g1', 'A?')), watch: () => {}, answer: vi.fn(), decide: vi.fn(),
    } as unknown as ActiveSource;
    const onAnswer = vi.fn();
    const draw = (g: GateEntry) => <SourceGate source={source} g={g} snap={snap(g)} stopping={false} canStop={false} typing armed={() => true} onAnswer={onAnswer} />;
    const v = render(draw(q('g1', 'Which branch?')));
    await userEvent.type(box(), 'yes, delete it');
    act(() => { v.rerender(draw(q('g2', 'Which name for the new shop?'))); });
    expect(card()!.textContent).toContain('new shop');
    expect(box().value).toBe('');
  });
});
