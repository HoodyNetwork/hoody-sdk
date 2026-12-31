// ChatGPT's part of "Your own plans", beside Claude and Google: one row with the state of the sign-in on this computer. Signing in is the
// accounts drawer's own step for OpenAI (Connect.tsx), with both ways, the plan and a key. The row never goes away: an agent without the
// sign-in, or a state that could not be read, says so and has a next step. Disconnecting stays with OpenAI's row under Accounts.
import { Button, SettingGroup, SettingRow, useStrings } from '@kit';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readAuth } from '../flows-oauth';
import { cap, CAPS } from '../logic';
import strings from '../strings.en.json';
import { useAi } from './ctx';

type Login = 'reading' | 'in' | 'inKey' | 'out' | 'unread';

/** Mount it under the computer and realm shown (`key`): what it holds is that computer's. */
export function ChatGptSection() {
  const t = useStrings(strings);
  const { m, api, reload, connect } = useAi();
  const version = m.loads.version ?? 'ok';
  /** The computer's agent has the sign-in; null where that could not be read. */
  const device = version === 'ok' ? cap(m.caps, CAPS.device) : null;
  const [login, setLogin] = useState<Login>('reading');
  // Each read bumps it: an older answer is dropped.
  const gen = useRef(0);
  const read = useCallback(async () => {
    const g = ++gen.current;
    // A state already told stays drawn while it is read again.
    setLogin((l) => (l === 'unread' ? 'reading' : l));
    const r = await readAuth(api, 'openai');
    if (g !== gen.current || r.state === 'stale') return;
    const a = r.state === 'ok' ? r.auth : {};
    // With a key stored as well, the agent uses the one that is the default; an answer without it tells nothing.
    const used: Login = a.api_key_stored !== true || a.default === 'oauth' ? 'in' : a.default === 'api_key' ? 'inKey' : 'unread';
    setLogin(a.oauth_stored === true ? used : a.oauth_stored === false ? 'out' : 'unread');
  }, [api]);
  // Read again when the page's accounts were (a sign-in in the drawer, a disconnect under Accounts), also when that read failed: this
  // one can still answer, and if not, the row says so with Check again.
  const at = m.bundle.ended;
  useEffect(() => {
    if (device !== true) return;
    void read();
    return () => { gen.current += 1; };
  }, [device, read, at]);

  const state: Login | 'old' = version === 'loading' ? 'reading' : device === false ? 'old' : device === null ? 'unread' : login;
  const next = state === 'out' ? <Button variant="secondary" size="sm" onPress={() => connect('openai')}>{t('connect.chatgpt')}</Button>
    : state === 'unread' ? <Button variant="secondary" size="sm" onPress={() => { if (device === null) reload(); else void read(); }}>{t('claude.check')}</Button>
    : state === 'old' ? <Button variant="secondary" size="sm" onPress={() => connect('openai')}>{t('connect.apikey')}</Button>
    : undefined;
  // The Jump to index reads the literal label, which cannot know a computer; the row itself names it.
  const named: { label?: string } = { label: t('gpt.on', { computer: m.computer?.name?.trim() || t('name.computer') }) };
  return (
    <SettingGroup>
      <SettingRow
        label={t('gpt.status')}
        help={state === 'old' ? t('gpt.old') : state === 'in' ? t('gpt.in') : state === 'inKey' ? t('gpt.inKey') : state === 'out' ? t('gpt.out') : state === 'unread' ? t('gpt.unread') : t('gpt.reading')}
        actions={next}
        {...named}
      />
    </SettingGroup>
  );
}
