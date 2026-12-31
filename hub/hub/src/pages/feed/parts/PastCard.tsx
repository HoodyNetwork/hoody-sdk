// A card from before this visit, opened from "Earlier cards" as the agent keeps it: what it asked, the answer, and what came of it. It takes
// no answer; one that can still be changed has the way to its place on the Map. Nothing here is guessed: a card the agent does not keep any
// more is said to be so, and the answer stands there all the same.
import { Button, Drawer, ErrorState, Facts, Heading, LinkButton, RowNote, Skeleton, Stack, TextButton, useStrings } from '@kit';
import { useState } from 'react';
import type { Before } from '../before';
import { usePastCard } from '../data';
import { linkOf, thingAt } from '../outcome';
import pageStrings from '../strings.en.json';
import { CardSheet } from './LookSheet';
import { Panel } from './Panel';
import { Said } from './Said';
import { useSheetFocus, useSheetNeeds } from './sheetFocus';
import strings from './Run.strings.en.json';

export interface PastCardProps {
  feed: string;
  past: Before;
  /** The name of the Bot of a card. */
  nameOf: (bot: string) => string;
  /** In the cards' place, not over them (Panel.tsx Instead). */
  inline: boolean;
  onMap: (place: string) => void;
  onBack: () => void;
  onClose: () => void;
}

export function PastCard({ feed, past, nameOf, inline, onMap, onBack, onClose }: PastCardProps) {
  const t = useStrings(strings);
  const ts = useStrings(pageStrings);
  const focus = useSheetFocus();
  const needs = useSheetNeeds();
  const { data: card, isError, error, refetch } = usePastCard(feed, past.card);
  /** Which of its results is open, whole. */
  const [open, setOpen] = useState<number | null>(null);
  if (card && open !== null) return <CardSheet card={card} open={open} bot={nameOf(card.bot)} given={undefined} answers={undefined} inline={inline} onClose={() => setOpen(null)} />;
  const title = card?.title ?? past.question;
  const body = (
    <Stack gap={3}>
      <Facts columns={1} label={t('card.yours')} items={[{ label: t('card.yours'), value: past.value || (past.says === 'card.notForMe' ? ts(past.says) : t(past.says ?? 'card.ignored')) }]} />
      {!card && isError && (error as { code?: unknown } | null)?.code === 'card_not_found' ? <RowNote>{t('look.notKept')}</RowNote>
        : !card && isError ? <ErrorState size="sm" title={t('look.failed')} error={error} onRetry={() => void refetch()} />
        : !card ? <Skeleton variant="detail" rows={3} />
        : (
          <>
            {card.body !== '' && <RowNote><span data-literal=""><Said>{card.body}</Said></span></RowNote>}
            {card.outcomes?.map((x, i) => (
              <Stack key={x.point} gap={1}>
                <Heading>{x.title}</Heading>
                {x.text !== '' && <span data-literal=""><Said>{x.text}</Said></span>}
                {thingAt(x, '') !== null ? <TextButton icon="maximize" aria-label={ts('made.openWhat', { title: x.title })} onPress={() => setOpen(i)}>{t('card.look')}</TextButton>
                  : linkOf(x) !== '' && <LinkButton size="sm" chip={false} href={linkOf(x)}>{t('card.open')}</LinkButton>}
              </Stack>
            ))}
          </>
        )}
    </Stack>
  );
  const change = past.place === '' ? undefined : <Button chip={false} aria-label={ts('map.changeWhat', { question: past.question })} onPress={() => onMap(past.place)}>{ts('map.change')}</Button>;
  if (inline) return <Panel title={title} onBack={onBack} primary={change}>{body}</Panel>;
  return <Drawer sign="feed" isOpen onOpenChange={(x) => { if (!x) onClose(); }} onBack={onBack} closeFocus={focus} actions={needs} overlayId="feed-earlier-card" resizeKey="feed-earlier" size="md" title={title} secondary={change} cancel={ts('made.close')}>{body}</Drawer>;
}
