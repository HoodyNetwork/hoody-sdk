// The Topics list: one group per page that explains something (its icon and name, once), one closed question per topic.
// A question opens its answer in place. Each is an anchor (#guide-topic-<page>-<id>): a link to one opens it and brings
// it into view.
import { hostEnv } from '@core';
import { Disclosure, RowNote, useLocationHash, usePagePart, type IconName, type PixelSignName } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import type { GuideTopic } from '../data';
import s from './guide.module.css';

/** The icon each page has in the menu; a page not named here takes the Topics section's own. */
const PAGE_ICON: Readonly<Record<string, IconName>> = { computers: 'hoody-virtual-server', support: 'mail', referrals: 'share', mail: 'inbox' };

const PAGE_SIGN: Readonly<Record<string, PixelSignName>> = {
  computers: 'computer', support: 'headset', referrals: 'referrals', mail: 'mail', files: 'folder', bots: 'bot',
  board: 'board', account: 'account', billing: 'wallet', programs: 'program', ai: 'ai', domains: 'web',
  notes: 'notes', schedules: 'schedule', scripts: 'scripts', vault: 'lock', keys: 'key', vms: 'vm',
};

const anchorOf = (topic: GuideTopic): string => `guide-topic-${topic.pageId}-${topic.id}`;

/** The topics by page, in the order the pages give them. */
function byPage(topics: readonly GuideTopic[]): GuideTopic[][] {
  const groups = new Map<string, GuideTopic[]>();
  for (const topic of topics) {
    const group = groups.get(topic.pageId);
    if (group) group.push(topic);
    else groups.set(topic.pageId, [topic]);
  }
  return [...groups.values()];
}

export function TopicList({ topics }: { topics: readonly GuideTopic[] }) {
  const hash = useLocationHash();
  const part = usePagePart();
  const groups = useMemo(() => byPage(topics), [topics]);
  const asked = topics.some((topic) => anchorOf(topic) === hash) ? hash : '';
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(asked ? [asked] : []));
  const setTopic = (id: string, isOpen: boolean) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (isOpen) next.add(id);
      else next.delete(id);
      return next;
    });
  // The topic the address names, on arrival and on every later change while the page stays open.
  useEffect(() => {
    if (!asked) return;
    setOpen((cur) => (cur.has(asked) ? cur : new Set(cur).add(asked)));
    // A terminal opens the answer too; it has no document to scroll.
    const frame = hostEnv().browserPage === true ? requestAnimationFrame(() => part(asked)?.scrollIntoView?.({ block: 'start' })) : null;
    return () => { if (hostEnv().browserPage === true && frame !== null) cancelAnimationFrame(frame); };
  }, [asked, part]);

  return (
    <ul className={s.list}>
      {groups.map((group) => (
        <li key={group[0]!.pageId} className={s.topicGroup}>
          <span className={s.topicPage}>
            <RowNote sign={hostEnv().browserPage === true
              ? { pixel: PAGE_SIGN[group[0]!.pageId] ?? 'book' }
              : { icon: PAGE_ICON[group[0]!.pageId] ?? 'guide' }}>{group[0]!.pageTitle}</RowNote>
          </span>
          <ul className={s.list}>
            {group.map((topic) => {
              const id = anchorOf(topic);
              return (
                <li key={id} id={id} className={s.topic}>
                  <Disclosure title={topic.title} level={3} isExpanded={open.has(id)} onExpandedChange={(isOpen) => setTopic(id, isOpen)}>
                    <p className={s.topicBody}>{topic.body}</p>
                  </Disclosure>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}
