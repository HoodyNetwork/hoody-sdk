// TaskReport in the terminal: the same words, folded to the same five lines, with the web's buttons as words. The newest long
// report on screen has a key of its own, `o`, drawn on its button; the others open with Tab and Enter. A terminal has no soft end,
// so a folded report ends on a line of its own with "…". There is no browser tab to open, so no sign for one.
import { Button, CopyButton, LinkButton, Prose, usePageShortcuts, useStrings } from '@kit';
import { useContext, useMemo } from 'react';
import { Box, Text, useBoxSize } from '@term/prim';
import type * as Web from './TaskReport';
import { ReportPlace, useNewestReport, useReportOpen } from './taskReport.open';
import { copyOf, FOLD_LINES, looksLong } from './taskReport.pure';
import strings from './TaskReport.strings.en.json';

export type { TaskReportProps } from './TaskReport';

const KEY = 'o';
const MORE = '…';

/** In a row's head the word is part of the head's one line: plain text. Above a report it is a line of its own (below). */
export const ReportEnding: typeof Web.ReportEnding = ({ state }) => <>{useStrings(strings)(`report.${state}`)}</>;

export const TaskReport: typeof Web.TaskReport = ({ report, id, at = 0, title, href, ending = false }) => {
  const t = useStrings(strings);
  const [open, setOpen] = useReportOpen(id);
  const keepPlace = useContext(ReportPlace);
  const copied = useMemo(() => copyOf(report), [report]);
  const [size, onSize] = useBoxSize();
  const long = size ? size.height > FOLD_LINES + 1 : looksLong(report.body);
  const folded = long && !open;
  const keyed = useNewestReport(id, at, long);
  const toggle = () => keepPlace(() => setOpen(!open));
  usePageShortcuts([{ key: KEY, label: t('report.key'), run: toggle, enabled: keyed }]);
  return (
    <Box dir="column" shrink={0} alignSelf="stretch">
      {ending && report.state ? <Text colour={report.state === 'failed' ? 'danger' : 'muted'}>{t(`report.${report.state}`)}</Text> : null}
      {report.body !== '' ? (
        // The box drops the lines under the fold, and says so with the "…" under it.
        <Box dir="column" shrink={0} alignSelf="stretch" drops={folded} {...(folded ? { maxHeight: FOLD_LINES } : {})}>
          <Box dir="column" shrink={0} alignSelf="stretch" onSize={onSize}><Prose text={report.body} /></Box>
        </Box>
      ) : null}
      {folded ? <Text colour="muted">{MORE}</Text> : null}
      {report.cut && !folded ? <Text colour="muted">{t(href ? 'report.cutOpen' : 'report.cut')}</Text> : null}
      {report.body !== '' || href ? (
        <Box dir="row" wrap gapX={2} shrink={0}>
          {long ? <Button variant="ghost" size="sm" aria-label={title ? t(open ? 'report.showLessOne' : 'report.showAllOne', { title }) : undefined} {...(keyed ? { shortcut: KEY } : {})} onPress={toggle}>{t(open ? 'report.showLess' : 'report.showAll')}</Button> : null}
          {href ? <LinkButton href={href} size="sm" variant="ghost">{t('report.open')}</LinkButton> : null}
          {report.body !== '' ? <CopyButton text={copied} label={t('report.copy')} /> : null}
        </Box>
      ) : null}
    </Box>
  );
};
