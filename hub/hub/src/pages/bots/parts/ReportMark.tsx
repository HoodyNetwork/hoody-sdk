// The mark at a Bot whose last scheduled run nobody has looked at yet: in words, beside its name (`children`), so it stands there
// whatever the Bot does now. Opening the Bot's chat takes it away (data.ts useReportSeen).
import { StatusPill } from '@kit';
import type { ReactNode } from 'react';
import type { BotRow } from '../data';
import { reportAbout, useReportWords } from '../reportWords';
import s from './ReportMark.module.css';

export function ReportMark({ report, children }: { report: NonNullable<BotRow['report']>; children?: ReactNode }) {
  const words = useReportWords();
  const tone = report.failed ? 'danger' : 'info', word = words.mark(report.failed);
  if (children === undefined) return <StatusPill tone={tone}>{word}</StatusPill>;
  return (
    <span className={s.named}>
      <span className={s.name}>{children}</span>{' '}
      <span className={s.mark}><StatusPill tone={tone} tip={reportAbout(report) || undefined}>{word}</StatusPill></span>
    </span>
  );
}
