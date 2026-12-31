// "Started with ...": what was chosen when this browser started, in one line beside what it is, and the window that changes it.
// The line stands on what the browser says, so it is the same after the page loads again and for a browser an agent started.
import { useState } from 'react';
import { Dialog, FormSection, Notice, TextButton, byLocale, showToast, useStrings } from '@kit';
import { Term } from '@kit/look';
import type { Entry } from '../data';
import mainStrings from '../strings.en.json';
import { MoreFields } from './MoreOptions';
import { useChange, type WindowProps } from './shared';
import { moreFault } from './start';
import { changeOf, isSame, startAgain, type StartedWith } from './started';
import strings from './strings.en.json';
import s from './startWith.module.css';

/** As many as fit beside the browser's own signs. The rest is one word with a card. */
const SHOWN = 3;
const listOf = byLocale(locale => new Intl.ListFormat(locale, { type: 'unit', style: 'short' }));
const languages = byLocale(locale => new Intl.DisplayNames(locale, { type: 'language' }));
const languageOf = (code: string) => { try { return languages().of(code) ?? code; } catch { return code; } };

function useWords() {
  const t = useStrings(strings);
  return ({ more, hidden, permits, others }: StartedWith): string[] => {
    const sites = more.only ? more.only.split('\n') : [];
    return [
      more.locale && languageOf(more.locale), more.zone,
      sites.length === 1 ? t('with.site', { site: sites[0]! }) : sites.length > 1 && t('with.sites', { count: sites.length }),
      more.phone && t('with.phone'), more.look !== 'usual' && t(`with.${more.look}`), more.profile && t('with.profile', { name: more.profile }),
      permits.length > 0 && t('with.allow', { count: permits.length }), more.hideAddress && t('with.hidden'), more.natural && t('with.natural'),
      // Late: its address stands right above, among the browser's signs.
      (more.proxy || hidden) && t('with.proxy'), !more.display && t('with.bare'), others > 0 && t('with.others', { count: others }),
    ].filter((word): word is string => !!word);
  };
}

export function StartedLine({ entry, isDisabled, onChange }: { entry: Entry; isDisabled: boolean; onChange: () => void }) {
  const t = useStrings(strings);
  const words = useWords();
  if (!entry.started) return null;
  const all = words(entry.started);
  const rest = all.slice(SHOWN);
  return <p className={s.line}>
    <span>{all.length ? t('with', { list: listOf().format(all.slice(0, SHOWN)) }) : t('with.usual')}</span>
    {rest.length > 0 && <>{' '}<Term tip={listOf().format(rest)}>{t('with.rest', { count: rest.length })}</Term></>}
    {' '}<TextButton aria-label={t('with.changeLong')} isDisabled={isDisabled} onPress={onChange}>{t('with.change')}</TextButton>
  </p>;
}

export function StartWith({ entry, started, title, close }: WindowProps & { started: StartedWith }) {
  const t = useStrings(strings);
  const tm = useStrings(mainStrings);
  const { which, run } = useChange();
  // As it ran when the window opened. Another run of it closes the window (view.tsx).
  const [was] = useState(started);
  const [to, setTo] = useState(was.more);
  // What it runs with now is right as it is, also where an agent wrote it another way than these fields ask for.
  const wrong = moreFault({ ...to, proxy: to.proxy === was.more.proxy ? '' : to.proxy, only: to.only === was.more.only ? '' : to.only });
  const same = isSame(changeOf(was, to));
  return <Dialog isOpen onOpenChange={close} overlayId="browsers-inside" size="lg" sign="window" title={t('with.title')} meta={title} why={t('with.why')}
    busy={!!which} dirty={!same} {...(which ? {} : { guardParams: ['win', 'sel'] })} primaryLabel={t('restart.go')} primaryDisabled={same || !!wrong} primaryDisabledReason={same ? t('with.same') : t('with.fault')}
    onPrimary={() => run('restart', async () => {
      await startAgain(entry, was, to);
      showToast({ tone: 'ok', title: t('restarted') });
    })}>
    <Notice level="warn">{t('with.loses')}</Notice>
    <FormSection>
      <MoreFields value={to} onChange={setTo} computer={entry.computer} noLimit={was.limits ? undefined : tm('onlyOld', { name: entry.computer.name })} isDisabled={!!which} wrong={wrong} isRunning
        proxyWhy={was.hidden ? t('with.proxyHidden') : was.login && to.proxy === was.more.proxy ? t('with.proxyLogin') : undefined} />
    </FormSection>
  </Dialog>;
}
