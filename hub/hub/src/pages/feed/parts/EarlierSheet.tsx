// "Earlier cards", behind More: what was answered in this visit, the newest first, with where each question is from and the way
// back to its card. How far the Bot is with an answer is said in one place only, the line over the cards (BotLine.tsx). Everything that
// was ever decided stands on the Map, one press further.
import { Button, Drawer, EmptyState, SettingGroup, SettingRow, useStrings } from '@kit';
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
  /** In the cards' place, not over them (Panel.tsx Instead). */
  inline: boolean;
  onGo: (place: number) => void;
  onMap: () => void;
  onClose: () => void;
}

export function EarlierSheet({ all, inline, onGo, onMap, onClose }: EarlierSheetProps) {
  const t = useStrings(strings);
  const ts = useStrings(pageStrings);
  const focus = useSheetFocus();
  const needs = useSheetNeeds();
  const body = all.length === 0 ? <EmptyState size="sm" icon="page-feed" title={t('earlier.empty')} body={t('earlier.emptyBody')} /> : (
    <SettingGroup>
      {all.map(({ place, card, answer }) => (
        <SettingRow
          key={card.id}
          label={card.title}
          help={[answer, card.why && (saysWhere(card.why) ? card.why : t('card.from', { source: card.why }))].filter(Boolean).join(' · ')}
          actions={place === null ? undefined : <Button size="sm" chip={false} aria-label={t('earlier.go', { title: card.title })} onPress={() => { onClose(); onGo(place); }}>{t('earlier.show')}</Button>}
        />
      ))}
    </SettingGroup>
  );
  const map = <Button chip={false} icon="board" onPress={onMap}>{ts('top.map')}</Button>;
  if (inline) return <Panel title={t('earlier.title')} primary={map}>{body}</Panel>;
  return <Drawer isOpen onOpenChange={(open) => { if (!open) onClose(); }} closeFocus={focus} actions={needs} overlayId="feed-earlier" resizeKey="feed-earlier" size="md" title={t('earlier.title')} subtitle={t('earlier.sub')} secondary={map}>{body}</Drawer>;
}
