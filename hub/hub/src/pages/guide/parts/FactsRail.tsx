// "On this computer": the facts that fill the commands and addresses on the page, as the kit's Facts. A value that
// names something links to it. Unknown is never shown as "none": a failed read says so and offers a retry. In a narrow
// frame the rail is one fold titled by its summary ("atlas · Running · Acme client") that opens the same facts.
import { AnatomySection, CountryFlag, Disclosure, ErrorState, Facts, Monogram, Row, StatusPill, Tooltip, useStrings, type Fact, type Tone } from '@kit';
import { links as bots } from '../../bots/links';
import { links as computers } from '../../computers/links';
import strings from '../strings.en.json';
import { computerHandle, hostEnv, type ComputerState } from '@core';
import type { GuideFacts } from '../logic';
import s from './guide.module.css';

// Each of core's four buckets has its own words: a computer starting or needing attention is never called stopped.
const STATE_WORDS = { running: 'rail.running', stopped: 'rail.stopped', starting: 'rail.starting', attention: 'rail.attention' } as const satisfies Record<ComputerState, keyof typeof strings>;
const STATE_TONE: Record<ComputerState, Tone> = { running: 'ok', stopped: 'neutral', starting: 'info', attention: 'warn' };

interface Props {
  facts: GuideFacts | undefined;
  failed: boolean;
  onRetry: () => void;
}

/** Sidebar rail displaying the active computer, realm, server, and Bot facts used in Guide examples. */
export function FactsRail({ facts, failed, onRetry }: Props) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  const c = facts?.computer;
  const realm = facts ? (facts.realm.all ? t('rail.allRealms') : facts.realm.name) : '';
  const computerValue = c
    ? web
      ? (
          <Tooltip content={c.name}>
            <Row>
              <Monogram name={c.name} tint="teal" />
              <bdi>{c.name}</bdi>
            </Row>
          </Tooltip>
        )
      : c.name
    : t('rail.pick');
  const items: Fact[] = facts
    ? [
        { label: t('rail.computer'), value: computerValue, href: c ? computers.item(computerHandle(c)) : computers.list },
        ...(c ? [{ label: t('rail.state'), value: <StatusPill tone={STATE_TONE[c.state]} dot>{t(STATE_WORDS[c.state])}</StatusPill> }] : []),
        { label: t('rail.realm'), value: realm },
        ...(c?.serverName ? [{ label: t('rail.server'), value: <CountryFlag code={c.flag}>{c.serverName}</CountryFlag>, href: computers.servers }] : []),
        { label: t('rail.botLabel'), value: facts.botLabel ?? t('rail.makeBot'), href: bots.list },
      ]
    : [];
  return (
    <aside className={s.rail} aria-label={t('rail.title')}>
      <div className={facts && !failed ? s.railFacts : undefined}>
        <AnatomySection id="guide-context" title={t('rail.title')} description={t('rail.explain')} state={!failed && !facts ? { kind: 'loading', rows: 3 } : undefined}>
          {failed ? (
            <ErrorState size="compact" title={t('rail.unknownShort')} onRetry={onRetry} />
          ) : (
            <Facts items={items} layout="spec" columns={1} />
          )}
        </AnatomySection>
      </div>
      {facts && !failed && (
        <div className={s.railFold}>
          <Disclosure level={2} title={t('phone.facts', { computer: c ? c.name : t('rail.pick'), state: c ? t(STATE_WORDS[c.state]) : '-', realm })}>
            <Facts items={items} layout="spec" columns={1} />
          </Disclosure>
        </div>
      )}
    </aside>
  );
}
