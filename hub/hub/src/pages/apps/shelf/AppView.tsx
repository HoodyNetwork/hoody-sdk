// One app: what it is, the one button, and after the press what became of it, in the same place. It opens, stops and
// checks through the launcher's own hook (launch/useApps.ts), so the rules for a second copy and for an answer that did
// not come are the ones Programs and the Board have. Beside it: on which of the person's computers the app is there.
import { useCurrentComputer, type Target } from '@core';
import { AddressField, Band, Button, CodeBlock, ComputerLink, Disclosure, Facts, Link, LinkButton, OutcomeBanner, RestartLine, SecretField, Tooltip, When, askOn, useAskDock, useGo, usePageLink, useShellData, useStringParts, useStrings, useWindowTitleDetail, type Fact, type ShellComputer } from '@kit';
import { Area, Areas, LookPage, PageLead, Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { agentBadge, agentById, programOf, type AgentBadge } from '../agents';
import { LIVE, useAgentSearch, useFixtureBoard } from '../data';
import { canRetry, heldOpen, marked, openMatches, type OpenApp } from '../logic';
import { baseName, isApart } from '../launch/apart';
import { LINK_ACTIONS, cellActionOf, hrefFor } from '../launch/RowPrimary';
import type { Apps } from '../launch/useApps';
import { openable } from '../launch/pick';
import { links as computerLinks, useLinkWho } from '../../computers/links';
import { useArrival } from '../parts/arrival';
import { boardOffer } from '../parts/board';
import { facts as runFacts, viewSentence } from '../parts/Inspector';
import { LaunchProgress } from '../parts/LaunchProgress';
import { isOpening } from '../parts/live';
import { ops } from '../parts/ops';
import { ACTION_KEY, launchOf, sourceWord } from '../parts/words';
import appStrings from '../strings.en.json';
import { AppLogo } from './AppLogo';
import { copiesOf, runOf, wordsOf } from './copies';
import { NoteWay } from './NoteWay';
import { OpenedRows, RowSaid, canRestart, canStop } from './OpenedRows';
import strings from './strings.en.json';
import { installByAgent, useInstalling } from './installs';
import { NewButton, installText, noSecond, onlyOne, openNew, type Shelving } from './Tile';
import { appHref, programName, type Thing } from './things';
import s from './shelf.module.css';

/** What the last ask about an agent's program said, for the press on Open. */
export type AgentAnswer = 'checking' | 'missing' | 'unchecked' | undefined;

export interface AppViewProps extends Shelving {
  things: readonly Thing[];
  /** The app; none for an opened one the shelf does not know (a GitHub program, a Files launch). */
  thing: Thing | undefined;
  /** The opened app named by the address; without it the newest one of this app counts. */
  run: OpenApp | undefined;
  badge: AgentBadge | null;
  answer: AgentAnswer;
  /** What stands under the app: other apps. */
  more?: ReactNode;
}

/** The computer had no room for it: too many apps are open. */
const isFull = (r: OpenApp): boolean => r.code === 'too_many_apps' && r.state === 'not_started';

export function AppView(props: AppViewProps) {
  const { a, thing, run, computer } = props;
  const t = useStrings(strings);
  const row = run ?? (thing ? runOf(a.rows, thing) : undefined);
  const here = useCurrentComputer()?.container.id;
  const others = useShellData().computers.filter((c) => c.id !== here);
  // The opened copy's own name: "Firefox 2" for a second one.
  const name = row?.name ?? thing?.name ?? '';
  const names = thing?.agent ? [thing.agent.id] : [thing?.item?.id, row?.catalogId, name];
  // With no room the opened apps stand in the first area, each with its Stop: no second list of them beside it.
  const full = !!row && isFull(row);
  useWindowTitleDetail(name || undefined);
  const main = (
    <Area title={computer} sign="computer">
      <div className={s.stage}>
        <AppLogo names={names} size={96} />
        <div className={s.stageWords}>
          {row ? <Run {...props} row={row} /> : thing ? <Ready {...props} thing={thing} /> : null}
        </div>
      </div>
      {thing ? <About computer={computer} thing={thing} /> : null}
      {row ? <RunDetails a={a} row={row} /> : null}
    </Area>
  );
  const aside = full ? null
    : thing && others.some((c) => c.running) ? <OnComputers thing={thing} others={others} />
      : a.rows.some((r) => r.key !== row?.key) ? <OthersOpen a={a} badges={props.badges} openAgent={props.openAgent} things={props.things} but={row} computer={computer} cid={props.cid} /> : null;
  return (
    <LookPage>
      <PageLead title={name} why={thing ? (thing.agent ? agentLine(a, t, thing.agent.id) : wordsOf(t, thing)) : row?.source} mark={<AppLogo names={names} size={24} />}
        more={<LinkButton href={appHref.shelf} icon="arrow-left" chip={false}>{t('back')}</LinkButton>} />
      {aside ? <Areas split="2-1">{main}{aside}</Areas> : main}
      {props.more}
    </LookPage>
  );
}

/** "Coding agent, by Google". */
const agentLine = (a: Apps, t: ReturnType<typeof useStrings<typeof strings>>, id: string): string | undefined => {
  const about = a.t(agentById(id)?.about ?? 'agents.about.opencode');
  return t('view.agent', { about: about.slice(0, 1).toLowerCase() + about.slice(1) });
};

function Say({ title, children, buttons }: { title: ReactNode; children?: ReactNode; buttons?: ReactNode }) {
  return (
    <>
      <h2 className={s.say}>{title}</h2>
      {children}
      {buttons ? <div className={s.buttons}>{buttons}</div> : null}
    </>
  );
}

/** Before the press. */
function Ready({ a, thing, computer, cid, badge, answer, openAgent }: AppViewProps & { thing: Thing }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const name = thing.name;
  const on = <ComputerLink name={computer} id={cid} />;
  const installing = useInstalling();
  const who = useLinkWho(cid, null, !!thing.item?.shares);
  const there = useInstalled(thing, undefined, !thing.agent) === 'installed';
  if (thing.agent) {
    const x = thing.agent;
    const said = answer === 'missing' || answer === 'unchecked' ? answer : badge;
    if (said !== 'installed' && installing(cid, x.id)) {
      return (
        <Say title={tp('view.installing', { name, computer: on })} buttons={<>
          <Button chip={false} busy={answer === 'checking'} onPress={() => openAgent(x.id)}>{t('view.look')}</Button>
          <LinkButton href={x.guide} iconEnd="external">{t('view.missingGo')}</LinkButton>
        </>}><p>{t('view.installingWhy')}</p></Say>
      );
    }
    if (said === 'missing') {
      return (
        <Say title={tp('view.missing', { name, computer: on })} buttons={<>
          {askOn() ? <Button variant="primary" chip={false} onPress={() => installByAgent({ cid, agent: x.id, text: installText(t, thing), source: t('title') })}>{t('installName', { name })}</Button> : null}
          <LinkButton {...(askOn() ? {} : { variant: 'primary' as const })} href={x.guide} iconEnd="external">{t('view.missingGo')}</LinkButton>
          <Button chip={false} onPress={() => openAgent(x.id)}>{t('view.look')}</Button>
        </>}><p>{t(askOn() ? 'view.missingAsk' : 'view.missingWhy')}</p></Say>
      );
    }
    if (answer === 'unchecked') {
      return <Say title={tp('view.unsure', { name, computer: on })} buttons={<Button variant="primary" onPress={() => openAgent(x.id)}>{t('view.look')}</Button>}><p>{t('view.unsureWhy')}</p></Say>;
    }
    return (
      <Say title={tp('view.ready.terminal', { computer: on })} buttons={<Button variant="primary" chip={false} busy={answer === 'checking'} onPress={() => openAgent(x.id)}>{t('openName', { name })}</Button>}>
        <p>{t('view.signin')}</p>
      </Say>
    );
  }
  const item = thing.item;
  if (!openable(item)) {
    return <Say title={item.type === 'starter' ? tp('view.cannot', { name, computer: on }) : t('view.notApp', { name })} buttons={<LinkButton href={appHref.shelf} icon="arrow-left" chip={false}>{t('back')}</LinkButton>} />;
  }
  return (
    <Say title={tp(`view.ready.${item.opensIn}`, { computer: on })} buttons={<>
      <Button variant="primary" chip={false} busy={a.pressed(item)} onPress={() => a.open(item)}>{t('openName', { name })}</Button>
      <Button chip={false} onPress={() => a.setOptions(item)}>{t('view.change')}</Button>
    </>}>
      <p>{t(item.installed || there ? 'view.there' : 'view.first')}</p>
      {item.shares ? <Band tone="warn" size="table" live="off" /* noDetails: says what opening the app shares, nothing failed */>{tp('view.shares', { computer: on })} {who}</Band> : null}
    </Say>
  );
}

/** After the press: how it went, and the way on. */
function Run({ a, row, thing, computer, cid, openAgent }: AppViewProps & { row: OpenApp }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const on = <ComputerLink name={computer} id={cid} />;
  const noNew = thing ? noSecond(t, thing, copiesOf(a.rows, thing)) : undefined;
  const single = !!thing && onlyOne(thing);
  const ask = useAskDock();
  const go = useGo();
  const board = usePageLink('board');
  const fxBoard = useFixtureBoard();
  const since = useArrival(row.key);
  const name = row.name;
  const v = launchOf(row, a.rows);
  const patch = a.snap.patches.get(row.key);
  const act = cellActionOf(row, v, a.seeOpen);
  const href = act && LINK_ACTIONS.has(act) ? hrefFor(row, act) : undefined;
  const note = a.noteOf(row);
  const said = note ? <><p role="status" /* reason: one line on the last press, no outcome or retry of its own */>{a.t(`note.${note}` as 'note.held')}</p><NoteWay a={a} r={row} /></> : null;
  const offer = board?.kind !== 'hub' ? null : LIVE ? boardOffer(row, a.snap.runs.get(row.key), a.live.target, isOpening(row.key)) : (fxBoard[row.key] ?? null);
  // While another press on it is under way a stop would do nothing: the button is not there (as in the rows of opened apps).
  const stop = canStop(a, row) || patch?.busy === 'stop' ? <Button chip={false} busy={patch?.busy === 'stop'} onPress={() => a.setStopping(row)}>{t('view.stop')}</Button> : null;
  // An app that opens again only with its options says so, and opens them.
  const restart = canRetry(row) || marked(row)
    ? <Button variant="primary" chip={false} onPress={() => a.act(row, 'openAgain')}>{t('again')}</Button>
    : <Button variant="primary" chip={false} onPress={() => a.act(row, 'options')}>{a.t('act.options')}</Button>;
  const next = (primary = true) => (act ? (
    href ? <LinkButton {...(primary ? { variant: 'primary' as const } : {})} href={href} iconEnd="external">{act === 'open' ? t('showName', { name }) : a.t(ACTION_KEY[act] as 'act.open')}</LinkButton>
      : <Button {...(primary ? { variant: 'primary' as const } : {})} chip={false} busy={patch?.busy !== undefined} onPress={() => a.act(row, act)}>{a.t(ACTION_KEY[act] as 'act.open')}</Button>
  ) : null);
  const output = row.urls.terminal && act !== 'terminal' && !(v.tone === 'ok' && row.opensIn === 'terminal') ? <LinkButton href={row.urls.terminal} iconEnd="external">{t('view.output')}</LinkButton> : null;
  const repair = (problem: string) => (askOn() ? (
    <Button chip={false} onPress={() => ask.open({ text: t('view.repairAsk', { name, problem }), source: t('title'), ...(a.cid ? { computer: a.cid } : {}) })}>{t('view.repair')}</Button>
  ) : null);

  if (row.state === 'unknown' && row.code !== 'checking') {
    const kind = row.code === 'start_unconfirmed' ? 'launch' : row.code === 'start_unread' ? 'unread' : row.code === 'stop_unconfirmed' ? 'stop' : 'act';
    return (
      <>
        <OutcomeBanner kind="pending" title={a.t(`outcome.${kind}.title`, { name })} body={a.t(`outcome.${kind}.body`)} {...(kind === 'unread' ? {} : { onCheck: () => void a.check(row), checking: patch?.busy === 'check' })} />
        {said}
      </>
    );
  }
  if (v.key === 'agents.notInstalled') {
    const x = agentById(row.agent);
    return <Say title={tp('view.missing', { name, computer: on })} buttons={<>{x ? <LinkButton variant="primary" href={x.guide} iconEnd="external">{t('view.missingGo')}</LinkButton> : null}{next(!x)}</>}><p>{t('view.missingWhy')}</p></Say>;
  }
  if (isFull(row)) {
    const open = a.rows.filter((r) => r.key !== row.key && openMatches(r, 'running') && r.state !== 'starting');
    return (
      <Say title={t('view.full', { name })} buttons={<Button variant="primary" chip={false} onPress={() => a.act(row, canRetry(row) ? 'openAgain' : 'options')}>{a.t('act.retry')}</Button>}>
        <p>{tp('view.fullWhy', { computer: on })}</p>
        <Rows label={t('opened', { computer })}>
          {open.map((r) => (
            <ThingRow key={r.key} name={r.name} mark={<AppLogo names={[r.agent, r.catalogId, r.name]} size={24} />} line={<><When at={r.startedAt} /><RowSaid a={a} r={r} /></>}
              actions={<Button size="sm" chip={false} aria-label={t('view.stopName', { name: r.name })} onPress={() => a.setStopping(r)}>{t('view.stop')}</Button>} />
          ))}
        </Rows>
      </Say>
    );
  }
  if (v.tone === 'bad' || v.tone === 'warn') {
    const problem = row.state === 'exited' && row.exitCode !== undefined ? t('view.failedCode', { code: row.exitCode }) : viewSentence(a.t, v.key, name);
    const again = (v.more.includes('openAgain') && act !== 'openAgain') || (!canRetry(row) && !marked(row) && v.more.includes('options') && act !== 'options');
    return (
      <Say title={t(row.state === 'exited' ? 'view.failed' : 'view.didnt', { name })} buttons={<>
        {again ? restart : next()}
        {again && act === 'terminal' && href ? <LinkButton href={href} iconEnd="external">{t('view.output')}</LinkButton> : output}
        {repair(problem)}
      </>}>
        <p>{v.key === 'fail.outdated' ? <RestartLine {...(row.computer ? { computer: { id: row.computer } } : {})} saidAt={row.startedAt}>{problem}</RestartLine> : problem}</p>
        {said}
      </Say>
    );
  }
  if (v.tone === 'off') {
    return (
      <Say title={t('view.closed', { name })} buttons={<>
        {!act || act === 'openAgain' ? restart : next()}
        {/* Its terminal comes first while it is still there; the options stay the way to open the app again. */}
        {act && act !== 'openAgain' && act !== 'options' && !canRetry(row) && !marked(row) && v.more.includes('options') ? restart : null}
        {act !== 'options' && (canRetry(row) || marked(row)) && thing?.item && openable(thing.item) ? <Button chip={false} onPress={() => a.setOptions(thing.item, false, row.key)}>{t('view.change')}</Button> : null}
      </>}><p>{t('view.closedWhy')}</p>{said}</Say>
    );
  }
  if (v.tone === 'busy') {
    return (
      <Say title={t('view.opening', { name })} buttons={row.state === 'starting' || row.code === 'checking' ? undefined : <>{next(false)}{stop}</>}>
        <LaunchProgress row={row} status={viewSentence(a.t, v.key, name)} since={since} />
        <p>{t('view.openingWhy')}</p>
        {said}
      </Say>
    );
  }
  const way = next();
  return (
    <Say title={t('view.running', { name })} buttons={<>
      {single && way ? <Tooltip content={t('new.oneAddress', { name, computer })}>{way}</Tooltip> : way}
      {thing && !single ? <NewButton x={thing} why={noNew} busy={a.pressed(thing.item)} onPress={() => openNew({ a, openAgent }, thing)} /> : null}
      {offer && 'to' in offer ? <Button chip={false} onPress={() => go(offer.to)}>{t('view.board')}</Button> : null}
      {!(row.asksCode && !patch?.accessCode) && (canRestart(a, row) || patch?.busy === 'restart') ? <Button chip={false} busy={patch?.busy === 'restart'} onPress={() => void a.restart(row)}>{a.t('menu.restart')}</Button> : null}
      {stop}
      {output}
    </>}>
      <p>{tp(`view.runningOn.${row.opensIn}`, { computer: on })} <When at={row.startedAt} />.</p>
      {isApart(row) ? <p>{t('view.apart', { name: baseName({ type: 'row', id: '', name }) })}</p> : null}
      {row.urls.web ? <div className={s.address}><AddressField url={row.urls.web} label={a.t('insp.address')} resetKey={row.key} /></div> : null}
      {patch?.accessCode ? <SecretField label={a.t('insp.code')} value={patch.accessCode} description={a.t('code.gone')} onWipe={() => ops.unset(row.key, 'accessCode')} />
        : row.asksCode ? <p>{a.t('insp.codeGone')} {canRestart(a, row) || patch?.busy === 'restart' ? <Button size="sm" chip={false} busy={patch?.busy === 'restart'} onPress={() => void a.restart(row)}>{a.t('act.restart')}</Button> : null}</p> : null}
      {offer && 'refused' in offer ? <p>{a.t(offer.refused.kind === 'terminal' && row.opensIn !== 'terminal' ? 'board.noTileTerminalBare' : 'board.noTileBare', { name })}</p> : null}
      {said}
    </Say>
  );
}

/** What is known of the app itself. */
function About({ thing, computer }: { thing: Thing; computer: string }) {
  const t = useStrings(strings);
  const ta = useStrings(appStrings);
  const i = thing.item;
  const facts: Fact[] = i
    ? [
        { label: t('about.stays'), value: t(`about.stays.${i.opensIn}`) },
        i.type === 'starter' ? { label: t('about.testedBy'), value: t('about.hoody') } : { label: t('about.from'), value: sourceWord(ta, i.provider, computer) },
        ...(i.version ? [{ label: t('about.version'), value: i.version }] : []),
        ...(i.also.length ? [{ label: t('about.also'), value: i.also.map((k) => sourceWord(ta, k as 'nix', computer)).join(', ') }] : []),
      ]
    : [{ label: t('about.stays'), value: t('about.stays.terminal') }, { label: t('about.command'), value: <code>{thing.agent.exe}</code> }];
  return (
    <dl className={s.about} aria-label={t('about', { name: thing.name })}>
      {facts.map((f, n) => <div key={n}><dt>{f.label}</dt><dd>{'value' in f ? f.value : null}</dd></div>)}
    </dl>
  );
}

/** Rarely needed: the launch's own facts, its command, and taking it off the list. */
function RunDetails({ a, row }: { a: Apps; row: OpenApp }) {
  const t = useStrings(strings);
  return (
    <Disclosure title={t('view.details')}>
      <div className={s.details}>
        <Facts layout="spec" items={runFacts(a.t, row)} columns={1} />
        {row.command ? <CodeBlock label={a.t('insp.command')} code={row.command} lang="shell" prompt /> : null}
        <div className={s.buttons}><Button size="sm" chip={false} onPress={() => a.askForget(row)}>{t(heldOpen(row) ? 'view.untrack' : 'view.forget')}</Button></div>
      </div>
    </Disclosure>
  );
}

/** Whether the app's program is on a computer (undefined: the current one), by the computer's own search. */
function useInstalled(thing: Thing, target: Target | undefined, on: boolean): AgentBadge {
  const exe = programName(thing);
  const read = useAgentSearch([exe], target, { enabled: on })[0];
  const like = { id: '', name: '', exe, mark: 'apps', about: 'agents.about.opencode', guide: '' } as const;
  return (read?.data && programOf(like, read.data.rows) ? 'installed' : agentBadge(like, read)) ?? 'unchecked';
}

/** The other computers: whether the app is there, and one press to go on with that one. */
function OnComputers({ thing, others }: { thing: Thing; others: readonly ShellComputer[] }) {
  const t = useStrings(strings);
  // The ones that run can be used at once; the others are one line at the foot.
  const rows = others.filter((c) => c.running);
  const off = others.length - rows.length;
  return (
    <Area title={t('on')} sign="computer" foot={off ? <Link href={computerLinks.list}>{t('on.off', { count: off })}</Link> : undefined}>
      <Rows label={t('on')}>{rows.map((c) => <OnComputer key={c.id} c={c} thing={thing} />)}</Rows>
    </Area>
  );
}

function OnComputer({ c, thing }: { c: ShellComputer; thing: Thing }) {
  const t = useStrings(strings);
  const { setComputer } = useShellData();
  const ask = !!c.target;
  const read = useInstalled(thing, c.target, ask);
  const badge = ask ? read : 'unchecked';
  // An app of the catalogue installs itself on the first Open; an agent never does.
  const word = badge ==='missing' ? t(thing.agent ? 'on.not' : 'on.first') : badge === 'installed' ? t('on.has') : badge === 'checking' ? t('on.checking') : t('on.unsure');
  return (
    // A press goes on with that computer, on this same view.
    <ThingRow colour={c.color ?? null} name={c.name} {...(setComputer ?{ onPress: () => setComputer(c.id) } : { href: computerLinks.item(c.id) })}
      end={<span className={badge === 'installed' ? undefined : s.from}>{word}</span>} />
  );
}

/** Beside an opened app: the others opened here. */
function OthersOpen({ but, ...on }: Shelving & { things: readonly Thing[]; but: OpenApp | undefined }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const rows = on.a.rows.filter((r) => r.key !== but?.key).sort((x, y) => y.startedAt - x.startedAt).slice(0, 6);
  return <Area title={t('opened', { computer: on.computer })} signed={tp('opened', { computer: <ComputerLink name={on.computer} id={on.cid} /> })} sign="pulse"><OpenedRows {...on} rows={rows} /></Area>;
}
