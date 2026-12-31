// What the question field answers from: the questions every page answers itself (pages/<page>/faq.ts, read when somebody
// first types) and the topics the pages give to the Guide. No request leaves the Hub for it.
import { makeT, useContributions, type FaqItem, type StringTable } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { findAnswers, indexOf, isAbout } from './answers.pure';

export interface Answer {
  readonly id: string;
  /** The page it comes from. */
  readonly page: string;
  readonly title: string;
  readonly body: string;
}

type Say = (key: string, vars?: Record<string, unknown>) => string;
const FAQS = import.meta.glob<{ pageFaq: (t: Say) => { items: readonly FaqItem[] } }>('../*/faq.ts');
const WORDS = import.meta.glob<StringTable>('../*/strings.en.json', { import: 'default' });

let read: Promise<readonly Answer[]> | undefined;
/** Every page's questions with their answers. A page that does not load is left out: the others still answer. */
function loadAnswers(): Promise<readonly Answer[]> {
  read ??= Promise.all(
    Object.entries(FAQS).map(async ([path, load]): Promise<readonly Answer[]> => {
      const page = path.split('/')[1] ?? '';
      try {
        const [faq, table] = await Promise.all([load(), WORDS[`../${page}/strings.en.json`]?.()]);
        if (!table) return [];
        return faq.pageFaq(makeT(table) as Say).items.map((i) => ({ id: `${page}-${i.id}`, page, title: i.q, body: i.a }));
      } catch {
        return [];
      }
    }),
  ).then((all) => all.flat());
  return read;
}

const NONE: readonly Answer[] = [];

/** The answers to what is typed; `ready` is false until the pages' questions are read. `sure`: the best one is about it. */
export function useAnswers(typed: string, limit: number): { readonly ready: boolean; readonly answers: readonly Answer[]; readonly sure: boolean } {
  const asked = typed.trim() !== '';
  const { guideTopics } = useContributions();
  const [faqs, setFaqs] = useState<readonly Answer[] | null>(null);
  useEffect(() => {
    if (!asked || faqs) return undefined;
    let here = true;
    void loadAnswers().then((all) => { if (here) setFaqs(all); });
    return () => { here = false; };
  }, [asked, faqs]);
  const index = useMemo(
    () => indexOf<Answer>([...(faqs ?? NONE), ...guideTopics.map((g) => ({ id: `guide-${g.pageId}-${g.id}`, page: g.pageId, title: g.title, body: g.body }))]),
    [faqs, guideTopics],
  );
  const answers = useMemo(() => (asked ? findAnswers(index, typed, limit) : NONE), [index, asked, typed, limit]);
  const sure = useMemo(() => answers[0] !== undefined && isAbout(index, typed, answers[0]), [index, typed, answers]);
  return { ready: faqs !== null, answers, sure };
}
