// The Bot's archive: the rows Start over and Forget moved out of the conversation, a page of 100 at a time
// (newest page first; Older steps back, Newer forward, at the top). It reads only while open, and draws rows as the Activity
// log does. A read panel: the line under the title says how far back a page is, and there is no footer.
import { Drawer, EmptyState, ErrorState, Skeleton, TextButton, useStrings } from '@kit';
import { useState } from 'react';
import { useArchive } from '../data';
import strings from '../strings.en.json';
import archiveStrings from './ArchiveDrawer.strings.en.json';
import { LogItem } from './ActivityTab';
import s from './pane.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
  botKey: string | undefined;
  name: string;
  uid?: string;
  editable?: boolean;
  /** The Bot's current Claude Code conversation (logic.ts claudeSessionOf), for the words of its rows. */
  claudeSession?: string | null;
  /** That conversation runs on Antigravity: its rows get Antigravity's words. */
  agyLead?: boolean;
}

export function ArchiveDrawer({ open, onClose, botKey, name, uid, editable = false, claudeSession = null, agyLead = false }: Props) {
  const t = useStrings(strings);
  const ta = useStrings(archiveStrings);
  // The pages stepped back through, held with the Bot they belong to: each entry is the seq the page ends before (the
  // newest page has none). Another Bot, or a closed drawer, drops the stack (reset during render, so a return to the
  // first Bot or a reopen starts at its newest page too), and the very first render after either already reads the
  // newest page: no read ever asks one Bot's archive at another Bot's or an earlier visit's cursor.
  const [nav, setNav] = useState<{ bot: string | undefined; stack: number[] }>({ bot: botKey, stack: [] });
  if (nav.bot !== botKey || (!open && nav.stack.length > 0)) setNav({ bot: botKey, stack: [] });
  const stack = open && nav.bot === botKey ? nav.stack : [];
  const setStack = (f: (st: number[]) => number[]) => setNav({ bot: botKey, stack: f(stack) });
  const before = stack[stack.length - 1];
  const q = useArchive(botKey, before, open);
  const page = q.page;
  const oldest = page?.rows[0]?.seq;
  return (
    <Drawer overlayId="bots-archive-drawer" resizeKey="bots-archive"
      isOpen={open}
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title={t('archive.title', { name })}
      // One line under the title: what the archive is on its newest page, and how far back a stepped-back page is.
      subtitle={stack.length === 0 ? t('archive.desc') : ta('archive.back', { count: stack.length })}
      // A read panel: no footer (the header's close, Esc and the phone's back arrow close it).
    >
      <div className={s.drawerForm}>
        {(page?.hasOlder || stack.length > 0) && (
          <div className={s.older}>
            {page?.hasOlder && oldest !== undefined && (
              <TextButton icon="arrow-up" onPress={() => setStack((st) => [...st, oldest])}>
                {t('archive.older')}
              </TextButton>
            )}
            {stack.length > 0 && (
              <TextButton icon="arrow-down" onPress={() => setStack((st) => st.slice(0, -1))}>
                {t('archive.newer')}
              </TextButton>
            )}
          </div>
        )}
        {q.isPending && !page && <Skeleton rows={6} />}
        {q.isError && !page && <ErrorState size="sm" title={t('archive.error')} error={q.error} onRetry={() => void q.refetch()} />}
        {page && page.rows.length === 0 && <EmptyState size="sm" icon="logs" title={t('archive.empty')} body={t('archive.emptyBody')} />}
        {page && page.rows.length > 0 && (
          <ol className={s.log} aria-label={t('archive.title', { name })}>
            {page.rows.map((r) => (
              <LogItem botName={name} key={r.seq} row={r} fileBot={botKey && uid ? { key: botKey, uid, editable } : undefined} claudeSession={claudeSession} agyLead={agyLead} />
            ))}
          </ol>
        )}
      </div>
    </Drawer>
  );
}
