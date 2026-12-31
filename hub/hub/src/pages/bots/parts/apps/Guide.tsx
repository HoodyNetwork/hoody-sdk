// The one form of the chat app windows in a browser: a step at a time, each with one thing to do, one thing to copy and a drawing of
// what the app shows there. What is finished folds to a row. Nothing here sends: the window (ChatAppsTab) holds the tokens, the code
// and every change, and hands in what a step needs.
import { Button, CodeBlock, CodeLine, Disclosure, LinkButton, QrButton, SecretField, Why, openOutside, useIsPhone, useStrings, type StringKey } from '@kit';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Doors } from '../../../../kit/calm';
import { StepActs as Acts, StepCopy, StepGuide, StepNote, StepSay, StepWait as Waits, StepWay, type StepGuideProps } from '../../../../kit/steps/StepGuide';
import { botAddress, groupCommandText, groupMode, mentionOnly, pairLink, pairingMinutes } from '../../chatFlow';
import { CHANNEL_KINDS, type Channel, type ChannelKind, type ChannelSetup } from '../../data';
import { pageFaq } from '../../faq';
import botStrings from '../../strings.en.json';
import { HANDLE_SLOT, withHandle } from '../AppHandle';
import { BOTFATHER_URL, withBotFather } from '../botFather';
import handleWords from '../handle.strings.en.json';
import { AppMark } from './AppMark';
import { GlimpseView } from './GlimpseView';
import type { GlimpseId, Names } from './glimpses';
import { AFTER, CONNECT, DISCORD_BOT, DISCORD_NEW, HEARS, SLACK_APPS,groupLink, heldBack, readsOf, slackNewApp, stepCount, type AfterStep, type ConnectStep } from './guide';
import strings from './guide.strings.en.json';

type K = StringKey<typeof strings>;
export const APP_NAME: Record<ChannelKind, string> = { telegram: 'Telegram', discord: 'Discord', slack: 'Slack' };

/** The bot's own names for the drawings and the commands. */
export function namesOf(c: Channel | undefined, name: string): Names {
  const at = c ? botAddress(c)?.at : undefined;
  const bot = at ?? '@Bot';
  return { bot, name: c?.identity?.name || name, bind: (c && groupCommandText(c, 'bind', bot)) ?? '' };
}

export interface StepProps extends Omit<StepGuideProps, 'picture'> {
  glimpse?: GlimpseId;
  names: Names;
  /** A question about the step, closed, with its answer in the page's own questions. */
  why?: 'owner' | 'groups' | 'privacy' | undefined;
}

function StepWhy({ of }: { of: NonNullable<StepProps['why']> }) {
  const t = useStrings(strings);
  const b = useStrings(botStrings);
  const { byId } = pageFaq(b);
  if (of === 'owner') return <Why question={b('setup.owner.why')} faq={{ item: byId.chatOwner, label: b('flow.owner.more') }}>{t('why.owner')}</Why>;
  if (of === 'groups') return <Why question={b('flow.group.why')} faq={{ item: byId.groupChats, label: b('flow.group.whyMore') }}>{t('reads.answers')}</Why>;
  return <Why question={b('setup.privacy.why')} faq={{ item: byId.telegramPrivacy, label: b('flow.privacy.more') }}>{b('setup.privacy.whyText')}</Why>;
}

/** One step: what to do in a line, the way to do it, and beside it what the app shows there. */
export function Step({ glimpse, names, why, say, children, ...step }: StepProps) {
  return (
    <StepGuide {...step} say={typeof say === 'string' ? withBotFather(say) : say} picture={glimpse && <GlimpseView id={glimpse} names={names} />}>
      {children}
      {why && <StepWhy of={why} />}
    </StepGuide>
  );
}

/** The one thing to copy, in a box of its own. */
function Copy({ value, label }: { value: string; label: string }) {
  return <StepCopy><CodeLine value={value} copyLabel={label} /></StepCopy>;
}

/** The way into the app. Yellow until it was pressed; then the window's own next button leads. */
function Go({ href, went, onGo, children }: { href: string; went: boolean; onGo: () => void; children: string }) {
  return <div><LinkButton href={href} variant={went ? 'secondary' : 'primary'} chipIcon="external" onPress={onGo}>{children}</LinkButton></div>;
}

/** The same link as a code for the phone's camera, for someone whose app is there. */
function ByPhone({ url }: { url: string }) {
  const t = useStrings(strings);
  const at = useRef<HTMLSpanElement>(null);
  const open = useRef<(() => void) | null>(null);
  const keep = useCallback((f: (() => void) | null) => { open.current = f; }, []);
  return (
    <span ref={at}>
      <Button variant="secondary" icon="qr" chip={false} aria-haspopup="dialog" onPress={() => open.current?.()}>{t('owner.telegram.phone')}</Button>
      <QrButton url={url} name={t('owner.telegram.phoneName')} keyed logo="bot" anchor={at} openRef={keep} />
    </span>
  );
}

/** Which app: a press leads on at once. */
export function PickApp({ onPick }: { onPick: (k: ChannelKind) => void }) {
  const t = useStrings(strings);
  const b = useStrings(botStrings);
  return <Doors title={t('pick')} items={CHANNEL_KINDS.map((k) => ({ id: k, mark: <AppMark kind={k} size={32} />, name: b(`chan.kind.${k}`), lines: [b(`chan.kind.${k}.help`)] }))} onOpen={onPick} />;
}

export interface ConnectProps {
  kind: ChannelKind;
  at: number;
  onAt: (at: number) => void;
  /** The way into the app was pressed at this step. */
  went: boolean;
  onWent: () => void;
  botName: string;
  setup: ChannelSetup | undefined;
  /** The step's field, as the window holds it. */
  field: ReactNode;
  /** Name, the webhook choice: closed until wanted. */
  options: ReactNode;
  /** What the last press came to, beside the field it is about. */
  notice?: ReactNode;
}

/** The steps before the app is connected. */
export function ConnectGuide({ kind, at, onAt, went, onWent, botName, setup, field, options, notice }: ConnectProps) {
  const t = useStrings(strings);
  const steps = CONNECT[kind];
  const step = steps[at] ?? 'make';
  const word = (x: ConnectStep | AfterStep) => (x === 'server' || x === 'owner' ? t(x) : t(`${kind}.${x}` as K));
  const last = at === steps.length - 1;
  const after = last ? AFTER[kind][0] : steps[at + 1];
  const manifest = kind === 'slack' ? (setup?.manifest ?? '') : '';
  const filled = slackNewApp(manifest);
  const common = {
    id: `${kind}-${step}`, title: word(step), at: at + 1, of: stepCount(kind), then: after ? word(after) : undefined,
    done: steps.slice(0, at).map((x) => ({ id: x, title: word(x) })), onBack: (id: string) => onAt(steps.indexOf(id as ConnectStep)),
    names: namesOf(undefined, botName), glimpse: `${kind}.${step}` as GlimpseId,
  };
  const byHand = <CodeBlock label={t('slack.make.manifest')} code={manifest} lang="json" maxHeight="md" />;
  if (step === 'make')
    return (
      <Step {...common} say={kind === 'slack' && !filled ? t('slack.make.sayCopy') : t(`${kind}.make.say` as K)}>
        {kind === 'telegram' && <Copy value="/newbot" label={t('copyCommand')} />}
        {kind === 'discord' && <Copy value={botName} label={t('copyName')} />}
        {kind === 'slack' && !filled && manifest !== '' && byHand}
        <Go href={kind === 'telegram' ? BOTFATHER_URL : kind === 'discord' ? DISCORD_NEW : filled || `${SLACK_APPS}?new_app=1`} went={went} onGo={onWent}>
          {kind === 'slack' && !filled ? t('slack.make.openPlain') : t(`${kind}.make.open` as K)}
        </Go>
        {filled && <Disclosure title={t('slack.make.byHand')}><StepSay>{t('slack.make.byHandSay')}</StepSay>{byHand}</Disclosure>}
      </Step>
    );
  return (
    <Step {...common} say={t(`${kind}.${step}.say` as K)}>
      {step === 'appToken' && <Copy value="connections:write" label={t('copyScope')} />}
      {kind !== 'telegram' && <div><LinkButton href={kind === 'discord' ? DISCORD_BOT : SLACK_APPS} variant="secondary" size="sm" chipIcon="external">{t(`${kind}.${step}.open` as K)}</LinkButton></div>}
      {notice}
      {field}
      {last && options}
    </Step>
  );
}

export interface OwnerProps {
  channel: Channel;
  name: string;
  /** The owner code, while one is held. */
  code: string | null;
  onWipe: () => void;
  onGet: () => void;
  busy: boolean;
  /** Why no code can be made now. */
  off?: ReactNode;
  /** What happened to the last code, and the way to cancel it. */
  notes: ReactNode;
}

/** Connected, nobody owns it yet: in Discord first the server, then the code. */
export function OwnerGuide({ channel: c, name, code, onWipe, onGet, busy, off, notes }: OwnerProps) {
  const t = useStrings(strings);
  const b = useStrings(botStrings);
  const h = useStrings(handleWords);
  const kind = c.kind;
  const app = APP_NAME[kind];
  const names = namesOf(c, name);
  const onPhone = useIsPhone();
  const [inServer, setInServer] = useState(kind !== 'discord' || c.chatRows.length > 0);
  const [went, setWent] = useState(false);
  const of = stepCount(kind);
  const before = CONNECT[kind].map((x) => ({ id: x, title: t(`${kind}.${x}` as K) }));
  if (!inServer) {
    const invite = c.identity?.inviteUrl ?? '';
    return (
      <Step id="discord-server" title={t('server')} say={t('server.say')} at={of - 1} of={of} done={before} then={t('owner')} glimpse="discord.server" names={names}>
        {!invite && <Waits>{t('server.none')}</Waits>}
        <Acts>
          {invite && <Go href={invite} went={went} onGo={() => setWent(true)}>{t('server.open')}</Go>}
          <Button variant={went ? 'primary' : 'secondary'} onPress={() => setInServer(true)}>{t('server.next')}</Button>
        </Acts>
      </Step>
    );
  }
  const link = code === null ? null : pairLink(c, code);
  const addr = botAddress(c);
  const at = addr?.at;
  const chat = addr?.link ? addr : null;
  const field = code !== null && <SecretField label={t('owner.code')} value={code} copyPrimary={link === null} description={<span><span>{b('chan.codeNote')}</span> <span>{t('owner.codeNote', { min: pairingMinutes(c) })}</span></span>} onWipe={onWipe} />;
  // Only an app that is connected hears the code: until then the step says what it waits for.
  const connected = HEARS.has(c.state);
  return (
    <Step
      id={`${kind}-owner`} stage={code === null ? 'ask' : 'code'} title={t('owner')} at={of} of={of} glimpse={`${kind}.owner`} names={names} why="owner"
      say={code === null ? t('owner.say') : link ? t('owner.telegram') : t(kind === 'slack' ? 'owner.slack' : 'owner.discord')}
      done={[...before, ...(kind === 'discord' ? [{ id: 'server', title: t('server') }] : [])]}
    >
      {code === null && (off ?? (connected ? (
        <Acts>
          <Button variant="primary" busy={busy} onPress={onGet}>{t('owner.get')}</Button>
          {/* Without a code yet this only opens the Bot's chat; with one the button below carries the code. */}
          {chat && <LinkButton href={chat.link} variant="secondary" chipIcon="external">{h('open', { at: chat.at })}</LinkButton>}
        </Acts>
      ) : <Waits>{t('owner.connecting', { app })}</Waits>))}
      {link && (
        <>
          {/* The link carries the code: it opens on the press and never stands in the page. */}
          <Acts>
            <Button variant="primary" chipIcon="external" onPress={() => { openOutside(link, { shownAs: `https://t.me/${at?.slice(1) ?? ''}` }); }}>{t('owner.telegram.open')}</Button>
            {!onPhone && <ByPhone url={link} />}
          </Acts>
          <Disclosure title={t('owner.telegram.hand')}>
            {at && <StepSay>{withHandle(t('owner.telegram.handSay', { at: HANDLE_SLOT }), c)}</StepSay>}
            {field}
          </Disclosure>
        </>
      )}
      {!link && field}
      {code !== null && <Waits>{t('owner.waits', { app })}</Waits>}
      {notes}
    </Step>
  );
}

/** The way a group or a channel joins: bring the bot there, one message, and the answer to its request. */
export function JoinGuide({ channel: c, name, onRequest, onSettings }: { channel: Channel; name: string; /** Opens the request of that chat. */ onRequest: (chatId: string) => void; onSettings: () => void }) {
  const t = useStrings(strings);
  const kind = c.kind;
  const names = namesOf(c, name);
  const [there, setThere] = useState(false);
  const [went, setWent] = useState(false);
  const mode = groupMode(c);
  const asks = c.chatRows.find((x) => x.kind === 'group' && x.state === 'requested');
  const title = t(`join.title.${kind}`);
  if (asks) {
    const chat = asks.title || asks.platformChat;
    return <Step id="join-asks" title={t('bind.asks', { name: chat })} say={t('bind.asks.say')} names={names} done={[{ id: 'there', title }, { id: 'bind', title: t('bind.title') }]}><div><Button variant="primary" onPress={() => onRequest(asks.id)}>{t('bind.asks.go')}</Button></div></Step>;
  }
  const blocked = mode === 'off' ? 'bind.off' : mode === null ? 'bind.unknown' : names.bind === '' ? 'bind.command' : null;
  if (blocked) return <Step id="join-blocked" title={title} say={t(blocked)} names={names}><div><Button variant="primary" onPress={onSettings}>{t('bind.settings')}</Button></div></Step>;
  if (!there) {
    const link = kind === 'telegram' ? groupLink(c) : kind === 'discord' ? (c.identity?.inviteUrl ?? '') : '';
    const at = botAddress(c)?.at;
    return (
      <Step
        id="join-there" title={title} at={1} of={2} then={t('bind.title')} names={names}
        say={kind === 'telegram' && !link ? (at ? withHandle(t('join.telegram.byHand', { at: HANDLE_SLOT }), c) : t('join.telegram.byHandNoName')) : t(`join.${kind}`)}
        glimpse={kind === 'discord' ? 'discord.server' : kind === 'slack' ? 'slack.join' : 'telegram.join'}
      >
        {kind === 'slack' && <Copy value={`/invite ${names.bot}`} label={t('copyCommand')} />}
        {mode === 'allowlist' && <StepNote>{t('bind.listed')}</StepNote>}
        <Acts>
          {link && kind !== 'slack' && <Go href={link} went={went} onGo={() => setWent(true)}>{t(kind === 'telegram' ? 'join.telegram.open' : 'join.discord.open')}</Go>}
          <Button variant={went || !link ? 'primary' : 'secondary'} onPress={() => setThere(true)}>{t('join.next')}</Button>
        </Acts>
      </Step>
    );
  }
  return (
    <Step id="join-bind" title={t('bind.title')} why={mentionOnly(c) ? 'groups' : undefined} say={mode === 'open' ? t('bind.open') : t(kind === 'telegram' ? 'bind.telegram' : 'bind.other')} at={2} of={2} names={names} done={[{ id: 'there', title }]} onBack={() => setThere(false)} glimpse={`${kind}.bind`}>
      <Copy value={names.bind} label={t('copyCommand')} />
      <Waits>{t('bind.waits')}</Waits>
    </Step>
  );
}

export type Checked = 'done' | 'paused' | 'resumeUnknown' | 'pauseUnknown' | null;
type HeldStep = 'privacy.off' | 'privacy.again' | 'privacy.check' | 'content.on' | 'check.discord' | 'scopes.add' | 'scopes.events' | 'scopes.install';

export interface ReadsProps {
  channel: Channel;
  name: string;
  /** Asks the app anew: it stops for a moment and starts again. Absent while it is paused. */
  onCheck?: (() => void) | undefined;
  checking: boolean;
  /** What the last check came to. */
  checked: Checked;
  onResume: () => void;
  onToken: () => void;
  onSettings: () => void;
}

/** What it reads in groups, and how the app is told to pass on more. */
export function ReadsGuide({ channel: c, name, onCheck, checking, checked, onResume, onToken, onSettings }: ReadsProps) {
  const t = useStrings(strings);
  const kind = c.kind;
  const names = namesOf(c, name);
  const at = botAddress(c)?.at;
  const [walk, setWalk] = useState<number | null>(kind === 'telegram' ? null : 0);
  const [went, setWent] = useState(false);
  const [asked, setAsked] = useState(false);
  const go = (n: number) => { setWent(false); setWalk(n); };
  const held = heldBack(c) || c.reason === 'missing_intent';
  if (!held)
    return (
      <Step id="reads-ok" title={t(`row.reads.${readsOf(c)}` as K)} say={t(kind === 'slack' && readsOf(c) === 'addressed' ? 'reads.okSlack' : 'reads.ok')} names={names}>
        {readsOf(c) === 'addressed' && <><StepNote>{t('reads.answers')}</StepNote><div><Button variant="secondary" onPress={onSettings}>{t('row.setting')}</Button></div></>}
      </Step>
    );
  if (walk === null) {
    const link = groupLink(c, true);
    return (
      <Step id="reads" title={t('reads.title')} say={t('reads.why.telegram')} names={names} glimpse="telegram.admin" why="privacy">
        <StepWay title={t('reads.one')} say={t('reads.one.say')}>
          {link && <Go href={link} went={went} onGo={() => setWent(true)}>{t('reads.one.open')}</Go>}
          {went && <Waits>{t('reads.one.waits')}</Waits>}
        </StepWay>
        <StepWay title={t('reads.all')} say={withBotFather(t('reads.all.say'))}>
          <div><Button variant="secondary" onPress={() => go(0)}>{t('reads.all.go')}</Button></div>
        </StepWay>
      </Step>
    );
  }
  const inGroups = c.chatRows.some((x) => x.kind === 'group' && x.state === 'approved');
  const steps: readonly HeldStep[] = kind === 'telegram' ? ['privacy.off', ...(inGroups ? ['privacy.again' as const] : []), 'privacy.check'] : kind === 'discord' ? ['content.on', 'check.discord'] : ['scopes.add', 'scopes.events', 'scopes.install'];
  const step = steps[walk] ?? steps[0]!;
  const common = {
    id: `reads-${step}`, title: t(step), at: walk + 1, of: steps.length, names,
    done: steps.slice(0, walk).map((x) => ({ id: x, title: t(x) })), onBack: (id: string) => go(steps.indexOf(id as HeldStep)),
    then: steps[walk + 1] ? t(steps[walk + 1]!) : undefined,
  };
  const acts = (href: string, open: K, label: K) => (
    <Acts>
      {href && <Go href={href} went={went} onGo={() => setWent(true)}>{t(open)}</Go>}
      <Button variant={went || !href ? 'primary' : 'secondary'} onPress={() => go(walk + 1)}>{t(label)}</Button>
    </Acts>
  );
  switch (step) {
    case 'privacy.off':
      return (
        <Step {...common} say={at ? withHandle(t('privacy.off.say', { at: HANDLE_SLOT }), c, withBotFather) : t('privacy.off.sayNoName')} glimpse="telegram.privacy">
          <Copy value="/setprivacy" label={t('copyCommand')} />
          {acts(BOTFATHER_URL, 'telegram.make.open', 'privacy.off.next')}
        </Step>
      );
    case 'privacy.again':
      return (
        <Step {...common} say={t('privacy.again.say')} glimpse="telegram.again">
          {acts(groupLink(c), 'privacy.again.open', 'privacy.again.next')}
        </Step>
      );
    case 'content.on':
      return (
        <Step {...common} say={<>{t('reads.why.discord')} {t('content.on.say')}</>} glimpse="discord.content">
          {acts(DISCORD_BOT, 'discord.token.open', 'content.on.next')}
        </Step>
      );
    case 'scopes.add':
      return (
        <Step {...common} say={<>{t('reads.why.slack')} {t('scopes.add.say')}</>} glimpse="slack.scopes">
          <Copy value="channels:history" label={t('copyScope')} />
          <Copy value="groups:history" label={t('copyScope')} />
          {acts(SLACK_APPS, 'slack.token.open', 'scopes.add.next')}
        </Step>
      );
    case 'scopes.events':
      return (
        <Step {...common} say={t('scopes.events.say')} glimpse="slack.events">
          <Copy value="message.channels" label={t('copyEvent')} />
          <Copy value="message.groups" label={t('copyEvent')} />
          <div><Button variant="primary" onPress={() => go(walk + 1)}>{t('scopes.add.next')}</Button></div>
        </Step>
      );
    case 'scopes.install':
      return <Step {...common} say={t('scopes.install.say')} glimpse="slack.install"><div><Button variant="primary" onPress={onToken}>{t('scopes.install.next')}</Button></div></Step>;
    default: {
      // The answer comes with the next read of the app, once it runs again: until then this says that it is checking.
      const running = checking || (asked && c.state === 'starting');
      const line: K | null = running ? null : !asked || checked === null ? null : checked === 'done' ? 'check.still' : checked === 'paused' ? 'check.paused' : 'check.unknown';
      return (
        <Step {...common} say={t(step === 'check.discord' ? 'check.discord.say' : 'privacy.check.say')}>
          <div><Button variant="primary" busy={running} isDisabled={!onCheck} onPress={() => { setAsked(true); onCheck?.(); }}>{t('check.go')}</Button></div>
          {running && <Waits>{t('check.running')}</Waits>}
          {line && <StepNote live>{t(line)}</StepNote>}
          {(checked === 'paused' || !onCheck) && !running && <div><Button variant="secondary" onPress={onResume}>{t('do.paused')}</Button></div>}
        </Step>
      );
    }
  }
}