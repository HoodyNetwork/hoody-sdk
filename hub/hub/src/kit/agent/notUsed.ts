// notUsed: an answer the agent did not take because its question was already answered, in another tab or app or by the same person
// before. The card of the question goes with the question; the words the person typed must not go with it. The view that sent the
// answer keeps them, in its own memory only (they may hold a secret: never in the transcript, its saved copy or an export), and
// draws them in a card of their own (NotUsedCard) until the person closes it. Nothing here sends anything a second time.
// Shared by the web view and the terminal's.
import { useCallback, useMemo, useState } from 'react';
import type { GateView } from './GateCard';
import { convKey, type ActiveSource, type Answer, type ConvBlock, type ConversationSource, type GateEntry } from './source';
import { gateIdOf } from './source';

/** One answer the person wrote, under the question it was for. `n`: the question's number, on a card that asked several. */
export interface TypedAnswer { question: string; text: string; n?: number }

/** The answers of `a` that the person wrote. One picked from the question's own list is not lost with the card: it is left out. Of a
 *  choice that asks for words, the words are kept. */
export function typedAnswers(g: GateView, a: Answer): TypedAnswer[] {
  if (g.choices) return typeof a !== 'string' && a.text ? [{ question: g.question ?? '', text: a.text }] : [];
  const asked = g.questions?.length ? g.questions : [{ id: '', question: g.question ?? '', options: g.options ?? [] }];
  return asked.flatMap((q, i) => {
    const of: Record<string, string | undefined> = typeof a === 'string' ? {} : a;
    const text = typeof a === 'string' ? a : Object.hasOwn(of, q.id) ? of[q.id] : undefined;
    if (!text || q.options.includes(text)) return [];
    return [{ question: q.question, text, ...(asked.length > 1 ? { n: i + 1 } : {}) }];
  });
}

export interface NotUsed { key: string; typed: readonly TypedAnswer[] }
interface Kept extends NotUsed { chat: string; line: string | undefined }

const chatOf = (s: ConversationSource): string => ('sid' in s.ref ? convKey(s.ref) : s.ref.bot);
const linesOf = (blocks: readonly ConvBlock[]): string[] => blocks.flatMap((b) => (b.k === 'decided' && b.d.kind === 'notUsed' ? [b.key] : []));

/** For the view that draws a source's cards. `answer` sends an answer once, as the source does, and keeps what was typed when the
 *  agent says the question was already answered. `cards`: those kept for the chat on screen. `blocks`: the transcript without the
 *  lines that say the same as an open card; closed, the card folds to its line. */
export function useNotUsed(source: ConversationSource, all: readonly ConvBlock[]): {
  cards: readonly NotUsed[];
  blocks: readonly ConvBlock[];
  answer: (g: GateEntry, a: Answer) => void;
  close: (key: string) => void;
} {
  const [kept, setKept] = useState<readonly Kept[]>([]);
  const chat = chatOf(source);
  const answer = useCallback((g: GateEntry, a: Answer) => {
    const src = source as ActiveSource;
    const before = new Set(linesOf(src.snapshot().blocks));
    const typed = typedAnswers(g.gate, a);
    // (A host's source may hand back nothing: then nothing is known of the answer, and nothing is kept.)
    void Promise.resolve(src.answer(g.ref, a)).then((r) => {
      if (typed.length === 0 || r?.k !== 'refused' || r.code !== 'decided_elsewhere') return;
      const key = gateIdOf(g);
      const line = linesOf(src.snapshot().blocks).findLast((k) => !before.has(k));
      setKept((was) => [...was.filter((k) => k.key !== key || k.chat !== chat), { key, chat, typed, line }]);
    });
  }, [source, chat]);
  const close = useCallback((key: string) => { setKept((was) => was.filter((k) => k.key !== key || k.chat !== chat)); }, [chat]);
  const cards = useMemo(() => kept.filter((k) => k.chat === chat), [kept, chat]);
  const blocks = useMemo(() => (cards.length === 0 ? all : all.filter((b) => !cards.some((k) => k.line === b.key))), [all, cards]);
  return { cards, blocks, answer, close };
}
