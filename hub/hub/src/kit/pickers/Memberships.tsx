// Claude and Google use delegated agents. ChatGPT authenticates the existing OpenAI provider.
import { providers } from '@core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../controls/Button';
import { ConfirmDialog } from '../overlays/Dialog';
import { useStrings } from '../strings';
import { AccountCards } from './AccountCards';
import strings from './ModelChooser.strings.en.json';
import s from './ModelChooser.module.css';

export type Member = 'claude' | 'antigravity';
type State = 'ready' | 'signedIn' | 'setup' | 'signedOut' | 'unknown';
type Account = Member | 'chatgpt';
type Device = boolean | 'checking' | 'unknown';
interface ChatGpt {
  api: providers.ProvidersApi;
  device?: Device;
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
  inheritOnly?: boolean;
  mode?: 'chat' | 'setup';
  detail?: ReactNode;
}

export const memberOf = (provider: string): Member | undefined =>
  provider === 'anthropic' ? 'claude' : provider === 'google' ? 'antigravity' : undefined;

export function accountOption(t: ReturnType<typeof useStrings<typeof strings>>, value: Member, computer: string, accounts: Memberships) {
  const state = accounts[value];
  const via = t(`mc.via.${value}`, { computer: computer || t('mc.computer') });
  const icon = value === 'claude' ? 'claude' : 'google';
  return { value, icon, label: t(`mc.account.${value}`), description: state ? [via, t(`mc.account.${state}`)].join('\n') : via } as const;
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

export function MembershipOptions({ accounts, computer, locked, query = '' }: { accounts: Memberships; computer?: string; locked?: boolean; query?: string }) {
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
    .filter((id) => accounts[id])
    .map((id) => accountOption(t, id, here, accounts))
    .filter((o) => matches([o.label, o.description, o.value === 'claude' ? 'Anthropic' : 'Gemini'].join(' ')));
  const showGpt = gpt && state !== 'unavailable' && matches([t('mc.account.chatgpt'), t('mc.via.chatgpt'), 'OpenAI', t(`mc.account.${state}`)].join(' '));
  const options = [
    ...agents,
    ...(showGpt ? [{
      value: 'chatgpt' as const, icon: 'openai' as const, label: t('mc.account.chatgpt'),
      description: [t('mc.via.chatgpt'), t(`mc.account.${state}`)].join('\n'),
      isDisabled: state === 'checking',
    }] : []),
  ];
  if (!options.length) return null;
  const selected = agents.find((o) => o.value === accounts.selected)?.value;
  const setup = agents.filter(({ value }) => accounts[value] !== 'signedIn' && accounts[value] !== 'ready');
  const showSetup = !accounts.mode && accounts.onSetup && setup.length > 0;
  const showChatAction = showGpt && (state === 'signedOut' || state === 'setup' || state === 'unknown');
  const choose = (id: Account) => {
    setSwitching(undefined);
    if (id !== 'chatgpt') return (accounts.onChoose ?? accounts.onSetup)?.(id);
    if (!gpt || state === 'checking' || state === 'unavailable') return;
    if (device === 'unknown' && gpt.retryDevice) return gpt.retryDevice();
    if (state === 'unknown') return setRetry((n) => n + 1);
    if (state !== 'signedIn') return gpt.onSignIn();
    if (!gpt.onModels) return gpt.onManage?.();
    if (login?.keyDefault) return setSwitching('ask');
    gpt.onModels();
  };
  return (
    <>
      <AccountCards<Account>
        label={t('mc.accounts')}
        options={options.map((o) => ({ ...o, title: t(`mc.account.title.${o.value}`) }))}
        value={switching && showGpt ? 'chatgpt' : selected}
        isDisabled={locked || switching === 'saving'}
        onChange={choose}
      />
      {showGpt && switching && login?.keyDefault && (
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
            setSwitching('saving');
            switchingOn.current = gpt.api;
            const result = await providers.setDefault(gpt.api, 'oauth');
            if (switchingOn.current !== gpt.api) return;
            if (result.state !== 'saved') return setSwitching('failed');
            setSwitching(undefined);
            setRetry((n) => n + 1);
            gpt.refresh?.();
            gpt.onModels?.();
          }}
        />
      )}
      {accounts.mode === 'chat' && <p className={s.note}>{t(showGpt && device === true ? agents.length ? 'mc.account.agentPlans' : 'mc.account.agentOpenAI' : setup.length === agents.length ? 'mc.account.where' : 'mc.account.agent')}</p>}
      {showSetup && <p className={s.note}>{t('mc.account.where')}</p>}
      {(showSetup || showChatAction) && (
        <div className={s.actions}>
          {showSetup && setup.map(({ value }) => (
            <Button key={value} variant="secondary" size="sm" isDisabled={locked} onPress={() => accounts.onSetup?.(value)}>
              {accounts[value] === 'signedOut' ? t(`mc.account.sign.${value}`) : t(`mc.account.connect.${value}`)}
            </Button>
          ))}
          {showChatAction && (
            <Button variant="secondary" size="sm" isDisabled={locked} onPress={() => choose('chatgpt')}>
              {t(state === 'unknown' ? 'mc.account.retry' : 'mc.account.chatSign')}
            </Button>
          )}
        </div>
      )}
      {selected && !switching && accounts.detail}
    </>
  );
}

export function MembershipAction({ member, accounts, locked }: { member: Member; accounts: Memberships; locked?: boolean }) {
  const t = useStrings(strings);
  const state = accounts[member];
  const setup = !accounts.onChoose || state !== 'ready' && state !== 'signedIn';
  const action = setup ? accounts.onSetup ?? accounts.onChoose : accounts.onChoose;
  return (
    <span><Button variant="secondary" isDisabled={locked || !action} onPress={() => action?.(member)}>
      {t(setup ? state === 'signedOut' ? 'mc.account.sign' : 'mc.account.connect' : 'mc.account.choose')}
    </Button></span>
  );
}
