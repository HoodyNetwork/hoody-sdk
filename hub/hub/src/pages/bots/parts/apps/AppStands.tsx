// What a connected chat app needs, over its settings in a browser: one line, and the one button that puts it right. Nothing while it
// simply works: the window's head says that. It sends nothing: the window hands in what each press does.
import { Band, Button, useStrings } from '@kit';
import { homeLack } from '../../chatFlow';
import type { Channel } from '../../data';
import { APP_NAME } from './Guide';
import { stopOf, type Stop } from './guide';
import strings from './guide.strings.en.json';

/** Where the button of the line leads. */
export type NeedPart = 'owner' | 'chats' | 'reads' | 'token' | 'updates';

interface Need {
  line: string;
  more?: string | undefined;
  /** `sends`: the press is a change by itself, held off while another one runs; the others only open a page. */
  go?: { label: string; press: () => void; sends?: boolean } | undefined;
}

export interface AppStandsProps {
  channel: Channel;
  /** Every app of the Bot is paused, by the Bot's own switch. */
  allPaused: boolean;
  /** A new token went in and the app has not started with it yet. */
  tokenSent: boolean;
  /** A change is running, or whether the last one went through is not known. */
  busy: boolean;
  /** The page in view says it itself. */
  onUpdates: boolean;
  onPart: (p: NeedPart) => void;
  onWebhook: () => void;
  onRun: (on: boolean) => void;
}

export function AppStands({ channel: c, allPaused, tokenSent, busy, onUpdates, onPart, onWebhook, onRun }: AppStandsProps) {
  const t = useStrings(strings);
  const app = APP_NAME[c.kind];
  const asks = c.chatRows.filter((x) => x.kind === 'group' && x.state === 'requested').length;
  const stop = tokenSent ? null : stopOf(c);
  const press: Record<Stop, () => void> = {
    webhook: onWebhook,
    token: () => onPart('token'),
    intent: () => onPart('reads'),
    elsewhere: () => onRun(true),
    paused: () => onRun(true),
    owner: () => onPart('owner'),
    poller: () => onPart('token'),
    twin: () => onPart('token'),
  };
  const need = (): Need | null => {
    if (tokenSent || (c.state === 'starting' && stop === null)) return { line: t('stands.connecting', { app }) };
    // The Bot's own switch holds every app: resuming this one alone would change nothing.
    if (allPaused && (stop === null || stop === 'paused')) return { line: t('stop.paused'), more: t('stop.pausedAll.say') };
    if (stop !== null) return { line: t(`stop.${stop}`, { app }), more: t(`stop.${stop}.say`), go: { label: t(`do.${stop}`), press: press[stop], sends: stop === 'webhook' || stop === 'elsewhere' || stop === 'paused' } };
    if (c.state === 'degraded' || c.state === 'conflict') return { line: t('stands.trouble') };
    if (c.state !== 'running' && c.state !== 'needs_owner') return { line: t('stands.off') };
    if (asks > 0) return { line: t('stands.asks', { count: asks }), more: t('line.asks'), go: { label: t('do.asks'), press: () => onPart('chats') } };
    return homeLack(c) && !onUpdates ? { line: t('stands.noHome'), go: { label: t('do.home'), press: () => onPart('updates') } } : null;
  };
  const now = need();
  if (now === null) return null;
  // Someone's own choice, or a matter of seconds, is no fault.
  const calm = stop === null || stop === 'paused';
  return (
    <div data-app-stands="">
      <Band tone={calm ? 'neutral' : 'warn'} size="table" /* noDetails: how the app stands, as the agent reports it; no request was refused */
        {...(now.go ? { actions: <Button size="sm" variant="primary" isDisabled={busy && now.go.sends === true} onPress={now.go.press}>{now.go.label}</Button> } : {})}>
        <b>{now.line}</b>{now.more && <> {now.more}</>}
      </Band>
    </div>
  );
}
