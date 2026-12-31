// The clock and the gray examples in New chat's box. The clock's list holds what the person wrote in the chats of this computer; "Repeat"
// starts a new chat as that message's chat was started (repeat.ts), and says so before. What stands in the box stays there.
import { formatDateTime, useStrings, type StartOpts } from '@kit';
import approvalModes from '@kit/agent/ApprovalMode.strings.en.json';
import type { RefObject } from 'react';
import type { SentHost } from '../../../../kit/chat/before/SentBefore';
import type { Starter } from '../../../../kit/chat/before/Starters';
import { useExample } from '../../../../kit/chat/before/useExample';
import { useSentBefore } from '../../parts/useSentBefore';
import type { AiChats } from '../../parts/Pane.pure';
import { JUST_CHAT } from '../logic';
import { repeatOf, type Here } from '../repeat';
import strings from './start.strings.en.json';

const EXAMPLES = ['copy', 'test', 'restart', 'db'] as const;

/** One after the other in the empty box; null: the box's own words. They need a computer that can do them. */
export function useAgentExample(computer: string, box: RefObject<HTMLElement | null>, off: boolean): string | null {
  const t = useStrings(strings);
  return useExample(EXAMPLES.map((id) => t(`eg.${id}`, { computer })), box, off || !computer);
}

/** The cards under the box. */
const CARDS = [['all', 'pulse'], ['site', 'web'], ['computer', 'computer'], ['alias', 'sign'], ['disk', 'disk'], ['backup', 'clock']] as const;

export function useAgentStarters(computer: string): Starter[] {
  const t = useStrings(strings);
  return CARDS.map(([id, sign]) => ({ id, sign, words: t(`go.${id}`, { computer }) }));
}

export interface AgainAsk {
  c: AiChats;
  /** The home folder's path, once the computer said it. */
  home: string | null | undefined;
  modelName: (spec: string) => string;
  /** Where a chat started now would be, and what it does about approvals. */
  here: Here;
  /** Why nothing can start here now; '' when it can. */
  why: string;
  start: (text: string, opts: StartOpts) => void;
}

export function useAgain({ c, home, modelName, here, why, start }: AgainAsk): SentHost {
  const t = useStrings(strings);
  const tm = useStrings(approvalModes);
  const sent = useSentBefore(c.at, c.chats.rows);
  return {
    rows: sent.rows,
    more: sent.more,
    failed: !sent.rows && !!c.chats.error,
    onRetry: () => void c.chats.reread(),
    onOpen: sent.read,
    whole: sent.whole,
    onNear: (row) => void sent.whole(row),
    repeat: (row) => {
      const at = sent.chatOf(row);
      const no = (off: string) => ({ line: '', go: () => undefined, off });
      // What stops every start here comes first: without a realm each chat would seem to be in another one.
      if (why) return no(why);
      if (!at || row.cut) return no(t('again.unread'));
      const r = repeatOf(at.chat, at.asked, here);
      if (!r.ok) return no(t(`again.no.${r.why}`));
      // Just chat has no tools: no folder and nothing to approve. Any other role that is not the usual one is named. The folder stands
      // there as its whole path: two can have the same name.
      const facts = (r.role === JUST_CHAT ? [t('again.chat'), modelName(r.model)] : [
        at.chat.cwd === home ? t('again.home') : at.chat.cwd,
        ...(r.role === null ? [] : [t('again.role', { role: r.role })]),
        modelName(r.model),
        tm(r.asks === 'strict' ? 'am.state.always' : r.asks === 'asks' ? 'am.state.default' : 'am.state.everything'),
      ]).join(', ');
      return {
        line: t('again.line', { computer: c.computerName, facts }),
        facts,
        go: () => start(row.sent ?? row.text, r.opts),
      };
    },
  };
}
