// Where people write to the Bot: every way is a row that is pressed. Nothing connected yet: each chat app opens its own setup, and
// the Bot's own web address opens its form. Connected ones stand first, a problem before all, the rest behind "Add another".
import { Button, CopyButton, Icon, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import { useState } from 'react';
import { HelpPop } from '@kit/calm/HelpPop';
import { botAddress, type Waiting } from '../../chatFlow';
import { CHANNEL_KINDS, type BotLink, type BotView, type Channel, type ChannelKind, type LinkOffer } from '../../data';
import { keyStateOf } from '../../logic';
import strings from '../../strings.en.json';
import { AppHandle, AppWho } from '../AppHandle';
import { AppMark } from '../apps/AppMark';
import { useLinkReadyState } from '../LinkReady';
import { addressSays, appWays, freeKinds } from './reach.pure';
import words from './reach.strings.en.json';
import desk from './desk.module.css';
import s from './reach.module.css';

export interface ReachProps {
  bot: BotView;
  /** Undefined until they are read. */
  channels: readonly Channel[] | undefined;
  failed: boolean;
  paused: boolean;
  /** Undefined until it is read; null: it has none. */
  link: BotLink | null | undefined;
  /** It could not be read: the row says so and leads to its page, which reads it again. */
  linkFailed: boolean;
  offer: LinkOffer | undefined;
  /** False: the computer belongs to another account, which alone can give the Bot an address. */
  mine: boolean | undefined;
  /** Opens the setup of exactly this app over the page. */
  onAdd: (kind: ChannelKind) => void;
  /** Opens a connected app over the page, where its problem is repaired. */
  onApp: (id: string, at: 'home' | Waiting['section']) => void;
  onGiveAddress: () => void;
  onNewKey: () => void;
  /** Its address and keys. */
  linkHref: string;
}

const bare = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

export function Reach({ bot, channels, failed, paused, link, linkFailed, offer, mine, onAdd, onApp, onGiveAddress, onNewKey, linkHref }: ReachProps) {
  const t = useStrings(strings);
  const w = useStrings(words);
  const [all, setAll] = useState(false);
  const ready = useLinkReadyState(link ?? null, bot.key, bot.uid);
  const ways = appWays(channels ?? [], paused);
  const free = channels ? freeKinds(CHANNEL_KINDS, ways.map((x) => x.app.kind)) : [];
  const some = ways.length > 0 || Boolean(link);
  const showFree = !some || all;
  const address = link ? addressSays(link, ready.kind, link.keys.filter((k) => keyStateOf(k, Date.now()) === 'active').length) : null;
  const toAdd = free.length + (link === null ? 1 : 0);

  const help = (
    <HelpPop label={w('help')} title={w('address')} facts={[w('help.key'), w('help.off')]}>
      {w('help.what', { bot: bot.name })}
    </HelpPop>
  );
  // The row itself is pressed; this only shows that it opens.
  const go = <span className={s.go} aria-hidden="true"><Icon name="chevron-right" size="sm" /></span>;
  const closed = mine === false ? w('notYours') : offer && offer.door !== 'ready' ? t(`link.door.${offer.door}`) : null;
  return (
    <div className={s.reach} data-bot-reach="">
      {!some && channels && <p className={desk.quiet}>{w('none', { bot: bot.name })}</p>}
      {!channels && <p className={desk.quiet}>{w(failed ? 'unread' : 'reading')}</p>}
      <Rows label={t('place.reach')}>
        {ways.map(({ app, tone, wait }) => {
          // The name is a link of its own: it lies over the row's press. How many people stands with the state, where nothing is cut.
          const who = botAddress(app)?.link ? <AppHandle channel={app} className={s.handle} /> : <AppWho channel={app} />;
          const stands = [t(`chan.state.${paused ? 'paused' : app.state}`), app.people > 0 && t('apps.meta.people', { count: app.people })].filter(Boolean).join(' · ');
          return (
            <ThingRow
              key={app.id} mark={<AppMark kind={app.kind} size={22} name={t(`chan.kind.${app.kind}`)} />} name={app.label}
              line={wait ? (wait.kind === 'requested' ? t('flow.wait.requested', { count: wait.count }) : t(`flow.wait.${wait.kind}`)) : who}
              state={{ tone, label: wait ? t(`flow.wait.go.${wait.kind}`) : stands }}
              onPress={() => onApp(app.id, wait?.section ?? 'home')}            />
          );
        })}
        {link && address && (
          <ThingRow
            sign="web" name={bare(link.url) || w('address')} state={{ tone: address.tone, label: w(`says.${address.says}`) }}
            {...(address.says === 'noKey' ? { onPress: onNewKey } : { href: linkHref })}
            actions={link.url !== '' ? <CopyButton text={link.url} label={t('row.copyLink')} /> : undefined}
          />
        )}
        {showFree && free.map((k) => (
          <ThingRow key={k} mark={<AppMark kind={k} size={22} />} name={t(`chan.kind.${k}`)} line={w(`get.${k}`)} actions={go} onPress={() => onAdd(k)} />
        ))}
        {linkFailed && <ThingRow sign="web" name={w('address')} line={w('address.unread')} href={linkHref} />}
        {showFree && link === null && (
          <ThingRow sign="web" name={w('address')} line={<span className={s.whole}>{closed ?? w('address.get')}</span>} {...(closed ? {} : { onPress: onGiveAddress })} actions={<>{help}{!closed && go}</>} />
        )}
      </Rows>
      {some && toAdd > 0 && (
        <Button variant="ghost" size="sm" icon={all ? 'chevron-up' : 'plus'} aria-expanded={all} onPress={() => setAll(!all)}>{w(all ? 'less' : 'more')}</Button>
      )}
    </div>
  );
}
