// The page of one ready-made Bot. First the Bot at work: a message it writes and, under it, what it costs; beside them, in a
// few steps, what the person does and what the Bot does then, so that nobody presses Add without knowing what comes. Then,
// quiet, what it may touch and what it is told not to do. Last, folded, everything it is made with. Add opens the drawer.
// Every fact comes from its entry in the catalogue. What the entry does not say is not said here. In the browser the Bot
// stands beside its message in its working clothes (workers.ts), and does its one thing once when it comes into view.
import { hostEnv } from '@core';
import { AnatomySection, CHAT_SLOTS, ChatNames, DetailPage, Drawing, Icon, RowNote, Stack, StepList, SubSection, Tag, ThreadItem, formatDate, lazyPanel, useDrawerParam, useGo, useStrings, type IconName, type StepListItem } from '@kit';
import { links } from '../links';
import { BotMark } from '../parts/BotMark';
import pageStrings from '../strings.en.json';
import { questionText } from './asks';
import { useOpensAtTop } from './atTop';
import { shownBots, type ReadyBot } from './catalogue';
import { Details } from './Details';
import ownStrings from './Pages.strings.en.json';
import s from './Ready.module.css';
import strings from './Ready.strings.en.json';
import { asksBeforeOf, exampleOf, lineOf, notToLine } from './said';
import { FIRST, PERMISSION_ICON, looksLines, messageLines, permissionLine, wayOf, type Own, type T } from './words';
import { workerArt } from './workers';

const AddDrawer = lazyPanel(() => import('./AddDrawer'), 'AddDrawer');

interface Line {
  readonly id: string;
  readonly icon: IconName;
  readonly text: string;
  readonly strong?: boolean;
}

/** What it may touch, one line per thing, each with its sign. */
function touchLines(t: T, bot: ReadyBot): Line[] {
  return [
    ...bot.permissions.map((p): Line => ({ id: p.id, text: permissionLine(t, p), icon: p.known ? PERMISSION_ICON[p.known] : 'key' })),
    ...(bot.computers > 1 ? [{ id: 'computers', text: t('touch.computers', { count: bot.computers }), icon: 'computer' as const }] : []),
    ...(bot.signIns.length === 0
      ? [{ id: 'sign-in', text: t('touch.noSignIn'), icon: 'account' as const }]
      : bot.signIns.map((name): Line => ({ id: `sign-in-${name}`, text: t('touch.signIn', { name }), icon: 'account' }))),
    ...bot.asksBefore.map((what, i): Line => ({ id: `asks-${i}`, text: t('touch.asksBefore', { what: asksBeforeOf(what) }), icon: 'help' })),
    ...(bot.autoApprove ? [{ id: 'auto', text: t('touch.autoApprove'), icon: 'play' as const }] : []),
    ...(bot.anyFileType ? [{ id: 'any-file', text: t('touch.anyFile'), icon: 'paperclip' as const }] : []),
  ];
}

/** What it costs. First what a day came to, where somebody measured it. Then what can cost at all, and when its AI works. */
function costLines(t: T, own: Own, bot: ReadyBot): Line[] {
  const day = bot.measured?.costClass ? t('cost.day.measured', { cost: bot.measured.costClass, date: formatDate(bot.measured.date) }) : null;
  return [
    ...(day === null ? [] : [{ id: 'day', icon: 'clock' as const, strong: true, text: day }]),
    { id: 'both', icon: 'wallet', strong: day === null, text: own(bot.computers > 1 ? 'cost.bothMore' : 'cost.both') },
    { id: 'quiet', icon: 'ai', text: wayOf(bot) === 'asked' ? own('cost.asked') : t(`cost.quiet.${bot.aiWhenQuiet}`) },
  ];
}

/** The person's steps. */
function yourSteps(t: T, own: Own, bot: ReadyBot): StepListItem[] {
  const asks = bot.ask.length;
  return [
    {
      id: 'add',
      text: asks === 0 ? own('goes.addNone') : own('goes.add', { count: asks }),
      note: (
        <>
          {bot.ask.map((q) => <span key={q.id} className={s.question}>{q.required ? questionText(t, bot.slug, q) : `${questionText(t, bot.slug, q)} (${t('asks.optional')})`}</span>)}
          <span className={s.line}>{own('goes.choose')}</span>
        </>
      ),
    },
    ...(wayOf(bot) === 'asked' ? [{ id: 'send', text: own(bot.permissions.some((p) => p.known === 'reads_papers_you_give_it') ? 'goes.send' : 'goes.write') }] : []),
  ];
}
/** The Bot's own steps: where its words arrive, how often it looks and by what, and how often it writes unasked. */
function itsSteps(t: T, own: Own, bot: ReadyBot): StepListItem[] {
  const way = wayOf(bot);
  const byProgram = bot.timers.length > 0 && bot.aiWhenQuiet !== 'other';
  const writes = <span className={s.line}>{t('writes', { count: bot.messagesPerDay })}</span>;
  const looks = looksLines(t, bot).map((text, i, all): StepListItem => (i < all.length - 1 ? { id: `looks-${i}`, text } : {
    id: `looks-${i}`,
    text,
    // What a Bot that waits for work writes unasked (a reminder) comes from this step, not from its answer.
    note: <>{byProgram && <span className={s.line}>{own(way === 'asked' ? 'goes.due' : 'goes.program')}</span>}{way === 'asked' && writes}</>,
  }));
  const speaks: StepListItem = {
    id: 'speaks',
    text: own(`goes.${way}`),
    note: <><span className={s.line}><ChatNames text={own('goes.where', CHAT_SLOTS)} /></span>{way !== 'asked' && writes}</>,
  };
  return way === 'watch' ? [...looks, speaks] : [speaks, ...looks];
}

/** One of the page's short, quiet lists. A strong line is what the person came for. */
function Fact({ title, lines, note }: { title: string; lines: readonly Line[]; note?: string }) {
  return (
    // In a box of its own: two of them can stand beside each other (data-beside="wide").
    <div>
      <SubSection title={title} state={{ kind: 'ready' }}>
        <ul className={s.quiet} aria-label={title}>
          {lines.map((line) => (
            <li key={line.id} className={s.fact}>
              <span className={s.sign}><Icon name={line.icon} size="sm" tone="muted" /></span>
              <span>{line.strong ? line.text : <RowNote>{line.text}</RowNote>}</span>
            </li>
          ))}
        </ul>
        {note && <RowNote>{note}</RowNote>}
      </SubSection>
    </div>
  );
}

export function ReadyBotPage({ publisher, slug }: { publisher: string; slug: string }) {
  const t = useStrings(strings);
  const own = useStrings(ownStrings);
  const page = useStrings(pageStrings);
  const go = useGo();
  const [drawer, openDrawer, closeDrawer] = useDrawerParam('drawer');
  const bot = shownBots().find((b) => b.publisher === publisher && b.slug === slug);
  const inside = useOpensAtTop(bot?.id);
  const crumbs = [{ label: page('title'), href: links.list }, { label: t('title'), href: links.ready }];
  if (!bot)
    return (
      <DetailPage
        header={{ title: t('gone.title'), breadcrumbs: crumbs }}
        state={{ kind: 'notHere', icon: 'bot', title: t('gone.title'), body: t('gone.body'), action: { id: 'list', label: t('gone.toList'), onPress: () => go(links.ready) } }}
      />
    );
  // The Bot in its working clothes. The terminal draws no picture and keeps the mark.
  const worker = hostEnv().browserPage ? workerArt(bot) : undefined;
  return (
    <>
      <DetailPage
        header={{
          title: bot.title,
          // The picture this Bot will have: it comes from the name alone.
          leading: hostEnv().browserPage ? <BotMark name={bot.title} /> : undefined,
          subtitle: lineOf(bot),
          meta: (
            <>
              {FIRST.has(bot.id) && <Tag>{own('first')}</Tag>}
              {!bot.measured?.passed && <Tag>{t('untested')}</Tag>}
            </>
          ),
          breadcrumbs: [...crumbs, { label: bot.title, literal: true }],
          primary: { label: t('add'), icon: 'plus', ariaLabel: t('add.title', { name: bot.title }), onPress: () => openDrawer('add') },
        }}
        state={{ kind: 'ready' }}
      >
        <div ref={inside} className={s.halves}>
          <AnatomySection id="ready-example" title={own('get')} state={{ kind: 'ready' }}>
            <Stack gap={5}>
              <div className={s.chat}>
                {worker
                  ? <div className={s.worker}><Drawing key={bot.id} art={worker} grain={3} play /></div>
                  : <div className={s.who}><BotMark name={bot.title} size="rail" /></div>}
                <ol className={s.said}>
                  <ThreadItem label={t('example')} author={bot.title} time={t('example.mark')}>{messageLines(exampleOf(bot))}</ThreadItem>
                </ol>
              </div>
              {/* What it costs belongs right under what the person gets. */}
              <Fact title={t('cost')} lines={costLines(t, own, bot)} />
            </Stack>
          </AnatomySection>
          <AnatomySection id="ready-goes" title={own('goes')} state={{ kind: 'ready' }}>
            <StepList label={own('goes')} groups={[{ where: own('goes.you'), items: yourSteps(t, own, bot) }, { where: bot.title, items: itsSteps(t, own, bot) }]} />
          </AnatomySection>
        </div>
        <AnatomySection id="ready-good" title={own('good')} state={{ kind: 'ready' }}>
          <div className={s.facts} data-beside="wide">
            <Fact title={t('touch')} lines={touchLines(t, bot)} />
            <Fact title={t('notTo')} lines={bot.toldNotTo.map((what, i) => ({ id: `not-${i}`, icon: 'x', text: notToLine(what) }))} note={own('notLocks')} />
          </div>
        </AnatomySection>
        <Details bot={bot} />
      </DetailPage>
      {drawer === 'add' && <AddDrawer bot={bot} onClose={closeDrawer} onOpenBot={(key) => go(links.item(key))} />}
    </>
  );
}
