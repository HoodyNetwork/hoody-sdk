// "Use your own account": three equal cards, always in the order Claude, Google, OpenAI, as the rows of every short list (planRows:
// Claude, Gemini, ChatGPT). Claude and Google use delegated agents (Claude Code, Antigravity). OpenAI is an ordinary provider that the
// person signs in to with ChatGPT.
//
// A card's second line is its sign-in, its third what runs the answers. A card never comes and goes with a read: while
// its state is read it says so ('checking'), and where the computer's agent is too old for the sign-in ('unavailable') it
// says that and leads to the API key. Only a caller whose own rules leave an account out drops its card.
import { providers } from '@core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../controls/Button';
import { ConfirmDialog } from '../overlays/Dialog';
import { useStrings } from '../strings';
import { Doors } from '../calm';
import { AccountCards } from './AccountCards';
import { ProviderMark } from './ProviderMark';
import strings from './ModelChooser.strings.en.json';
import s from './ModelChooser.module.css';

export type Member = 'claude' | 'antigravity';
type State = 'ready' | 'signedIn' | 'setup' | 'signedOut' | 'unknown' | 'checking' | 'unavailable';
type Account = Member | 'chatgpt';
type Device = boolean | 'checking' | 'unknown';
interface ChatGpt {
  /** null while the computer is not known yet (`device` is then 'checking'). */
  api: providers.ProvidersApi | null;
  device?: Device;
  /** OpenAI's own setup: the ChatGPT sign-in where the agent can run it, else the API key. */
  onSignIn: () => void;
  onManage?: () => void;
  onModels?: () => void;
  refresh?: () => void;
  retryDevice?: () => void;
}

export interface Memberships {
  chatgpt?: ChatGpt;
  claude?: State;
  antigravity?: State;
  selected?: Member;
  onChoose?: (member: Member) => void;
  onSetup?: (member: Member) => void;
  /** Whether this computer's agent can run Claude and Google at all could not be read: both cards say "Check again", and a
   *  press asks again. No sign-in read elsewhere stands in for that answer. */
  recheck?: () => void;
  /** The provider's API key, for a member whose sign-in this computer's agent cannot run. */
  onKey?: (member: Member) => void;
  /** The place takes the provider's key and not its plan: the card names the key alone. */
  keyOnly?: Partial<Record<Member, boolean>>;
  inheritOnly?: boolean;
  mode?: 'chat' | 'setup';
  detail?: ReactNode;
  /** An account this list itself takes the models of: what a press on its card does (sign in right here, show its models; `away`: leave
   *  for the AI page, which the card then says). It has no second button below. */
  own?: Partial<Record<Member, { press: () => void; away?: boolean }>>;
  /** Each card is its provider's one place, for the account and for the API key (the heading says so); true: a key is there, which the
   *  card says while nobody is signed in. */
  keys?: Partial<Record<Account, boolean>>;
  /** The accounts are the window's first question: drawn large, under these words; `extra`: what is known of an account beyond its
   *  sign-in (its quota). */
  lead?: { title: string; extra?: Partial<Record<Account, ReactNode>> };
}

type T = ReturnType<typeof useStrings<typeof strings>>;

/** The large cards' order. */
const DOORS: readonly Account[] = ['claude', 'chatgpt', 'antigravity'];

export const memberOf = (provider: string): Member | undefined =>
  provider === 'anthropic' ? 'claude' : provider === 'google' ? 'antigravity' : undefined;

/** The computer's agent can run this account (or it is not known yet): false only without a card, or with a too old agent. */
export const offered = (state: State | undefined): boolean => state !== undefined && state !== 'unavailable';

/** A card's second line: the sign-in, or what stands in its way. */
function signLine(t: T, id: Account, state: State, keyed = false): string {
  if (state === 'signedIn') return t(`mc.account.in.${id}`);
  if (keyed && state !== 'checking' && state !== 'ready') return t('mc.via.own_key');
  if (id === 'chatgpt') return state === 'signedOut' || state === 'setup' ? t('mc.account.chatSign') : t(`mc.account.${state}`);
  return state === 'signedOut' ? t(`mc.account.sign.${id}`) : t(`mc.account.${state}`);
}

export function accountOption(t: T, value: Member, accounts: Memberships) {
  const state = accounts[value];
  const tail = accounts.recheck ? t('mc.account.retry') : state !== 'unavailable' ? t(accounts.own?.[value]?.away && state !== 'signedIn' ? 'dir.how.ai' : `mc.via.${value}`) : accounts.onKey ? t('mc.account.keyInstead') : '';
  const icon = value === 'claude' ? 'claude' : 'google';
  return {
    value, icon, label: t(`mc.account.${value}`),
    description: [state && !accounts.keyOnly?.[value] ? signLine(t, value, state, accounts.keys?.[value]) : '', tail].filter(Boolean).join('\n'),
    isDisabled: state === 'checking' || (state === 'unavailable' && !accounts.onKey),
  } as const;
}

// Never reuse the preceding computer's version or login while a new read is pending.
export function useDevice(api: providers.ProvidersApi | null, retry = 0): Device {
  const [result, setResult] = useState<{ api: providers.ProvidersApi; value: Device }>();
  useEffect(() => {
    if (!api) return;
    let live = true;
    setResult(undefined);
    void api.version().then((v) => {
      if (live) setResult({ api, value: v.ok ? providers.cap(providers.parseVersion(v.body), providers.CAPS.device) : 'unknown' });
    });
    return () => { live = false; };
  }, [api, retry]);
  return result && result.api === api ? result.value : 'checking';
}

type Login = { state: 'signedIn' | 'signedOut' | 'setup' | 'unknown'; keyDefault?: boolean };
function useLogin(api: providers.ProvidersApi | null, retry: number) {
  const [result, setResult] = useState<{ api: providers.ProvidersApi; login: Login }>();
  useEffect(() => {
    let live = true;
    setResult(undefined);
    if (!api) return;
    void providers.readAuth(api, 'openai').then((r) => {
      if (!live) return;
      const a = r.state === 'ok' ? r.auth : null;
      const login: Login = a?.oauth_stored === true
        ? { state: 'signedIn', keyDefault: a.default === 'api_key' }
        : a?.oauth_stored !== false ? { state: 'unknown' }
        : { state: a.api_key_stored === false && !a.default ? 'setup' : 'signedOut' };
      setResult({ api, login });
    });
    return () => { live = false; };
  }, [api, retry]);
  return result && result.api === api ? result.login : null;
}

export function MembershipOptions({ accounts, computer, locked, query = '', id }: { accounts: Memberships; computer?: string; locked?: boolean; query?: string; id?: string }) {
  const t = useStrings(strings);
  const gpt = accounts.chatgpt;
  const [retry, setRetry] = useState(0);
  const readDevice = useDevice(gpt && gpt.device === undefined ? gpt.api : null, retry);
  const device = gpt?.device ?? readDevice;
  const login = useLogin(gpt && device === true ? gpt.api : null, retry);
  const [switching, setSwitching] = useState<'ask' | 'saving' | 'failed'>();
  const switchingOn = useRef<providers.ProvidersApi | null>(null);
  useEffect(() => {
    setSwitching(undefined);
    return () => { switchingOn.current = null; };
  }, [gpt?.api]);
  const state = device === false ? 'unavailable' : device === true ? login?.state ?? 'checking' : device;
  const here = computer || t('mc.computer');
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = (words: string) => terms.every((word) => words.toLowerCase().includes(word));
  const agents = (['claude', 'antigravity'] as const)
    .filter((member) => accounts[member])
    .map((member) => accountOption(t, member, accounts))
    .filter((o) => matches([o.label, o.description, o.value === 'claude' ? 'Claude Code Anthropic' : 'Antigravity Gemini'].join(' ')));
  // A key in use: the card leads to both ways, with no sign-in started, also where the sign-in could not be read.
  const gptKeyed = accounts.keys?.chatgpt === true && gpt?.onManage !== undefined && state !== 'signedIn';
  // The agent has the sign-in and could not say whether anybody is signed in: where the card is the provider's one place (`keys`) it
  // leads to both ways too, else a read that keeps failing would leave no way to the key.
  const gptUntold = !gptKeyed && accounts.keys !== undefined && device === true && state === 'unknown' && gpt?.onManage !== undefined;
  const gptLines = [signLine(t, 'chatgpt', state, gptKeyed), t(gptUntold ? 'mc.account.connect' : gptKeyed ? 'mc.via.chatgpt' : state === 'unavailable' ? 'mc.account.keyInstead' : state === 'unknown' ? 'mc.account.retry' : 'mc.via.chatgpt')];
  const showGpt = gpt && matches([t('mc.account.openai'), ...gptLines, 'OpenAI ChatGPT GPT'].join(' '));
  const ordered = [
    ...agents,
    ...(showGpt ? [{
      value: 'chatgpt' as const, icon: 'openai' as const, label: t('mc.account.openai'),
      description: gptLines.join('\n'),
      isDisabled: state === 'checking',
    }] : []),
  ];
  if (!ordered.length) return null;
  const selected = agents.find((o) => o.value === accounts.selected)?.value;
  const setup = agents.filter(({ value }) => !accounts.own?.[value] && (accounts[value] === 'setup' || accounts[value] === 'signedOut' || accounts[value] === 'unknown'));
  const showSetup = !accounts.mode && !accounts.recheck && accounts.onSetup && setup.length > 0;
  const choose = (account: Account) => {
    setSwitching(undefined);
    const own = account !== 'chatgpt' ? accounts.own?.[account] : undefined;
    if (own) return own.press();
    if (account !== 'chatgpt' && accounts.recheck) return accounts.recheck();
    if (account !== 'chatgpt') return accounts[account] === 'unavailable' ? accounts.onKey?.(account) : (accounts.onChoose ?? accounts.onSetup)?.(account);
    if (!gpt || state === 'checking') return;
    if (gptKeyed || gptUntold) return gpt.onManage?.();
    if (state === 'unavailable') return gpt.onSignIn();
    if (device === 'unknown' && gpt.retryDevice) return gpt.retryDevice();
    if (state === 'unknown') return setRetry((n) => n + 1);
    if (state !== 'signedIn') return gpt.onSignIn();
    if (!gpt.onModels) return gpt.onManage?.();
    if (login?.keyDefault) return setSwitching('ask');
    gpt.onModels();
  };
  return (
    <>
      {accounts.lead ? (
        <Doors<Account>
          title={accounts.lead.title}
          items={DOORS.flatMap((id) => ordered.filter((o) => o.value === id)).map((o) => ({
            id: o.value,
            mark: <ProviderMark id={o.value === 'claude' ? 'claude' : o.value === 'antigravity' ? 'google' : 'openai'} name="" size="md" />,
            name: o.value === 'chatgpt' ? 'ChatGPT' : t(`mc.account.title.${o.value}`),
            lines: o.description.split('\n'),
            ready: (o.value === 'chatgpt' ? state : accounts[o.value]) === 'signedIn' || accounts.keys?.[o.value] === true,
            closed: locked || switching === 'saving' ? t('save.wait') : o.isDisabled ? o.description.split('\n')[0] : undefined,
            extra: accounts.lead?.extra?.[o.value],
          }))}
          onOpen={choose}
        />
      ) : <AccountCards<Account>
        id={id}
        label={t('mc.accounts')}
        help={t(accounts.keys ? 'mc.accountsKeys' : 'mc.accountsHelp')}
        options={ordered.map((o) => ({ ...o, title: t(`mc.account.title.${o.value}`) }))}
        value={switching && showGpt ? 'chatgpt' : selected}
        isDisabled={locked || switching === 'saving'}
        onChange={choose}
      />}
      {gpt?.api && showGpt && switching && login?.keyDefault && (
        <ConfirmDialog
          overlayId="model-openai-payment"
          isOpen
          title={t('mc.account.switchTitle', { computer: here })}
          body={switching === 'failed' ? t('mc.account.switchFailed') : t('mc.account.keyDefault', { computer: here })}
          confirmLabel={t(switching === 'failed' ? 'mc.account.retry' : 'mc.account.switch')}
          confirmDisabled={locked}
          busy={switching === 'saving'}
          onOpenChange={(open) => { if (!open) setSwitching(undefined); }}
          onConfirm={async () => {
            if (switching === 'failed') {
              setSwitching(undefined);
              setRetry((n) => n + 1);
              return;
            }
            const api = gpt.api;
            if (!api) return;
            setSwitching('saving');
            switchingOn.current = api;
            const result = await providers.setDefault(api, 'openai', 'oauth');
            if (switchingOn.current !== api) return;
            if (result.state !== 'saved') return setSwitching('failed');
            setSwitching(undefined);
            setRetry((n) => n + 1);
            gpt.refresh?.();
            gpt.onModels?.();
          }}
        />
      )}
      {/* The OpenAI card saves a model for the agent, whichever way it is signed in (an older agent's by its key). */}
      {accounts.mode === 'chat' && <p className={s.note}>{t(showGpt ? agents.length ? 'mc.account.agentPlans' : 'mc.account.agentOpenAI' : setup.length === agents.length ? 'mc.account.where' : 'mc.account.agent')}</p>}
      {showSetup && <p className={s.note}>{t('mc.account.where')}</p>}
      {showSetup && (
        <div className={s.actions}>
          {setup.map(({ value }) => (
            <Button key={value} variant="secondary" size="sm" isDisabled={locked} onPress={() => accounts.onSetup?.(value)}>
              {accounts[value] === 'signedOut' ? t(`mc.account.sign.${value}`) : t(`mc.account.connect.${value}`)}
            </Button>
          ))}
        </div>
      )}
      {selected && !switching && accounts.detail}
    </>
  );
}

/** The button under a chosen account (`accountOption`): it says and does what the choice's own line says. While the state is
 *  read it is busy, not off: it keeps the keyboard and takes no press, so "Check again" pressed twice starts nothing else. */
export function MembershipAction({ member, accounts, locked }: { member: Member; accounts: Memberships; locked?: boolean }) {
  const t = useStrings(strings);
  const state = accounts[member];
  if (state === 'checking') return <span><Button variant="secondary" busy>{t('mc.account.checking')}</Button></span>;
  const setup = !accounts.onChoose || state !== 'ready' && state !== 'signedIn';
  const action = accounts.recheck ?? (setup ? accounts.onSetup ?? accounts.onChoose : accounts.onChoose);
  return (
    <span><Button variant="secondary" isDisabled={locked || !action} onPress={() => action?.(member)}>
      {t(accounts.recheck ? 'mc.account.retry' : setup ? state === 'signedOut' ? 'mc.account.sign' : 'mc.account.connect' : 'mc.account.choose')}
    </Button></span>
  );
}
