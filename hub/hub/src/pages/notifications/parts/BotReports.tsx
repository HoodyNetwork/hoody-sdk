// The Bots whose last scheduled run nobody has looked at yet, above the notices: one row per Bot, the newest first (as
// in the bell's window), each opening that Bot's chat. Opening it is what takes the row away, on every device; nothing here marks
// it read. No row, no part.
import { hostEnv, newestUnseen } from '@core';
import { AnatomySection, Button, ItemList, usePageLink, useShellData, useStrings } from '@kit';
import { useState, type ReactNode } from 'react';
import { links as bots, reportAbout, useReportWords } from '../../bots/links';
import { chatLink } from '../../ai/links';
import strings from '../strings.en.json';
import { countedRow } from './noticeBits';
import { shortWhen } from './when';

/** A terminal has few lines and the notices start under these rows: it shows the first two, the rest on a press. */
const FIRST = 2;
function useFirst<T>(all: readonly T[]): { rows: readonly T[]; more: ReactNode } {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  if (hostEnv().browserPage === true || all.length <= FIRST) return { rows: all, more: null };
  return {
    rows: open ? all : all.slice(0, FIRST),
    more: <Button variant="ghost" onPress={() => setOpen(!open)}>{open ? t('needs.fewer') : t('needs.more', { n: all.length - FIRST })}</Button>,
  };
}

export function BotReports() {
  const words = useReportWords();
  const served = usePageLink('bots');
  const { rows, more } = useFirst(newestUnseen(useShellData().reports));
  if (rows.length === 0 || !served) return null;
  return countedRow(
      <AnatomySection id="bot-reports" title={words.title} state={{ kind: 'ready' }}>
        <ItemList
          label={words.title}
          items={rows.map(({ key, name, report }) => {
            const about = reportAbout(report);
            const when = shortWhen(new Date(report.at).toISOString());
            return {
              id: `report-${key}`,
              title: name,
              name: `${words.open(name)}. ${words.mark(report)}`,
              href: bots.item(key),
              leading: 'hoody-bots' as const,
              status: { tone: report.failed && !report.message ? ('danger' as const) : ('info' as const), label: words.mark(report) },
              meta: about ? ([about, when] as const) : ([when] as const),
            };
          })}
        />
        {more}
      </AnatomySection>,
  );
}

export function WaitingChats() {
  const t = useStrings(strings);
  const served = usePageLink('ai');
  const { rows, more } = useFirst((useShellData().waitingChats ?? []).flatMap((chat) => {
    const href = chatLink(chat);
    return href ? [{ id: href, href, title: chat.title || t('waiting.chat'), name: chat.title || t('waiting.chat'), ...(chat.elsewhere ? { meta: [chat.elsewhere] as const } : {}) }] : [];
  }));
  if (!served || !rows.length) return null;
  return countedRow(
    <AnatomySection id="waiting-chats" title={t('period.needs')} state={{ kind: 'ready' }}>
      <ItemList label={t('period.needs')} items={rows} />
      {more}
    </AnatomySection>,
  );
}
