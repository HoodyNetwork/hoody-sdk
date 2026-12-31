// The person's own accounts, Claude, Google and OpenAI, always there and all three equal: whether each is signed in on this computer, and
// the one press that signs in (the connect window: the plan or a key, for each of them). "Settings" opens what else belongs to that
// account right below: its state, its use for new chats, the setup terminal, copies to other computers.
import { ActionMenu, Button, Icon, ProviderMark, useStrings, type RowActionEntry } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import chooserStrings from '@kit/pickers/ModelChooser.strings.en.json';
import type { ReactNode } from 'react';
import calmStrings from '../calm.strings.en.json';
import { connectsKey, HOODY, tk, type Account } from '../logic';
import { useAi } from '../parts/ctx';
import { membershipState, noStateOf } from '../parts/modelAccounts';
import strings from '../strings.en.json';
import { QuotaWindows } from './PlanReadings';
import s from './now.module.css';

export type OwnAccount = 'claude' | 'antigravity' | 'chatgpt';
export const OWN_ACCOUNTS: readonly OwnAccount[] = ['claude', 'antigravity', 'chatgpt'];
/** Which account's key belongs to each. */
export const KEY_OF: Record<OwnAccount, string> = { claude: 'anthropic', antigravity: 'google', chatgpt: 'openai' };
/** What the list of accounts knows of one: who uses it, how the last test of its key ended, what its key's menu offers. */
export interface OwnFacts { uses?: string; status?: ReactNode; menu: readonly RowActionEntry[] }
export const isOwnAccount = (id: string | undefined): id is OwnAccount => OWN_ACCOUNTS.some((x) => x === id);

export interface OwnAccountsProps {
  open: OwnAccount | null;
  onOpen: (id: OwnAccount | null) => void;
  parts: Record<OwnAccount, ReactNode>;
  facts: Record<OwnAccount, OwnFacts>;
  /** Hoody AI, the first tile; none while the accounts are not read. */
  hoody?: { name: string; words: string; uses: string; on: boolean };
  /** Tiles of the other connected providers, in the same grid after the four. */
  others?: ReactNode;
}

export function OwnAccounts({ open, onOpen, parts, facts, hoody, others }: OwnAccountsProps) {
  const t = useStrings(strings);
  const c = useStrings(calmStrings);
  const tc = useStrings(chooserStrings);
  const { m, connect, goto } = useAi();
  const keyOf = (id: string) => (m.loads.accounts === 'ok' ? m.accounts?.find((a) => a.id === id && !a.custom) : undefined);
  const keyWords = (a: Account) => (a.ready ? tk(connectsKey(a)) : t('acc.noKey'));
  const plan = (member: 'claude' | 'antigravity', key: string): { words: string; on: boolean; ask: boolean } => {
    if (!m.realm) return { words: t('def.chooseRealm'), on: false, ask: false };
    const row = m[member];
    const state = (m.loads.claude === 'ok' ? membershipState(row, member === 'claude') : undefined) ?? noStateOf(row, m.loads.claude);
    const own = keyOf(key);
    // Both, the plan and a key: both are said.
    if (state === 'signedIn') return { words: own ? `${c('own.plan')} · ${keyWords(own)}` : c('own.plan'), on: true, ask: false };
    if (row?.state === 'outdated') return { words: member === 'claude' ? t('cc.outdated') : t('agy.outdated'), on: false, ask: false };
    if (own) return { words: keyWords(own), on: own.ready, ask: !own.ready };
    if (state === 'checking') return { words: tc('mc.account.checking'), on: false, ask: false };
    if (state === 'unknown') return { words: t('cc.unknown'), on: false, ask: true };
    if (state === 'setup') return { words: t('acc.setup'), on: false, ask: true };
    return { words: c('own.out'), on: false, ask: true };
  };
  const openai = keyOf('openai');
  const rows = [
    { id: 'claude', provider: 'anthropic', icon: 'claude', name: 'Claude', gives: c('own.claude'), ...plan('claude', 'anthropic') },
    { id: 'antigravity', provider: 'google', icon: 'google', name: 'Google', gives: c('own.google'), ...plan('antigravity', 'google') },
    { id: 'chatgpt', provider: 'openai', icon: 'openai', name: 'OpenAI', gives: c('own.openai'), words: openai ? keyWords(openai) : m.loads.accounts === 'loading' ? tc('mc.account.checking') : m.loads.accounts !== 'ok' ? t('cc.unknown') : c('own.out'), on: openai?.ready === true, ask: openai?.ready !== true && m.loads.accounts !== 'loading' },
  ] as const;
  const quota = m.realm && m.loads.claude === 'ok' ? m.antigravity?.info?.quota : undefined;
  return (
    <>
      <ul className={s.signs} aria-label={t('sec.accounts')}>
        {hoody && (
          <li className={s.sign}>
            <div className={s.signTop}>
              <span className={s.mark}><ProviderMark id={HOODY} name={hoody.name} size="md" /></span>
              <div className={s.signWords}>
                <strong className={s.signName}>{hoody.name}</strong>
                <span className={s.signState} data-on={hoody.on ? '' : undefined}>{hoody.on && <Lamp state="working" />}{hoody.words}</span>
                <span className={s.signState}>{hoody.uses}</span>
              </div>
            </div>
            <p className={s.gives}>{c('own.hoody')}</p>
            <div className={s.signActs}>
              <Button variant="secondary" chip={false} onPress={() => goto('allowance')}>{c('own.allowance')}</Button>
            </div>
          </li>
        )}
        {rows.map((r) => (
          <li key={r.id} className={s.sign} data-open={open === r.id ? '' : undefined}>
            <div className={s.signTop}>
              <span className={s.mark}><Icon name={r.icon} /></span>
              <div className={s.signWords}>
                <strong className={s.signName}>{r.name}</strong>
                <span className={s.signState} data-on={r.on ? '' : undefined}>{facts[r.id].status ?? <>{r.on && <Lamp state="working" />}{r.words}</>}</span>
                {facts[r.id].uses && <span className={s.signState}>{facts[r.id].uses}</span>}
              </div>
              {facts[r.id].menu.length > 0 && <ActionMenu items={facts[r.id].menu} title={r.name} titleIsData />}
            </div>
            {r.id === 'antigravity' && r.on && quota?.length ? <QuotaWindows windows={quota} /> : <p className={s.gives}>{r.gives}</p>}
            <div className={s.signActs}>
              {r.ask && <Button variant="secondary" chip={false} aria-label={c('own.signInTo', { name: r.name })} onPress={() => connect(r.provider)}>{c('own.signIn')}</Button>}
              <Button variant="secondary" chip={false} aria-label={open === r.id ? c('own.close') : c('own.settingsOf', { name: r.name })} onPress={() => onOpen(open === r.id ? null : r.id)}>{open === r.id ? c('own.close') : c('own.settings')}</Button>
            </div>
          </li>
        ))}
        {others}
      </ul>
      {/* All three stay mounted: a sign-in that waits in one goes on while another is looked at. */}
      {OWN_ACCOUNTS.map((id) => (
        <div key={id} className={s.open} data-place={id} hidden={open !== id}>
          {parts[id]}
        </div>
      ))}
    </>
  );
}
