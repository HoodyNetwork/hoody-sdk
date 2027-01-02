// The Bots that have written something nobody has seen yet, as a group of the list (the terminal and a place without the list have
// BotReports.tsx): one row per Bot, the newest first, each opening that Bot's chat. Opening it is what takes the row away, on every
// device; nothing here marks it read. The dot and the group's name say that it is new; the line says what it wrote, and that a run failed.
// The same rows in the same order as in the bell's window (shell/bar/now/NewFromBots.tsx).
import { newestUnseen } from '@core';
import { When, formatAge, useShellData } from '@kit';
import { Face } from '@kit/chat/Face';
import { links as bots, reportAbout, useReportWords } from '../../bots/links';
import { rowLine } from './noticeBits';
import { FIRST, TopRow, TopRows, useMore } from './TopRows';
import { shortWhen } from './when';

/** `isNarrow`: times say themselves short. `isTight`: the rows' form for a list with little room (TopRow). */
export function BotReportRows({ isNarrow = false, isTight = false }: { isNarrow?: boolean; isTight?: boolean }) {
  const words = useReportWords();
  const rows = newestUnseen(useShellData().reports);
  const { all, more } = useMore();
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <TopRows label={words.title} more={more(rows.length, shown.length)}>
      {shown.map(({ key, name, report }) => {
        const at = new Date(report.at).toISOString();
        return (
          <TopRow
            key={key}
            id={`report ${key}`}
            sign={<Face kind="bot" size={32} name={name} state={report.failed ? 'failed' : 'rest'} />}
            unread
            name={name}
            href={bots.item(key)}
            says={rowLine({ what: [report.failed && !report.message && words.mark(report), reportAbout(report)].filter(Boolean).join(' · '), where: '', when: null })}
            when={<When at={at} text={isNarrow ? formatAge(at) : shortWhen(at)} />}
            isTight={isTight}
          />
        );
      })}
    </TopRows>
  );
}
