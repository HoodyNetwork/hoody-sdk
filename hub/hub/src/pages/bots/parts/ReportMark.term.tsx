// The mark of a new report in the terminal: its words after the Bot's name, on the same line. The terminal cuts no name to make room.
import { StatusPill } from '@kit';
import { useReportWords } from '../reportWords';
import type * as Web from './ReportMark';

const ranBadly = (r: Parameters<typeof Web.ReportMark>[0]['report']): boolean => r.failed && !r.message;
export const isFresh: typeof Web.isFresh = (bot) => {
  const r = bot.report ?? bot.wrote;
  return !!r && !ranBadly(r);
};

export const ReportMark: typeof Web.ReportMark = ({ report, children }) => {
  const words = useReportWords().mark(report);
  return children === undefined ? <StatusPill tone={ranBadly(report) ? 'danger' : 'info'}>{words}</StatusPill> : <>{children} · {words}</>;
};
