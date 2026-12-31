// Browser alerts: a small state machine over the permission. Permission is asked only from the "Turn on" click,
// never on load. Blocked and unsupported say why and how to undo it, per browser. Results of the prompt, the
// test and the toggles are written into one polite live region. Every claim is true of the platform: there is
// no web-push sender, so an alert exists only while the Hub is open in a tab.
import { firstHelp } from '@core';
import { Button, Disclosure, FaqLink, Row, RowNote, Stack, StatusLine, StatusPill, useStrings } from '@kit';
import type { BrowserOverride } from '../data';
import { pageFaq } from '../faq';
import strings from '../strings.en.json';
import { HELPS, useAlerts } from './useAlerts';

/** Unframed browser-alerts control inside the "Browser alerts" section. */
export function BrowserCard({ uid, override }: { uid: string; override: BrowserOverride | null }) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const { status, say, enable, disable, test } = useAlerts(uid, override);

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
        <RowNote sign={{ icon: 'warn' }}>{t('h.broken.text')}</RowNote>
      ) : status.state === 'unsupported' ? (
        <RowNote sign={{ icon: 'warn' }}>{status.why ? t(`h.why.${status.why === 'ctor' ? 'no_api' : status.why}`) : ''}</RowNote>
      ) : null}
      {say ? <StatusLine>{say}</StatusLine> : null}
      <Row gap={2} wrap align="center">
        <FaqLink item={byId.timing}>{t('h.timing.more')}</FaqLink>
        <FaqLink item={byId.email}>{t('h.closed.more')}</FaqLink>
      </Row>
    </Stack>
  );
}
