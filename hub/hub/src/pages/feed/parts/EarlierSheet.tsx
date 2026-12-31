// "Earlier cards", behind More: what was answered, the newest first. The cards of this visit stand first, with where each question is from
// and the way back to its card; below them is what was answered before it (before.ts), and each opens its card as the agent keeps it
// (PastCard.tsx). How far the Bot is with an answer is said in one place only, the line over the cards (BotLine.tsx).
import { Button, Drawer, EmptyState, SettingGroup, SettingRow, useStrings } from '@kit';
import type { Before } from '../before';
import pageStrings from '../strings.en.json';
import type { Card } from '../types';
import { saysWhere } from '../words';
import { Panel } from './Panel';
import { useSheetFocus, useSheetNeeds } from './sheetFocus';
import strings from './Run.strings.en.json';

/** `place` null: its card is not in the line of this visit, only its answer is still on its way. */
export interface Earlier { place: number | null; card: Card; answer: string }

export interface EarlierSheetProps {
  all: readonly Earlier[];
  before: readonly Before[];
  /** In the cards' place, not over them (Panel.tsx Instead). */
  inline: boolean;
  onGo: (place: number) => void;
  /** Opens a card from before this visit (PastCard.tsx). */
  onOpen: (past: Before) => void;
  /** With the id of a place: the Map opens there. */
  onMap: (place?: string) => void;
  onClose: () => void;
}

export function EarlierSheet({ all, before, inline, onGo, onOpen, onMap, onClose }: EarlierSheetProps) {
  const t = useStrings(strings);
  const ts = useStrings(pageStrings);
  const focus = useSheetFocus();
  const needs = useSheetNeeds();
  const body = all.length + before.length === 0 ? <EmptyState size="sm" icon="page-feed" title={t('earlier.empty')} body={t('earlier.emptyBody')} /> : (
    <SettingGroup>
      {all.map(({ place, card, answer }) => (
        <SettingRow
          key={`card/${card.id}`}
          label={card.title}
          help={[answer, card.why && (saysWhere(card.why) ? card.why : t('card.from', { source: card.why }))].filter(Boolean).join(' · ')}
          actions={place === null ? undefined : <Button size="sm" chip={false} aria-label={t('earlier.go', { title: card.title })} onPress={() => { onClose(); onGo(place); }}>{t('earlier.show')}</Button>}
        />
      ))}
      {before.map((past) => (
        <SettingRow
          key={`before/${past.key}`}
          label={past.question}
          help={past.value || (past.says === 'card.notForMe' ? ts(past.says) : t(past.says ?? 'card.ignored'))}
          // Where the agent names no card there is none to open; its place on the Map is still there.
          actions={past.card !== '' ? <Button size="sm" chip={false} aria-label={ts('made.openWhat', { title: past.question })} onPress={() => onOpen(past)}>{ts('card.open')}</Button>
            : past.place !== '' ? <Button size="sm" chip={false} aria-label={ts('map.changeWhat', { question: past.question })} onPress={() => onMap(past.place)}>{ts('map.change')}</Button> : undefined}
        />
      ))}
    </SettingGroup>
  );
  const map = <Button chip={false} icon="board" onPress={() => onMap()}>{ts('top.map')}</Button>;
  if (inline) return <Panel title={t('earlier.title')} primary={map}>{body}</Panel>;
  return <Drawer sign="feed" isOpen onOpenChange={(open) => { if (!open) onClose(); }} closeFocus={focus} actions={needs} overlayId="feed-earlier" resizeKey="feed-earlier" size="md" title={t('earlier.title')} subtitle={t('earlier.sub')} secondary={map} cancel={ts('made.close')}>{body}</Drawer>;
}
