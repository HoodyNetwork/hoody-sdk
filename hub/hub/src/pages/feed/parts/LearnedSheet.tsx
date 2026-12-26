// Learned: what the person told this Feed, each line with its day and Remove, and how often a suggested answer was theirs.
import { Drawer, Drawing, EmptyState, Heading, ItemList, Stack, artNotebook, formatDate, useStrings } from '@kit';
import { changes, useChange } from '../data';
import type { Feed } from '../types';
import { wishShown } from '../words';
import strings from '../strings.en.json';
import { ChangeOutcome } from './ChangeOutcome';
import { Panel } from './Panel';
import { useSheetFocus, useSheetNeeds } from './sheetFocus';

export function LearnedSheet({ feed, inline, onClose }: { feed: Feed; inline?: boolean | undefined; onClose: () => void }) {
  const t = useStrings(strings);
  const remove = useChange(changes.removeWish);
  const { wishes } = feed.settings;
  const { same, of } = feed.matchSmall;
  const focus = useSheetFocus();
  const needs = useSheetNeeds();
  const outcome = remove.outcome ? <ChangeOutcome change={remove} /> : undefined;
  const body = (
    <Stack gap={4}>
      <Stack gap={2}>
        <Heading>{t('learned.wishes')}</Heading>
        {wishes.length === 0
          ? <EmptyState size="sm" icon="check" picture={<Drawing art={artNotebook} />} title={t('learned.empty')} />
          : <ItemList label={t('learned.wishes')} items={wishes.map((w) => ({
              id: w.id, title: wishShown(w.text, t), meta: [formatDate(w.at)] as const,
              actions: { inline: [{ id: `remove-${w.id}`, label: t('learned.remove'), name: t('learned.removeWhat', { wish: wishShown(w.text, t) }), busy: remove.running, onPress: () => void remove.run({ feed: feed.id, wish: w.id }) }] as const },
            }))} />}
      </Stack>
      <Stack gap={2}>
        <Heading>{t('learned.match')}</Heading>
        <span>{of > 0 ? t('learned.same', { same, of }) : t('learned.sameNone')}</span>
      </Stack>
    </Stack>
  );
  if (inline) return <Panel title={t('learned.title')} outcome={outcome}>{body}</Panel>;
  return (
    <Drawer isOpen onOpenChange={(o) => { if (!o) onClose(); }} closeFocus={focus} actions={needs} overlayId="feed-learned" resizeKey="feed-learned" size="sm" title={t('learned.title')} subtitle={t('learned.sub')} outcome={outcome}>
      {body}
    </Drawer>
  );
}
