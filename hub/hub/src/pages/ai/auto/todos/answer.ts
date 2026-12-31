// A person's answer to the question a TODO puts to them: a comment on the TODO (POST /todos/{id}/messages). On a TODO that waits for a
// person the agent takes it as the answer: the question no longer stands, a blocked TODO becomes ready, and the next run is told both.
// It starts no turn of its own; only with full automation can the next run begin at once.
//
// Kept per TODO (kept.ts), so a text being written, or one whose send has no answer yet, outlives the card. A lost answer is never sent
// again by itself: the person looks at the TODO first and decides.
import { alive, api, capture, words, type Ctx } from '@core';
import { actionRoutes, refusalOf, type Refusal } from './actions';

export const answerRoute = actionRoutes.comment;

/** The agent cuts a longer text to this many characters: the field takes no more. */
export const ANSWER_MAX = 1024;

export interface AnswerView {
  text: string;
  phase: 'idle' | 'sending' | 'sent' | 'unsure' | 'refused';
  refusal: Refusal | null;
}

export interface AnswerStore {
  view(): AnswerView;
  subscribe(fn: () => void): () => void;
  write(text: string): void;
  send(): Promise<void>;
  holds(): boolean;
  readonly ctx: Ctx;
}

export function createAnswerStore(o: { id: string; realm: string; /** What the TODO asks: words for one question never stand under the next. */ question?: string; ctx?: Ctx; done: () => void }): AnswerStore {
  const ctx = o.ctx ?? capture();
  // A reload of the tab finds the words again; one that was on its way then may have arrived.
  const place = `todo:${o.realm}:${ctx.target?.container.id ?? ''}:${o.id}:${o.question ?? ''}`;
  const back = words.wordsKept(ctx.account, place);
  let v: AnswerView = { text: back?.words ?? '', phase: back?.sending ? 'unsure' : 'idle', refusal: null };
  const heard = new Set<() => void>();
  const set = (next: Partial<AnswerView>) => {
    v = { ...v, ...next };
    if (capture().account === ctx.account) words.keepWords(ctx.account, place, v.text, { sending: v.phase === 'sending' || v.phase === 'unsure' });
    heard.forEach((fn) => fn());
  };
  return {
    ctx,
    view: () => v,
    subscribe: (fn) => { heard.add(fn); return () => { heard.delete(fn); }; },
    write: (text) => { if (v.phase !== 'sending') set({ text, ...(v.phase === 'refused' ? { phase: 'idle', refusal: null } : {}) }); },
    send: async () => {
      const text = v.text.trim();
      if (!text || v.phase === 'sending' || !alive(ctx)) return;
      set({ phase: 'sending', refusal: null });
      try {
        await api(answerRoute, { params: { id: o.id }, body: { text }, ctx, recovers: true, ...(o.realm ? { realm: o.realm } : {}) });
        set({ text: '', phase: 'sent' });
        o.done();
      } catch (e) {
        const refusal = refusalOf(e, true);
        set({ phase: refusal.kind === 'pending' ? 'unsure' : 'refused', refusal });
      }
    },
    holds: () => v.phase === 'sending' || v.phase === 'unsure' || v.text.trim() !== '',
  };
}
