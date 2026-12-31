// The Guide's aims: what people come with ("put a site online"), each as a few steps on their own computer. A step is
// ticked only from what the Hub knows; what it does not know is never called missing. Every step ends in a button that
// opens the real page, a command to copy, or a draft for the agent. The old "Try this" recipes live here too.
import { computerSel, useComputerBots, botKeyOf, type Target } from '@core';
import { BotMark, Button, CodeBlock, Icon, SR_ONLY, usePageLink, useStrings, type PixelSignName } from '@kit';
import type { ReactNode } from 'react';
import { links as ai } from '../../ai/links';
import { links as board } from '../../board/links';
import { links as bots } from '../../bots/links';
import { links as computers } from '../../computers/links';
import { NamedAddress, links as domains, useNamedAddresses } from '../../domains/links';
import { links as home } from '../../home/links';
import { links as keys } from '../../keys/links';
import { links as programs } from '../../programs/links';
import { links as realms } from '../../realms/links';
import { links as schedules } from '../../schedules/links';
import { links } from '../links';
import { doorById, resolveDoor, type CapId, type DoorId, type GuideComputer, type GuideFacts } from '../logic';
import strings from '../strings.en.json';
import { DoorLines } from './DoorPanel';
import { HereLine } from './Here';
import { PageButton } from './PageButton';
import s from './start.module.css';

export const AIMS = ['site', 'telegram', 'claude', 'coding', 'terminal', 'schedule', 'browser', 'team', 'openai', 'around'] as const;
export type AimId = (typeof AIMS)[number];

export const isAim = (v: string | undefined): v is AimId => v !== undefined && (AIMS as readonly string[]).includes(v);

export const AIM_SIGN: Readonly<Record<AimId, PixelSignName>> = {
  site: 'web', telegram: 'bot', claude: 'plug', coding: 'laptop', terminal: 'terminal',
  schedule: 'clock', browser: 'window', team: 'account', openai: 'key', around: 'map',
};

/** The parts of the reference an aim leads on to. */
export const AIM_MORE: Readonly<Record<AimId, { section: 'links' | 'bots' | 'connect' | 'skills' | 'build' | 'tools' | 'keys' | 'realms'; href?: string }>> = {
  site: { section: 'links' },
  telegram: { section: 'bots', href: '/guide?bdoor=chat#bots' },
  claude: { section: 'connect' },
  coding: { section: 'skills' },
  terminal: { section: 'connect', href: links.door('cli') },
  schedule: { section: 'tools' },
  browser: { section: 'tools' },
  team: { section: 'bots' },
  openai: { section: 'bots', href: '/guide?bdoor=models#bots' },
  around: { section: 'keys' },
};

interface Step {
  id: string;
  text: string;
  note?: ReactNode;
  /** Known to be done: ticked. Left out when the Hub cannot tell. */
  done?: boolean;
  /** The real thing the step is about, once there is one. */
  thing?: ReactNode;
  acts?: ReactNode;
  code?: ReactNode;
}

function Steps({ label, steps }: { label: string; steps: readonly Step[] }) {
  const t = useStrings(strings);
  const now = steps.findIndex((step) => !step.done);
  return (
    <ol className={s.steps} aria-label={label}>
      {steps.map((step, i) => (
        <li key={step.id} className={s.step} data-done={step.done ? '' : undefined} data-now={i === now ? '' : undefined}>
          <span className={s.number} aria-hidden="true">{step.done ? <Icon name="check" size="sm" /> : i + 1}</span>
          <div className={s.stepWords}>
            <div className={s.stepLine}>
              <div className={s.stepText}>
                <h3 className={s.stepTitle}>{step.text}{step.done && <span className={SR_ONLY}> ({t('aim.done')})</span>}</h3>
                {step.note && <p className={s.stepNote}>{step.note}</p>}
              </div>
              {step.acts && <div className={s.stepActs}>{step.acts}</div>}
            </div>
            {step.thing && <div className={s.stepThing}>{step.thing}</div>}
            {step.code && <div className={s.stepCode}>{step.code}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

const targetOf = (c: GuideComputer | null | undefined): Target | null =>
  c && c.state === 'running' && c.project ? { project: { id: c.project }, container: { id: c.id, server_name: c.node } } : null;

interface AimProps {
  aim: AimId;
  facts: GuideFacts | undefined;
  /** The person chose this aim: only then more is read than the Hub knows already. */
  chosen: boolean;
  onAsk: (text: string) => void;
  askable: boolean;
}

export function AimSteps(props: AimProps) {
  const c = props.facts?.computer;
  if (props.aim === 'site' && props.chosen && c) return <SiteWithAddresses {...props} computer={c} />;
  return <Aim {...props} />;
}

function SiteWithAddresses({ computer, ...props }: AimProps & { computer: GuideComputer }) {
  return <Aim {...props} addresses={useNamedAddresses({ computer: computer.id, project: computer.project })} />;
}

function Aim({ aim, facts, onAsk, askable, addresses }: AimProps & { addresses?: ReturnType<typeof useNamedAddresses> }) {
  const t = useStrings(strings);
  const c = facts?.computer ?? null;
  const known = useComputerBots(targetOf(c)).bots;
  const bot = known?.[0];
  const botHref = c && bot ? botKeyOf(c.id, bot.realm, bot.id) : null;
  const running = c?.state === 'running';
  const boardHere = usePageLink('board') !== null;

  const computer: Step = {
    id: 'computer',
    text: t('aim.computer'),
    done: running || undefined,
    thing: c ? <HereLine computer={c} /> : undefined,
    acts: c
      ? running ? undefined : <PageButton href={computers.item(computerSel(c))}>{t('aim.computer.open')}</PageButton>
      : facts ? <PageButton href={computers.get}>{t('aim.computer.get')}</PageButton> : undefined,
  };
  const aBot: Step = {
    id: 'bot',
    text: t('aim.bot'),
    note: bot ? undefined : t('aim.bot.note'),
    done: bot ? true : undefined,
    thing: bot && known ? <BotLine names={known.map((b) => b.name)} /> : undefined,
    acts: bot
      ? undefined
      : <><PageButton href={bots.newBot(c ? computerSel(c) : undefined)}>{t('bots.newBot')}</PageButton><PageButton variant="ghost" href={bots.ready}>{t('aim.bot.ready')}</PageButton></>,
  };
  const ask = (text: string) => (askable ? <Button icon="sparkle" onPress={() => onAsk(text)}>{t('aim.ask')}</Button> : null);
  const door = (id: DoorId, caps: readonly CapId[]) => (
    <DoorLines door={id} label={t(`door.${id}`)} lines={resolveDoor(doorById(id), facts).filter((l) => l.cap !== undefined && caps.includes(l.cap))} facts={facts} />
  );
  const linkTab = botHref ? bots.tab(botHref, 'link') : bots.list;

  const steps: Record<AimId, () => readonly Step[]> = {
    site: () => [
      computer,
      {
        id: 'run', text: t('aim.site.run'), note: t('aim.site.run.note'),
        acts: <PageButton href={programs.newProgram}>{t('aim.site.start')}</PageButton>,
      },
      {
        id: 'address', text: t('aim.site.address'),
        note: addresses?.is === 'some' ? undefined : t('aim.site.address.note'),
        done: addresses?.is === 'some' || undefined,
        thing: addresses?.is === 'some' && addresses.rows[0] ? <NamedAddress a={addresses.rows[0]} /> : undefined,
        acts: <PageButton href={domains.newAddress}>{t('aim.site.address.new')}</PageButton>,
      },
      {
        id: 'open', text: t('aim.site.open'), note: t('aim.site.open.note'),
        acts: <PageButton href={c ? computers.openSites(computerSel(c)) : computers.list}>{t('rail.permissions')}</PageButton>,
      },
    ],
    telegram: () => [
      aBot,
      { id: 'connect', text: t('aim.telegram.connect'), note: t('aim.telegram.connect.note'), acts: <PageButton href={botHref ? bots.tab(botHref, 'apps') : bots.list}>{t('door.chat')}</PageButton> },
      { id: 'hello', text: t('aim.telegram.hello'), note: t('aim.telegram.hello.note') },
    ],
    claude: () => [
      computer,
      { id: 'signin', text: t('aim.claude.signin'), note: t('aim.claude.signin.note'), acts: <PageButton href={ai.section('claude')}>{t('aim.claude.signin.do')}</PageButton> },
      { id: 'chat', text: t('aim.claude.chat'), note: t('aim.claude.chat.note'), acts: <PageButton href={ai.newChat}>{t('tool.agentAction')}</PageButton> },
    ],
    coding: () => [
      { id: 'skill', text: t('cap.skill'), note: t('aim.coding.skill.note'), code: door('coding', ['skill']) },
      { id: 'key', text: t('link.keys'), note: t('aim.coding.key.note'), acts: <PageButton href={keys.create}>{t('aim.coding.key.do')}</PageButton> },
      { id: 'try', text: t('aim.coding.try'), code: <CodeBlock lines={[{ code: t('skills.prompt') }]} lang="plain" // reason: an English prompt for the agent
      /> },
    ],
    terminal: () => [
      { id: 'install', text: t('aim.terminal.install'), code: door('cli', ['install']) },
      { id: 'signin', text: t('aim.terminal.signin'), code: door('cli', ['signIn']) },
      { id: 'agent', text: t('aim.terminal.agent'), code: door('cli', ['openAgent']) },
    ],
    schedule: () => [
      computer,
      { id: 'make', text: t('aim.schedule.make'), note: t('aim.schedule.make.note'), acts: <PageButton href={c ? schedules.createOn(computerSel(c)) : schedules.create}>{t('aim.schedule.make.do')}</PageButton> },
      { id: 'see', text: t('aim.schedule.see'), acts: <PageButton href={c ? schedules.computer(computerSel(c)) : schedules.list}>{t('aim.schedule.see.do')}</PageButton> },
    ],
    browser: () => [
      computer,
      { id: 'ask', text: t('recipe.1'), note: t('aim.browser.ask.note'), acts: ask(t('aim.browser.prompt')) },
      { id: 'watch', text: t('aim.browser.watch'), note: t(boardHere ? 'recipe.1.board' : 'recipe.1.body'), acts: <PageButton href={board.board}>{t('tool.board.name')}</PageButton> },
    ],
    team: () => [
      aBot,
      { id: 'share', text: t('recipe.2'), note: t('recipe.2.body'), acts: <PageButton href={linkTab}>{t('aim.team.share.do')}</PageButton> },
      { id: 'realm', text: t('recipe.3'), note: t('recipe.3.body'), acts: <PageButton href={realms.create}>{t('aim.team.realm.do')}</PageButton> },
    ],
    openai: () => [
      aBot,
      { id: 'base', text: t('recipe.5'), note: t('recipe.5.body'), acts: <PageButton href={linkTab}>{t('aim.openai.base.do')}</PageButton> },
      { id: 'use', text: t('cap.claudeCode'), code: door('models', ['claudeCode']) },
    ],
    around: () => [
      { id: 'jump', text: t('recipe.4'), note: t('recipe.4.body') },
      { id: 'running', text: t('recipe.6'), note: t('recipe.6.body'), acts: <PageButton href={programs.list}>{t('aim.around.home')}</PageButton> },
      { id: 'tour', text: t('welcome.again'), note: t('aim.around.tour.note'), acts: <PageButton hubOnly href={home.intro}>{t('aim.around.tour')}</PageButton> },
    ],
  };
  return <Steps label={t(`aim.${aim}`)} steps={steps[aim]()} />;
}

/** The Bots of this computer by name: the first, and how many more. */
function BotLine({ names }: { names: readonly string[] }) {
  const t = useStrings(strings);
  return (
    <span className={s.botLine}>
      <BotMark name={names[0] ?? ''} />
      <bdi>{names[0]}</bdi>
      {names.length > 1 && <span className={s.quiet}>{t('aim.bot.more', { count: names.length - 1 })}</span>}
    </span>
  );
}
