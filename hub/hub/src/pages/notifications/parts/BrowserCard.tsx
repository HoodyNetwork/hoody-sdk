// Browser alerts: a small state machine over the permission. Permission is asked only from the "Turn on" click,
// never on load. Blocked and unsupported say why and how to undo it, per browser. Results of the prompt, the
// test and the toggles are written into one polite live region. Every claim is true of the platform: there is
// no web-push sender, so an alert exists only while the Hub is open in a tab.
import { alertStatus, disableAlerts, enableAlerts, firstHelp, getChoice, isBroken, readEnv, showAlert } from '@core';
import { Button, Disclosure, FaqLink, Icon, Row, RowNote, Stack, StatusLine, StatusPill, useStrings } from '@kit';
import { useRef, useState } from 'react';
import type { BrowserOverride } from '../data';
import { pageFaq } from '../faq';
import strings from '../strings.en.json';

const HELPS = ['chrome', 'firefox', 'safari', 'ios', 'android'] as const;

/** Unframed browser-alerts control inside the "Browser alerts" section. */
export function BrowserCard({ uid, override }: { uid: string; override: BrowserOverride | null }) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const [env, setEnv] = useState(() => override?.env ?? readEnv());
  const [alerts, setAlerts] = useState(() => (override ? override.alerts : getChoice(uid, 'alerts')));
  const [broken, setBroken] = useState(() => (override ? override.broken : isBroken()));
  const [say, setSay] = useState('');
  const busy = useRef(false);

  const status = alertStatus(env, { alerts, broken });
  const sync = (permission?: string) => {
    setEnv((e) => (override ? { ...e, permission: permission ?? e.permission } : readEnv()));
    setAlerts(getChoice(uid, 'alerts'));
    setBroken(isBroken());
  };

  const enable = async () => {
    if (busy.current) return;
    busy.current = true;
    setSay('');
    const r = await enableAlerts(uid, env);
    busy.current = false;
    sync(r.answer === 'granted' || r.answer === 'denied' ? r.answer : undefined);
    if (r.answer === 'granted') setSay(t(r.remembered ? 'h.result.enabled' : 'h.result.enabledTemp'));
    else if (r.answer === 'denied') setSay(t('h.result.denied'));
    else setSay(t('h.result.noanswer'));
  };

  const disable = () => {
    const r = disableAlerts(uid);
    sync();
    setSay(t(r.remembered ? 'h.result.disabled' : 'h.result.disabledTemp'));
  };

  const test = async () => {
    setSay('');
    const r = await showAlert({ title: t('h.test.title'), body: t('h.test.body'), tag: 'hub-test' }, env);
    if (r.ok) setSay(t('h.test.sent'));
    else {
      sync();
      setSay(t(r.reason === 'ctor' ? 'h.test.ctor' : r.reason === 'denied' ? 'h.test.denied' : 'h.test.unsupported'));
    }
  };

  const tone = status.state === 'on' ? 'ok' : status.state === 'blocked' || status.state === 'broken' ? 'warn' : 'neutral';
  const first = firstHelp(status.platform);
  const ordered = [first, ...HELPS.filter((h) => h !== first)];

  return (
    <Stack gap={3}>
      <Row gap={2} wrap>
        <StatusPill tone={tone} dot>
          {t(`h.status.${status.state}`)}
        </StatusPill>
      </Row>
      {status.state === 'ask' ? (
        <>
          <RowNote>{t('h.browser.explain')}</RowNote>
          <Row gap={2} wrap>
            <Button variant="primary" icon="bell" onPress={() => void enable()}>
              {t('h.act.enable')}
            </Button>
          </Row>
        </>
      ) : status.state === 'off' ? (
        <>
          <RowNote>{t('h.browser.off')}</RowNote>
          <Row gap={2} wrap>
            <Button variant="primary" onPress={() => void enable()}>
              {t('h.act.turnOn')}
            </Button>
            <Button icon="bell" onPress={() => void test()}>{t('h.act.test')}</Button>
          </Row>
        </>
      ) : status.state === 'on' ? (
        <>
          <RowNote>{t('h.browser.on')}</RowNote>
          <Row gap={2} wrap>
            <Button icon="bell" onPress={() => void test()}>{t('h.act.test')}</Button>
            <Button variant="ghost" onPress={disable}>
              {t('h.act.disable')}
            </Button>
          </Row>
        </>
      ) : status.state === 'blocked' ? (
        <Stack gap={2}>
          <RowNote>{t('h.blocked.text')}</RowNote>
          {ordered.map((k) => (
            <Disclosure key={k} title={t(`h.reenable.${k}.h`)} defaultExpanded={k === first}>
              <RowNote>{t(`h.reenable.${k}`)}</RowNote>
            </Disclosure>
          ))}
          <RowNote>{t('h.blocked.after')}</RowNote>
        </Stack>
      ) : status.state === 'broken' ? (
        <Row gap={2}>
          <Icon name="warn" size="sm" />
          <RowNote>{t('h.broken.text')}</RowNote>
        </Row>
      ) : status.state === 'unsupported' ? (
        <Row gap={2}>
          <Icon name="warn" size="sm" />
          <RowNote>{status.why ? t(`h.why.${status.why === 'ctor' ? 'no_api' : status.why}`) : ''}</RowNote>
        </Row>
      ) : null}
      {say ? <StatusLine>{say}</StatusLine> : null}
      <Row gap={2} wrap align="center">
        <FaqLink item={byId.timing}>{t('h.timing.more')}</FaqLink>
        <FaqLink item={byId.email}>{t('h.closed.more')}</FaqLink>
      </Row>
    </Stack>
  );
}
