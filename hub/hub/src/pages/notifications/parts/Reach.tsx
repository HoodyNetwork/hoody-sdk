// "Get notified" on the web: is this browser allowed to tell the person at once (the one thing to do here), then what
// comes where, and the two emails that can be switched off. Only what can be changed is a switch or a button: the rest
// of the table is what Hoody sends, and there is no choice per kind (faq.kinds). The kinds stand folded in their
// groups; what each means shows on hover.
import { firstHelp } from '@core';
import { Button, Disclosure, FaqLink, Icon, InfoTip, PixelSign, RowNote, SettingGroup, Skeleton, SrOnly, StatusLine, useStrings, type PixelSignName, type Translate } from '@kit';
import { Area, LookPage, PageLead } from '@kit/look';
import { Suspense, type ReactNode } from 'react';
import { EmailSwitches } from '../../account/links';
import type { BrowserOverride } from '../data';
import type { pageFaq } from '../faq';
import { GROUPS, type ItemId } from '../logic';
import { SIGN } from '../sign';
import strings from '../strings.en.json';
import { PlaceLinks } from './PlaceLinks';
import s from './Reach.module.css';
import { HELPS, useAlerts } from './useAlerts';

type T = Translate<typeof strings>;
type ById = ReturnType<typeof pageFaq>['byId'];

const GROUP_SIGN: Readonly<Record<(typeof GROUPS)[number]['id'], PixelSignName>> = { machines: 'computer', paid: 'server', account: 'account', notices: SIGN.news };

/** The browser's own answer, large, with the one press that changes it. */
function Alerts({ t, alerts, byId }: { t: T; alerts: ReturnType<typeof useAlerts>; byId: ById }) {
  const { state, why } = alerts.status;
  const isOn = state === 'on';
  const can = state === 'on' || state === 'off' || state === 'ask';
  const first = firstHelp(alerts.status.platform);
  return (
    <Area title={t('h.browser.h')} sign="window" action={<FaqLink item={byId.browser}>{t('h.where.browser.more')}</FaqLink>}>
      <div className={s.hero}>
        <PixelSign name="bell" size={48} />
        <div className={s.heroWords}>
          <p className={s.big}>{t(`reach.${state}`)}</p>
          <p className={s.line}>
            {isOn ? t('reach.onLine') : can ? t('reach.askLine') : state === 'blocked' ? t('h.blocked.text') : state === 'broken' ? t('h.broken.text') : why ? t(`h.why.${why === 'ctor' ? 'no_api' : why}`) : ''}
          </p>
        </div>
        {can && (
          <div className={s.heroDo}>
            {isOn ? <><Button onPress={() => void alerts.test()}>{t('h.act.test')}</Button><Button variant="ghost" onPress={alerts.disable}>{t('h.act.disable')}</Button></>
              : <Button variant="primary" onPress={() => void alerts.enable()}>{t('h.act.enable')}</Button>}
          </div>
        )}
      </div>
      {alerts.say && <StatusLine>{alerts.say}</StatusLine>}
      {state === 'blocked' && (
        <div className={s.helps}>
          {[first, ...HELPS.filter((h) => h !== first)].map((k) => (
            <Disclosure key={k} title={t(`h.reenable.${k}.h`)} defaultExpanded={k === first}><RowNote>{t(`h.reenable.${k}`)}</RowNote></Disclosure>
          ))}
          <RowNote>{t('h.blocked.after')}</RowNote>
        </div>
      )}
    </Area>
  );
}

const tick = (t: T, on: boolean) => (on ? <><Icon name="check" size="sm" /><SrOnly>{t('reach.yes')}</SrOnly></> : <><span aria-hidden="true" className={s.none} /><SrOnly>{t('reach.no')}</SrOnly></>);

export function Reach({ uid, override, faq, byId, names }: {
  uid: string;
  override: BrowserOverride | null;
  /** The page's questions, drawn by Learn. */
  faq: ReactNode;
  byId: ById;
  /** Each kind's short name, and its whole sentence, shown on hover. */
  names: Readonly<Record<ItemId, { label: string; name: string }>>;
}) {
  const t = useStrings(strings);
  const alerts = useAlerts(uid, override);
  const { state } = alerts.status;
  const isOn = state === 'on';
  return (
    <LookPage>
      <PageLead title={t('h.tab.learn')} sign="bell" why={t('reach.lead')} tabs={<PlaceLinks current="learn" />} />
      <div data-section="browser"><Alerts t={t} alerts={alerts} byId={byId} /></div>
      <div data-section="kinds">
        <Area title={t('reach.what')} sign="list" action={<FaqLink item={byId.kinds}>{t('h.kinds.more')}</FaqLink>}>
          <div className={s.table} data-section="where">
            <div className={s.head}>
              <span />
              <span className={s.col}><b>{t('h.goes.hub')}</b><InfoTip subject={t('h.goes.hub')} text={t('reach.hubTip')} /></span>
              <span className={s.col}><b>{t('h.where.email.h')}</b><InfoTip subject={t('h.where.email.h')} text={t('reach.emailTip')} /></span>
              <span className={s.col}>
                <b>{t('reach.alert')}</b>
              </span>
            </div>
            {GROUPS.map(({ id, items: kinds, mail }) => (
              <details key={id} className={s.group}>
                <summary className={s.row}>
                  <span className={s.name}><PixelSign name={GROUP_SIGN[id]} size={24} /><span><b>{t(`h.group.${id}`)}</b><span className={s.few}>{kinds.slice(0, 3).map((k) => names[k].name).join(', ')}</span></span></span>
                  <span className={s.col}>{tick(t, true)}</span>
                  <span className={s.col}>{mail.length === kinds.length ? tick(t, true) : t('reach.some', { n: mail.length, all: kinds.length })}</span>
                  <span className={s.col}>{tick(t, isOn)}<Icon name="chevron-down" size="sm" /></span>
                </summary>
                {kinds.map((k) => (
                  <div key={k} className={s.row} data-kind-row={k}>
                    <span className={s.kind}>{names[k].name}<InfoTip subject={names[k].name} text={names[k].label} /></span>
                    <span className={s.col}>{tick(t, true)}</span>
                    <span className={s.col}>{tick(t, mail.includes(k))}</span>
                    <span className={s.col}>{tick(t, isOn)}</span>
                  </div>
                ))}
              </details>
            ))}
          </div>
        </Area>
      </div>
      <div className={s.mails}>
        <Area title={t('reach.mails')} sign="mail">
          {/* Account's own two switches: one save, one lock, one "not known yet" for both pages. */}
          <Suspense fallback={<div data-wait=""><Skeleton rows={2} /></div>}>
            <SettingGroup label={t('reach.mails')}><EmailSwitches /></SettingGroup>
          </Suspense>
        </Area>
      </div>
      <div data-section="phone" className={s.more}>
        <span>{t('h.phone.h')}</span>
        <FaqLink item={byId.iphone}>{t('h.phone.ios.h')}</FaqLink>
        <FaqLink item={byId.android}>{t('h.phone.android.h')}</FaqLink>
        <FaqLink item={byId.timing}>{t('h.timing.more')}</FaqLink>
        <FaqLink item={byId.bellInbox}>{t('h.where.bell.more')}</FaqLink>
        <FaqLink item={byId.email}>{t('h.closed.more')}</FaqLink>
      </div>
      {faq}
    </LookPage>
  );
}
