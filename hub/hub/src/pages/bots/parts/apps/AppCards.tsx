// A Bot's chat apps on the web: one card an app, side by side. The app's own mark, its name, one state, who uses it in one line,
// what is wrong in one line, and the one button that fits. Everything else stands in the card's menu. The last card adds an app.
import { ActionMenu, Button, useStrings, type MenuEntry, type MenuList } from '@kit';
import { StateWord, type ThingState } from '@kit/look';
import type { ReactNode } from 'react';
import { PlaceHead, ThingCard, ThingCards, WideCard } from '../../../../kit/calm/ThingCards';
import { waitingOf, type Waiting } from '../../chatFlow';
import { CHANNEL_KINDS, type Channel, type ChannelKind } from '../../data';
import botStrings from '../../strings.en.json';
import rowWords from '../TabRow.strings.en.json';
import { AppWho } from '../AppHandle';
import { AppMark } from './AppMark';
import { AppsHelp } from './AppsHelp';
import strings from './apps.strings.en.json';

const TONE: Record<Channel['state'], ThingState['tone']> = {
  running: 'on',
  starting: 'soon',
  paused: 'off',
  auth_failed: 'bad',
  needs_owner: 'wait',
  degraded: 'wait',
  standby: 'off',
  conflict: 'bad',
  realm_unserved: 'off',
  stopping: 'off',
  stopped: 'off',
};

/** The place's head: the title, one quiet line, and what is for all apps at the end. */
export function AppsHead({ title, line, action, menu }: { title: string; line: string; action?: ReactNode; menu?: MenuList | undefined }) {
  const t = useStrings(strings);
  return (
    <PlaceHead id="bot-apps-title" title={title} help={<AppsHelp />} line={line} end={<>{action}{menu && <ActionMenu items={menu} label={t('menuAll')} />}</>} />
  );
}

export interface AppCardsProps {
  rows: readonly Channel[];
  /** The Bot has all its chat apps paused. */
  paused: boolean;
  label: string;
  onOpen: (id: string, at: 'home' | Waiting['section']) => void;
  onRemove: (id: string) => void;
  /** The card that adds one, last. */
  add: ReactNode;
}

export function AppCards({ rows, paused, label, onOpen, onRemove, add }: AppCardsProps) {
  // One yellow button at most: the first app that cannot work until the person acts.
  const lead = rows.find((c) => waitingOf(c, paused).some((w) => w.kind === 'signin' || w.kind === 'webhook' || w.kind === 'owner'))?.id;
  return (
    <ThingCards label={label}>
      {rows.map((c) => <AppCard key={c.id} app={c} paused={paused} lead={c.id === lead} onOpen={onOpen} onRemove={onRemove} />)}
      {add}
    </ThingCards>
  );
}

function AppCard({ app: c, paused, lead, onOpen, onRemove }: { app: Channel; lead: boolean } & Pick<AppCardsProps, 'paused' | 'onOpen' | 'onRemove'>) {
  const t = useStrings(strings);
  const b = useStrings(botStrings);
  const r = useStrings(rowWords);
  const [first, ...rest] = waitingOf(c, paused);
  const say = (w: Waiting) => (w.kind === 'owner' ? r('noOwner') : w.kind === 'requested' ? b('flow.wait.requested', { count: w.count }) : b(`flow.wait.${w.kind}`));
  const action = !first ? t('open') : first.kind === 'owner' ? t('connectOwner') : first.kind === 'requested' ? t('review') : t('fix');
  // What keeps the app from working is its state, said once; what it only has to tell stands in a line of its own.
  const stops = first !== undefined && (first.kind === 'signin' || first.kind === 'webhook' || first.kind === 'owner');
  const state: ThingState = stops ? { tone: 'wait', label: say(first) } : { tone: TONE[c.state], label: b(`chan.state.${c.state}`) };
  const uses = [c.people > 0 && b('apps.meta.people', { count: c.people }), c.chats > 0 && b('apps.meta.chats', { count: c.chats })].filter(Boolean).join(' · ');
  const said = uses || (first?.kind !== 'owner' ? t('nobody') : undefined);
  const menu: MenuList = [
    ...(first ? [{ id: 'manage', label: b('chan.manage'), icon: 'settings', opens: true, onAction: () => onOpen(c.id, 'home') } satisfies MenuEntry] : []),
    ...rest.map((w): MenuEntry => ({ id: `fix-${w.kind}`, label: b(`flow.wait.go.${w.kind}`), description: say(w), opens: true, onAction: () => onOpen(c.id, w.section) })),
    ...(first ? ['-' as const] : []),
    { id: 'remove', label: b('chan.remove'), icon: 'trash', tone: 'danger', opens: true, onAction: () => onRemove(c.id) },
  ];
  return (
    <ThingCard
      data={{ 'data-app-card': c.id }}
      mark={<AppMark kind={c.kind} size={44} name={b(`chan.kind.${c.kind}`)} />}
      menu={<ActionMenu items={menu} label={t('menuFor', { name: c.label })} />}
      name={c.label}
      state={<StateWord {...state} />}
      // Without an owner nobody can use it: that is said already.
      who={<AppWho channel={c} />}
      line={said}
      // Telegram's privacy is a choice, not a fault: its line has no yellow mark.
      wait={first && !stops && (first.kind === 'privacy' ? say(first) : <StateWord tone="wait" label={say(first)} />)}
      more={rest.length > 0 ? t('moreWaits', { count: rest.length }) : undefined}
      action={<Button variant={lead ? 'primary' : 'secondary'} chip={false} fullWidth aria-label={t('goFor', { action, name: c.label })} onPress={() => onOpen(c.id, first?.section ?? 'home')}>{action}</Button>}
    />
  );
}

/** The last card: the apps that are not connected yet, each pressed directly. */
export function AddApp({ free, onAdd }: { free: readonly ChannelKind[]; onAdd: (kind: ChannelKind | null) => void }) {
  const t = useStrings(strings);
  const b = useStrings(botStrings);
  const kinds = free.length > 0 ? free : CHANNEL_KINDS;
  return (
    <WideCard
      title={t('add.title')}
      line={t(free.length > 0 ? 'add.free' : 'add.again')}
      items={kinds.map((k) => ({ id: k, mark: <AppMark kind={k} size={24} />, name: b(`chan.kind.${k}`), label: b('apps.freeGoFor', { app: b(`chan.kind.${k}`) }) }))}
      onPick={onAdd}
      more={free.length > 0 && <Button variant="ghost" onPress={() => onAdd(null)}>{t('add.other')}</Button>}
    />
  );
}

/** None connected yet: a card for each app the Bot can use, with what it takes. */
export function FirstApps({ kinds, onAdd }: { kinds: readonly ChannelKind[]; onAdd: (kind: ChannelKind) => void }) {
  const b = useStrings(botStrings);
  return (
    <ThingCards label={b('chan.empty')}>
      {CHANNEL_KINDS.filter((k) => kinds.includes(k)).map((k) => (
        <ThingCard
          key={k}
          data={{ 'data-free-app': k }}
          mark={<AppMark kind={k} size={44} />}
          name={b(`chan.kind.${k}`)}
          line={b(`chan.kind.${k}.help`)}
          action={<Button variant="secondary" chip={false} fullWidth aria-label={b('apps.freeGoFor', { app: b(`chan.kind.${k}`) })} onPress={() => onAdd(k)}>{b('apps.freeGo')}</Button>}
        />
      ))}
    </ThingCards>
  );
}
