// A Bot's @name in a chat app. Where the app has a web address for it (Telegram), the name is a link that opens the Bot there,
// in a new tab. Slack and Discord give no address that could be made from a name, so there it stays text; so does a name nobody
// knows yet (the app is still starting, or its token was refused).
import { Fragment, type ReactNode } from 'react';
import { CopyButton, Link, useStrings } from '@kit';
import { botAddress } from '../chatFlow';
import type { Channel, ChannelKind } from '../data';
import strings from '../strings.en.json';
import h from './handle.module.css';
import words from './handle.strings.en.json';
import { FACTS_IN_CELL } from './RowFacts';

const APP: Record<ChannelKind, string> = { telegram: 'Telegram', discord: 'Discord', slack: 'Slack' };

type Named = Pick<Channel, 'kind' | 'identity'>;

/** The @name, pressed to open the Bot in its app; nothing while no name is known. */
export function AppHandle({ channel, className }: { channel: Named; className?: string }) {
  const w = useStrings(words);
  const addr = botAddress(channel);
  if (!addr) return null;
  const name = <bdi dir="ltr">{addr.at}</bdi>;
  if (addr.link === '') return className ? <span className={className}>{name}</span> : name;
  return (
    <Link href={addr.link} iconEnd="external" aria-label={w('open', { at: addr.at })} {...(className ? { className } : {})}>
      {name}
    </Link>
  );
}

/** The @name with a copy button beside it, for a step in which it is typed or searched for in the app. */
export function AppHandleCopy({ channel, className }: { channel: Named; className?: string }) {
  const w = useStrings(words);
  const addr = botAddress(channel);
  if (!addr) return null;
  const cls = className ? { className } : {};
  const both = <><AppHandle channel={channel} {...cls} /> <CopyButton text={addr.at} label={w('copy')} {...cls} /></>;
  // The web keeps the two on one line; the terminal draws them as words of the sentence.
  return FACTS_IN_CELL ? <span className={h.pair}>{both}</span> : both;
}

/** The line under an app's name: who the Bot is there. Telegram: its @name, pressed to open it, and copied; Slack: the workspace;
 *  Discord: its user name. Before the app told it, the line says so, and why when the app cannot be read: never an empty place. */
export function AppWho({ channel: c, className }: { channel: Channel; className?: string }) {
  const w = useStrings(words);
  const t = useStrings(strings);
  const addr = botAddress(c);
  const user = c.identity?.username ?? '', called = `@${user}`;
  if (addr?.link) return <AppHandleCopy channel={c} {...(className ? { className } : {})} />;
  if (c.kind === 'slack' && c.identity?.team) return <bdi>{c.identity.team}</bdi>;
  if (user !== '') return <bdi dir="ltr">{called}</bdi>;
  const app = APP[c.kind];
  return c.state === 'starting' ? w('reading', { app }) : w('unread', { app, why: t(`chan.state.${c.state}`) });
}

/** The slot a sentence is asked for with: t('…', { at: HANDLE_SLOT }). It comes back where the language puts the name. */
export const HANDLE_SLOT = '{{at}}';

/** A translated sentence whose {{at}} becomes the link; every other piece goes through `draw` (default: as it is). `Handle`:
 *  AppHandleCopy where the name is needed in the app itself. */
export function withHandle(text: string, channel: Named, draw: (piece: string) => ReactNode = (p) => p, Handle: typeof AppHandle | typeof AppHandleCopy = AppHandle): ReactNode {
  return text.split(HANDLE_SLOT).map((piece, i) => (
    <Fragment key={i}>
      {i > 0 && <Handle channel={channel} />}
      {piece !== '' && draw(piece)}
    </Fragment>
  ));
}
