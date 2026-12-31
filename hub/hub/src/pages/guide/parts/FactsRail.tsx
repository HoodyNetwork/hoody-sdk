// "On this computer": the facts that fill the commands and addresses on the page, as the kit's Facts. A value that
// names something links to it. Unknown is never shown as "none": a failed read says so and offers a retry. In a narrow
// frame the rail is one fold titled by its summary ("atlas · Running · Acme client") that opens the same facts.
import { AnatomySection, Button, ComputerLetter, ComputerStatePill, CountryFlag, Disclosure, RowNote, Facts, LinkButton, Row, Stack, Tooltip, openOutside, useComputerStateWord, useStrings, type Fact } from '@kit';
import { usePagesOf } from '@kit/pick';
import { links as bots } from '../../bots/links';
import { links as computers } from '../../computers/links';
import strings from '../strings.en.json';
import { computerSel, hostEnv } from '@core';
import { kitUrl, type GuideFacts } from '../logic';
import s from './guide.module.css';

interface Props {
  facts: GuideFacts | undefined;
  error: unknown;
}

/** Sidebar rail displaying the active computer, realm, server, and Bot facts used in Guide examples. */
export function FactsRail({ facts, error }: Props) {
  const failed = Boolean(error);
  const t = useStrings(strings);
  const word = useComputerStateWord();
  const pages = usePagesOf();
  const web = hostEnv().browserPage === true;
  const c = facts?.computer;
  const realm = facts ? (facts.realm.all ? t('rail.allRealms') : facts.realm.name) : '';
  const computerValue = c
    ? web
      ? (
          <Tooltip content={c.name}>
            <Row>
              <ComputerLetter name={c.name} color={c.color} />
              <bdi>{c.name}</bdi>
            </Row>
          </Tooltip>
        )
      : c.name
    : t('rail.pick');
  const items: Fact[] = facts
    ? [
        { label: t('rail.computer'), value: computerValue, href: c ? computers.item(computerSel(c)) : computers.list },
        ...(c ? [{ label: t('rail.state'), value: <ComputerStatePill state={c.state} id={c.id} /> }] : []),
        { label: t('rail.realm'), value: realm, href: facts.realm.all ? undefined : pages.realm({ name: facts.realm.name }) },
        ...(c?.serverName ? [{ label: t('rail.server'), value: <CountryFlag code={c.flag} computer={c.id}><bdi>{c.serverName}</bdi></CountryFlag>, href: pages.server(c.id) ?? computers.servers }] : []),
        { label: t('rail.botLabel'), value: facts.botLabel ?? t('rail.makeBot'), href: bots.list },
      ]
    : [];
  const terminal = web && facts && !failed ? kitUrl(facts, 'terminal', 1) : '';
  const details = (
    <Stack gap={3}>
      <Facts items={items} layout="spec" columns={1} />
      {web && c && !failed && (
        <Row gap={2} wrap>
          {terminal && <Button onPress={() => openOutside(terminal)}>{t('program.terminal')}</Button>}
          <LinkButton href={computers.desktop(computerSel(c))}>{t('program.screen')}</LinkButton>
          <LinkButton href={computers.permissions(computerSel(c))}>{t('rail.permissions')}</LinkButton>
        </Row>
      )}
    </Stack>
  );
  return (
    <aside className={s.rail} aria-label={t('rail.title', { name: c?.name || t('computer.this') })}>
      <div className={facts && !failed ? s.railFacts : undefined}>
        <AnatomySection id="guide-context" title={t('rail.title', { name: c?.name || t('computer.this') })} description={t('rail.explain')} state={!failed && !facts ? { kind: 'loading', rows: 3 } : undefined}>
          {failed ? (
            <RowNote>{t('rail.listUnread')}</RowNote>
          ) : (
            details
          )}
        </AnatomySection>
      </div>
      {facts && !failed && (
        <div className={s.railFold}>
          <Disclosure level={2} title={t('phone.facts', { computer: c ? c.name : t('rail.pick'), state: c ? word(c.state) : '-', realm })}>
            {details}
          </Disclosure>
        </div>
      )}
    </aside>
  );
}
