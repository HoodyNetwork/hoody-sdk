// "On this computer": the computer every command, address and step of the Guide is for, with its tools one press away and
// two ready questions for its agent. Unknown is never shown as "none": a failed read says so and offers Try again.
import { Band, Button, ComputerLetter, ComputerStatePill, CountryFlag, Facts, PageLinkTo, RowNote, Skeleton, openOutside, usePageLink, useStrings, type Fact } from '@kit';
import { ComputerHover, ServerHover } from '@kit';
import { usePagesOf } from '@kit/pick';
import { computerSel } from '@core';
import { Area, Rows, Term, ThingRow } from '../../../kit/look';
import { links as bots } from '../../bots/links';
import { links as computers } from '../../computers/links';
import { links as files } from '../../files/links';
import { kitUrl, type GuideComputer, type GuideFacts } from '../logic';
import strings from '../strings.en.json';
import { PageButton } from './PageButton';
import s from './start.module.css';

/** One computer in a line: its letter in its colour, name, state and place. */
export function HereLine({ computer: c }: { computer: GuideComputer }) {
  const pages = usePagesOf();
  return (
    <span className={s.here}>
      <ComputerLetter name={c.name} color={c.color} />
      <span className={s.hereName}><ComputerHover id={c.id} name={c.name}><PageLinkTo href={computers.item(computerSel(c))} variant="plain" plain><bdi>{c.name}</bdi></PageLinkTo></ComputerHover></span>
      <ComputerStatePill state={c.state} id={c.id} />
      {c.serverName && <span className={s.quiet}><ServerHover computer={c.id}><PageLinkTo href={pages.server(c.id) ?? computers.servers} variant="plain" plain><CountryFlag code={c.flag} computer={c.id} quiet><bdi>{c.serverName}</bdi></CountryFlag></PageLinkTo></ServerHover></span>}
    </span>
  );
}

interface HereProps {
  facts: GuideFacts | undefined;
  error: unknown;
  onRetry: () => void;
  /** Puts a question to the computer's agent; absent where there is no Agent panel. */
  onAsk?: (text: string) => void;
}

export function Here({ facts, error, onRetry, onAsk }: HereProps) {
  const t = useStrings(strings);
  const botsHere = usePageLink('bots') !== null;
  const pages = usePagesOf();
  const c = facts?.computer;
  const failed = Boolean(error);
  const terminal = c && facts && !failed ? kitUrl(facts, 'terminal', 1) : '';
  const realm = facts ? (facts.realm.all ? t('rail.allRealms') : facts.realm.name) : '';
  const items: Fact[] = [
    { label: t('rail.realm'), value: realm, href: !facts || facts.realm.all ? undefined : pages.realm({ name: facts.realm.name }) },
    { label: t('rail.botLabel'), value: facts?.botLabel ?? t('rail.makeBot'), href: botsHere ? bots.list : undefined },
  ];
  return (
    <Area
      sign="computer"
      title={t('rail.title', { name: c?.name || t('computer.this') })}
      action={c && !failed ? <PageLinkTo href={computers.permissions(computerSel(c))}>{t('rail.permissions')}</PageLinkTo> : undefined}
    >
      {failed ? (
        <Band tone="warn" error={error} actions={<Button size="sm" onPress={onRetry}>{t('rail.retry')}</Button>}>{t('rail.listUnread')}</Band>
      ) : !facts ? (
        <Skeleton rows={3} />
      ) : !c ? (
        <div className={s.stack}>
          <RowNote>{t('state.noComputer')}</RowNote>
          <div><PageButton href={computers.list}>{t('rail.pick')}</PageButton></div>
        </div>
      ) : (
        <div className={s.stack}>
          <HereLine computer={c} />
          <div className={s.tools}>
            {terminal && <Button size="sm" onPress={() => openOutside(terminal)}>{t('program.terminal')}</Button>}
            <PageButton size="sm" href={computers.desktop(computerSel(c))}>{t('program.screen')}</PageButton>
            <PageButton size="sm" href={files.at(computerSel(c))}>{t('program.files')}</PageButton>
          </div>
          <Facts items={items} layout="spec" columns={1} />
          <RowNote>{t('rail.explain')}</RowNote>
          {onAsk && (
            <div className={s.questions}>
              <span className={s.quiet}><Term tip={t('ask.lede')}>{t('ask.title')}</Term></span>
              <Rows label={t('ask.title')}>
                {(['processes', 'space'] as const).map((id) => (
                  <ThingRow key={id} sign="ai" name={t(`ask.${id}`, { name: c.name || t('computer.this') })} onPress={() => onAsk(t(`ask.${id}`, { name: c.name || t('computer.this') }))} />
                ))}
              </Rows>
            </div>
          )}
        </div>
      )}
    </Area>
  );
}
