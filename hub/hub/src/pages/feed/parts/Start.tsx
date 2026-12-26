// The start page of a Feed that is made and not started: the draft its three answers wrote, and beside it what it starts with, in
// a few lines, over Start. What should be different is changed in Settings, where the same things stand as fields.
import { Button, Heading, TextButton, useStrings, type Translate } from '@kit';
import type { ReactNode } from 'react';
import type { FeedBots } from '../bots';
import { changes, useChange, useModelChoices } from '../data';
import { choiceFor } from '../models';
import { money } from '../money';
import { useRoom } from '../room';
import { linesOf, placesOf } from '../story';
import { PAYS, SETUP, TONE, VIA } from '../words';
import type { Feed, ModelChoice, Tone } from '../types';
import pageStrings from '../strings.en.json';
import s from '../feed.module.css';
import { editOf, refusalWords, useAbout, wrongIn } from './AboutFields';
import { BetaTag } from './BetaTag';
import { ChangeOutcome } from './ChangeOutcome';
import f from './First.module.css';
import strings from './First.strings.en.json';
import { Asker, FirstDraft, NOBODY } from './FirstDraft';
import { Head } from './Lines';
import { Mark } from './Mark';
import { namedOf } from './SettingsModels';
import { WorkTip } from './Tips';

export interface StartProps {
  feed: Feed;
  feeds: readonly Feed[];
  bots?: FeedBots;
  onFeed: (id: string) => void;
  onNewFeed: () => void;
  goal?: string | undefined;
  tone?: Tone | undefined;
  /** What waits for the person at its Bots. */
  needs?: ReactNode;
  onSettings: () => void;
  onLeave?: (() => void) | undefined;
}

/** What stands beside Start: that nothing costs before the press, and who pays for what costs after it. Free questions do not
 *  make the drafts free. Where not all of it is paid in one way, each sentence names its model, as in Settings; a payer that is
 *  not known is left out, and then nothing is said for all. */
function costOf(feed: Feed, choices: readonly ModelChoice[], t: Translate<typeof pageStrings>): string {
  const { models } = feed.settings;
  const paid = (models ? namedOf(models, t) : []).map(([what, ref]) => ({ what, via: ref.via, by: choiceFor(choices, ref)?.pays }));
  if (paid.length > 0 && paid.every((p) => p.by === 'free')) return t('set.pays.free');
  const costs = paid.filter((p) => p.by !== 'free');
  const said = costs.flatMap(({ what, via, by }) => (by ? [{ what, pays: t(PAYS[by], { via: t(VIA[via]) }) }] : []));
  const isOne = said.length === costs.length && new Set(said.map((p) => p.pays)).size === 1;
  const { limitUsd } = feed.today;
  return [
    t('start.free'),
    ...said.slice(0, isOne ? 1 : undefined).map((p) => (isOne ? p.pays : t('set.paysFor', p))),
    ...(limitUsd === null ? [] : [t('set.paysFor', { what: t('set.limit'), pays: money(limitUsd, t) })]),
  ].join(' ');
}

export function Start({ feed, feeds, bots, onFeed, onNewFeed, goal, tone, needs, onSettings, onLeave }: StartProps) {
  const t = useStrings(pageStrings);
  const tf = useStrings(strings);
  const { wide } = useRoom();
  const update = useChange(changes.update);
  const start = useChange(changes.start);
  const about = useAbout(feed, { ...(goal ? { goal } : {}), ...(tone ? { tone } : {}) });
  const wrong = wrongIn(about, t);
  const { models } = feed.settings;
  const choices = useModelChoices().data ?? [];
  // Start itself can be refused for one of its Bots as well: it was opened to visitors since.
  const refused = update.outcome === 'failed' ? update.error : start.outcome === 'failed' ? start.error : null;
  const words = refused ? refusalWords(refused, t) : undefined;
  const press = async (): Promise<void> => {
    const edit = editOf(about, feed);
    if (edit && (await update.run({ feed: feed.id, edit })) === null) return;
    await start.run(feed.id);
  };
  // One line while one provider answers for every model, and a line per model where they differ: nothing is said for all then.
  const used = models ? namedOf(models, t) : [];
  const isMixed = new Set(used.map(([, ref]) => ref.via)).size > 1;
  const names = about.bots.map((id) => bots?.nameOf(id) ?? id);
  // Only what is there: a new Feed without a folder or a Bot is a normal one.
  const rows: { name: string; value: ReactNode }[] = [
    ...(names.length > 0 ? [{ name: t('start.bots'), value: names.map((n) => <span key={n} className={f.bot}><Mark name={n} /><span data-literal="">{n}</span></span>) }] : []),
    ...(about.folder ? [{ name: t('start.folder'), value: <bdi dir="ltr" data-literal="">{about.folder}</bdi> }] : []),
    ...(about.tone ? [{ name: t('start.tone'), value: t(TONE[about.tone]) }] : []),
    ...(isMixed
      ? used.map(([name, ref]) => ({ name, value: t(VIA[ref.via]) }))
      : [{ name: t('set.model'), value: models ? t('start.modelIs', { setup: t(SETUP[models.setup]), via: t(VIA[models.questions.via]) }) : t('start.modelNone') }]),
  ];
  const draft = <FirstDraft lines={[about.name, ...linesOf(about.goal, about.name)]} places={placesOf(about.goal, tf)} who={names[0] ?? ''} />;
  return (
    <div className={wide ? s.run : `${s.run} ${f.column}`} data-feed-start="">
      {wide
        ? <Head feeds={feeds} current={feed.id} onFeed={onFeed} onNewFeed={onNewFeed} bots={bots} what={<p className={s.what}>{t('what')}</p>}>{needs}</Head>
        : <>{needs}{onLeave && <div className={s.top}><TextButton icon="arrow-left" onPress={onLeave}>{t('gone.open')}</TextButton></div>}</>}
      {!wide && <div className={f.above}>{draft}</div>}
      <div className={wide ? f.pair : `${s.frames} ${f.flow}`}>
        <div className={s.left} data-feed-left="">
          {/* What it starts with scrolls; Start and what it costs always stand below it. */}
          <div className={f.ready}>
            <div className={s.who}><Asker bot={names[0] ?? ''} /><span className={s.whoName} data-literal="">{names[0] ?? NOBODY}</span>{!wide && <BetaTag />}</div>
            <div className={s.question}><Heading>{tf('ready')}</Heading></div>
            <span className={s.sentence}>{tf('readyBody')}</span>
            <dl className={f.rows}>{rows.map((r) => <div key={r.name} className={f.row}><dt>{r.name}</dt><dd>{r.value}</dd></div>)}</dl>
          </div>
          <div className={`${s.panelFoot} ${f.stays}`}>
            <ChangeOutcome change={update} words={words} />
            <ChangeOutcome change={start} words={words} />
            {/* The agent's rule about who puts a Bot to work holds for every Bot while there is a Feed: never scrolled away. */}
            <div className={s.workLine} data-feed-work=""><span>{t('start.work')}</span><WorkTip /></div>
            <div className={s.panelDo}>
              <Button variant="primary" busy={update.running || start.running} isDisabled={wrong !== null} {...(wrong ? { disabledReason: wrong } : {})} onPress={() => void press()}>{t('start.press')}</Button>
              <Button onPress={onSettings}>{t('back.change')}</Button>
            </div>
            <span className={s.small}>{costOf(feed, choices, t)}</span>
          </div>
        </div>
        {wide && draft}
      </div>
    </div>
  );
}
