// Tabs and address line, by calls to the browser program: they work while an agent has the browser. Above the picture only where the
// browser has no screen. One with a screen brings its own, and there this stands in a window ("Address and tabs").
import { hostEnv } from '@core';
import { useState } from 'react';
import { Button, IconButton, SearchField, showErrorToast, useStrings } from '@kit';
import { typedUrl, type Item } from './logic';
import { useAct } from './useAct';
import strings from './strings.en.json';
import s from './browser.module.css';

export function AddressBar({ at, openWindow }: { at: Item; openWindow: (name: string) => void }) {
  const t = useStrings(strings);
  const { act, locked } = useAct(at);
  // undefined: the field shows the address that is open. What was typed stands until the browser is somewhere else.
  const [typed, setTyped] = useState<string>();
  const { entry } = at;
  const active = entry?.tabs?.find(tab => tab.active);
  const open = active ? `${active.id} ${active.url ?? ''}` : '';
  const [wasOpen, setWasOpen] = useState(open);
  if (open && wasOpen !== open) { setWasOpen(open); setTyped(undefined); }
  if (!active) return null;
  const visit = () => {
    const to = typedUrl(typed ?? '');
    if (!to) { showErrorToast(t('invalid'), undefined); return; }
    act('visit', { url: to, tab: active.id });
    setTyped(to);
  };
  return <div className={s.chrome}>
    <div className={s.tabs} role="group" aria-label={t('tabs')}>
      {entry?.tabs?.map(tab => <span key={tab.id} className={s.tab} data-on={tab.active ? '' : undefined}>
        <button type="button" aria-pressed={tab.active} disabled={locked} onClick={() => { if (!tab.active) act('activate', { tab: tab.id }); }}>{!tab.site || tab.site === 'about:blank' ? t('emptyTab') : tab.site}</button>
        {tab.active && (entry.session?.count ?? 0) > 1 && <IconButton icon="x" size="xs" label={t('close')} isDisabled={locked} onPress={() => openWindow('close')} />}
      </span>)}
      <IconButton icon="plus" size="sm" label={t('newTab')} isDisabled={locked} onPress={() => act('open')} />
    </div>
    <form className={s.bar} onSubmit={event => { event.preventDefault(); visit(); }}
      onFocus={event => { if (hostEnv().browserPage === true && event.target instanceof HTMLInputElement) event.target.select(); }} onBlur={() => { if (!typed?.trim()) setTyped(undefined); }}>
      <IconButton icon="arrow-left" size="sm" label={t('act.back')} isDisabled={locked} onPress={() => act('back', { tab: active.id })} />
      <IconButton icon="arrow-right" size="sm" label={t('act.forward')} isDisabled={locked} onPress={() => act('forward', { tab: active.id })} />
      <IconButton icon="reload" size="sm" label={t('act.reload')} isDisabled={locked} onPress={() => act('reload', { tab: active.id })} />
      <SearchField size="toolbar" width="full" className={s.url} label={t('url')} placeholder={t('goTo')} value={typed ?? active.url ?? ''} onChange={setTyped} onSubmit={visit} />
      <Button size="sm" type="submit" isDisabled={locked || !typed?.trim() || typed === active.url}>{t('go')}</Button>
    </form>
  </div>;
}
