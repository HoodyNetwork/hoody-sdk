// The mark at a Bot with something nobody has looked at yet, whatever the Bot does now. Something new: the dot of the menu and of the
// notification list, at the Bot's figure in a list (BotMark `fresh`, named here for who cannot see it), on a card after its state; a
// failed run: in words, beside the name (`children`). Opening the Bot's chat takes it away (data.ts useReportSeen).
import { NewSaid, StatusPill, UnreadMark } from '@kit';
import type { ReactNode } from 'react';
import type { BotRow } from '../data';
import { reportAbout, useReportWords } from '../reportWords';
import s from './ReportMark.module.css';

/** Something new that did not fail: the dot says it. */
export const isFresh = (bot: Pick<BotRow, 'report' | 'wrote'>): boolean => {
  const r = bot.report ?? bot.wrote;
  return !!r && !ranBadly(r);
};
/** A scheduled run that failed; not a message that says why an answer did not come. */
const ranBadly = (r: NonNullable<BotRow['report']>): boolean => r.failed && !r.message;

export function ReportMark({ report, children }: { report: NonNullable<BotRow['report']>; children?: ReactNode }) {
  const words = useReportWords();
  const word = words.mark(report), failed = ranBadly(report);
  if (children === undefined) return failed ? <StatusPill tone="danger">{word}</StatusPill> : <UnreadMark unread label={word} />;
  return (
    <span className={failed ? s.named : undefined}>
      <span className={failed ? s.name : undefined}>{children}</span>
      {failed ? <>{' '}<span className={s.mark}><StatusPill tone="danger" tip={reportAbout(report) || undefined}>{word}</StatusPill></span></> : <NewSaid label={word} />}
    </span>
  );
}
