// forkBand.tsx: this chat's unconfirmed forks as a band at the top of the Ask column, and the one projection of the engine's rows the column and the
// reply menu share. A fork whose answer was lost is a stored record that blocks its reply until a Check proves what became of it; the band is where it is seen
// and checked or hidden when there is no reply menu to reach it (a hidden row is not shown here; the AI page's list shows it, labelled).
// A Check or Hide settling here also tells the page's other fork views (the reply menu, the AI page's list) to read the records again (forkChanged).
// Its rows and toasts, and the reply menu's, link the AI tab's forkUnconfirmed question (useForkFaq): a peek here, the answer itself on the AI page.
import { useEffect, useMemo, useReducer, useRef } from 'react';
import { ForkPending, useStrings, type FaqItem, type ForkRowView } from '@kit';
import { forkChanged } from '@kit/agent/forkList';
import { pageFaq } from '../pages/ai/faq';
import aiStrings from '../pages/ai/strings.en.json';
import { forkOutcome } from './active';
import type { AskEngine } from './engine';
import { useOpenChat } from './links';

/** The unconfirmed forks of this chat (parent === its session), or null when they cannot be read now. */
export function forkViews(eng: AskEngine): readonly ForkRowView[] | null {
  const sid = eng.record?.s ?? null;
  const rows = eng.forkRows();
  if (!rows || !sid) return rows ? [] : null;
  return rows.filter((x) => x.parent === sid).map((x) => ({ k1: x.k1, parent: x.parent, turn: x.turn, ...(x.hoody ? { hoody: true as const } : {}), bad: x.bad, hidden: x.hidden, mine: x.mine }));
}

/** The AI tab's question about unconfirmed forks, for the band and the reply menu. */
export function useForkFaq(): FaqItem {
  const t = useStrings(aiStrings);
  return useMemo(() => pageFaq(t).byId.forkUnconfirmed, [t]);
}

/** Whether the part that calls this is still on screen, for an answer that comes after the panel was closed. */
export function useShown(): { readonly current: boolean } {
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => { shown.current = false; };
  }, []);
  return shown;
}

/** Shows pending fork recovery and the actions available to the user. */
export function ForkBand({ eng }: { eng: AskEngine }) {
  const open = useOpenChat();
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const faq = useForkFaq();
  // A Check opens what it found only while the panel still shows the chat it was pressed in.
  const shown = useShown();
  const chat = eng.record?.s ?? null;
  const rows = forkViews(eng) ?? [];
  if (rows.length === 0) return null;
  return (
    <ForkPending
      rows={rows}
      check={async (k1) => { try { return forkOutcome(await eng.checkFork(k1)); } finally { bump(); forkChanged(); } }}
      hide={async (k1) => { try { return await eng.hideFork(k1); } finally { bump(); forkChanged(); } }}
      onOpened={(sid) => {
        const ref = eng.chatRefOf(sid);
        return ref !== null && shown.current && (eng.record?.s ?? null) === chat && open({ ...ref, id: eng.slot.computer });
      }}
      faqItem={faq}
    />
  );
}
