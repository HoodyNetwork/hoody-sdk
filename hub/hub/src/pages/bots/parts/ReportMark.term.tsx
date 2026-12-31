// The mark of a new report in the terminal: its words after the Bot's name, on the same line. The terminal cuts no name to make room.
import { StatusPill } from '@kit';
import { useReportWords } from '../reportWords';
import type * as Web from './ReportMark';

export const ReportMark: typeof Web.ReportMark = ({ report, children }) => {
  const words = useReportWords().mark(report.failed);
  return children === undefined ? <StatusPill tone={report.failed ? 'danger' : 'info'}>{words}</StatusPill> : <>{children} · {words}</>;
};
